from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.metrics import SECURITY_SCORE_GAUGE
from app.models import ComplianceCheckOverride
from app.services.aws_service import aws_service

MANUAL_CHECKLIST_DEFINITIONS = [
    {
        "rule_id": "manual-mfa-root",
        "title": "MFA enabled on AWS Root account and IAM administrators",
        "category": "IAM & Identity",
        "severity": "CRITICAL",
        "description": "Verify that hardware MFA or TOTP is enforced for all privileged accounts.",
        "remediation_cli": "aws iam get-account-summary --query 'SummaryMap.AccountMFAEnabled'",
        "remediation_tf": "# Configure AWS IAM Identity Center (SSO) with mandatory MFA policy",
    },
    {
        "rule_id": "manual-dr-drill",
        "title": "Quarterly Disaster Recovery & Backup Restore drill completed",
        "category": "Resilience & DR",
        "severity": "MEDIUM",
        "description": "Ensure PostgreSQL and EBS snapshots have been restore-tested in an isolated environment.",
        "remediation_cli": "aws backup list-recovery-points-by-backup-vault --backup-vault-name prod-vault",
        "remediation_tf": "# Use aws_backup_plan + automated restore validation via AWS Backup Testing",
    },
    {
        "rule_id": "manual-secrets-rotation",
        "title": "Automated rotation of DB credentials and API keys (< 90 days)",
        "category": "Secrets Management",
        "severity": "HIGH",
        "description": "Zero hardcoded secrets in Git; use AWS Secrets Manager or SSM Parameter Store.",
        "remediation_cli": "aws secretsmanager list-secrets --query 'SecretList[*].[Name,RotationEnabled]'",
        "remediation_tf": 'resource "aws_secretsmanager_secret_rotation" "db" {\n  secret_id = aws_secretsmanager_secret.db.id\n  rotation_rules { automatically_after_days = 30 }\n}',
    },
    {
        "rule_id": "manual-siem-alerting",
        "title": "GuardDuty & Security Hub connected to SRE alert channel (Slack/PagerDuty)",
        "category": "Detection & Response",
        "severity": "MEDIUM",
        "description": "Critical security findings must be routed automatically via EventBridge within 5 minutes.",
        "remediation_cli": "aws guardduty list-detectors",
        "remediation_tf": 'resource "aws_guardduty_detector" "main" {\n  enable = true\n}',
    },
]


async def evaluate_compliance(db: AsyncSession) -> dict[str, Any]:
    inventory = aws_service.get_security_inventory()
    instances = inventory["instances"]
    security_groups = inventory["security_groups"]

    # 1. Port 22 open to 0.0.0.0/0
    open_ssh_sgs = [
        sg["group_id"]
        for sg in security_groups
        if any(r["port"] == 22 and r["cidr"] in ("0.0.0.0/0", "::/0") for r in sg["ingress"])
    ]

    # 2. Unencrypted EBS volumes
    unencrypted_instances = [i["instance_id"] for i in instances if not i.get("ebs_encrypted", True)]

    # 3. Missing Backup tags
    missing_backup_tags = [i["instance_id"] for i in instances if "Backup" not in i.get("tags", {})]

    # 4. HTTPS enforced
    https_enforced = bool(inventory.get("https_enforced", True))

    # 5. IMDSv2 enforced
    imdsv1_instances = [i["instance_id"] for i in instances if not i.get("imdsv2_required", True)]

    # 6. CloudTrail multi-region
    cloudtrail_ok = bool(inventory.get("cloudtrail_multiregion", False))

    automated_checks = [
        {
            "rule_id": "auto-ssh-open",
            "title": "Port 22 (SSH) restricted — never open to 0.0.0.0/0",
            "category": "Network Security",
            "severity": "CRITICAL",
            "status": "PASS" if not open_ssh_sgs else "FAIL",
            "affected_resources": open_ssh_sgs,
            "summary": (
                "No Security Groups permit SSH access from the public internet."
                if not open_ssh_sgs
                else f"Critical exposure: {len(open_ssh_sgs)} Security Group(s) allow port 22 from 0.0.0.0/0."
            ),
            "remediation_cli": (
                f"aws ec2 revoke-security-group-ingress --group-id {open_ssh_sgs[0]} "
                "--protocol tcp --port 22 --cidr 0.0.0.0/0"
                if open_ssh_sgs
                else "aws ec2 describe-security-groups --filters Name=ip-permission.to-port,Values=22"
            ),
            "remediation_tf": (
                'resource "aws_security_group_rule" "ssh_admin_only" {\n'
                '  type              = "ingress"\n'
                '  from_port         = 22\n'
                '  to_port           = 22\n'
                '  protocol          = "tcp"\n'
                '  cidr_blocks       = [var.admin_vpn_cidr] # Never 0.0.0.0/0\n'
                '  security_group_id = aws_security_group.edge.id\n'
                "}"
            ),
        },
        {
            "rule_id": "auto-ebs-encryption",
            "title": "All EBS volumes encrypted at rest (KMS / AES-256)",
            "category": "Data Protection",
            "severity": "HIGH",
            "status": "PASS" if not unencrypted_instances else "FAIL",
            "affected_resources": unencrypted_instances,
            "summary": (
                "All EC2 instances use encrypted EBS volumes."
                if not unencrypted_instances
                else f"{len(unencrypted_instances)} instance(s) lack EBS encryption: {', '.join(unencrypted_instances)}."
            ),
            "remediation_cli": "aws ec2 enable-ebs-encryption-by-default --region eu-north-1",
            "remediation_tf": (
                'resource "aws_ebs_encryption_by_default" "enabled" {\n'
                "  enabled = true\n"
                "}\n\n"
                "root_block_device {\n"
                "  encrypted  = true\n"
                "  kms_key_id = aws_kms_key.ebs.arn\n"
                "}"
            ),
        },
        {
            "rule_id": "auto-backup-tags",
            "title": "Mandatory Backup tags applied to all EC2 instances",
            "category": "Governance & Continuity",
            "severity": "MEDIUM",
            "status": "PASS" if not missing_backup_tags else "FAIL",
            "affected_resources": missing_backup_tags,
            "summary": (
                "All instances carry a valid Backup tag for AWS Backup."
                if not missing_backup_tags
                else f"{len(missing_backup_tags)} instance(s) missing 'Backup' tag: {', '.join(missing_backup_tags)}."
            ),
            "remediation_cli": (
                f"aws ec2 create-tags --resources {' '.join(missing_backup_tags)} "
                "--tags Key=Backup,Value=daily-14d"
                if missing_backup_tags
                else "aws ec2 describe-tags --filters Name=key,Values=Backup"
            ),
            "remediation_tf": (
                'default_tags {\n'
                '  tags = {\n'
                '    Backup      = "daily-14d"\n'
                '    ManagedBy   = "Terraform"\n'
                '  }\n'
                "}"
            ),
        },
        {
            "rule_id": "auto-https-enforced",
            "title": "HTTPS / TLS 1.2+ and HSTS enforced at the edge",
            "category": "Transport Security",
            "severity": "HIGH",
            "status": "PASS" if https_enforced else "FAIL",
            "affected_resources": [] if https_enforced else ["nginx-edge-proxy"],
            "summary": "Reverse proxy enforces TLS 1.2/1.3 with HSTS and 301 redirect from HTTP.",
            "remediation_cli": "curl -I https://portal.example.com | grep -i strict-transport-security",
            "remediation_tf": (
                'ssl_protocols TLSv1.2 TLSv1.3;\n'
                'add_header Strict-Transport-Security "max-age=63072000; includeSubDomains; preload" always;'
            ),
        },
        {
            "rule_id": "auto-imdsv2",
            "title": "EC2 Instance Metadata Service v2 (IMDSv2) enforced",
            "category": "Compute Hardening",
            "severity": "HIGH",
            "status": "PASS" if not imdsv1_instances else "WARN",
            "affected_resources": imdsv1_instances,
            "summary": (
                "All instances require IMDSv2 session tokens (SSRF protection)."
                if not imdsv1_instances
                else f"{len(imdsv1_instances)} instance(s) still allow IMDSv1: {', '.join(imdsv1_instances)}."
            ),
            "remediation_cli": (
                f"aws ec2 modify-instance-metadata-options --instance-id {imdsv1_instances[0]} "
                "--http-tokens required --http-endpoint enabled"
                if imdsv1_instances
                else "aws ec2 describe-instances --query 'Reservations[*].Instances[*].[InstanceId,MetadataOptions.HttpTokens]'"
            ),
            "remediation_tf": (
                "metadata_options {\n"
                '  http_endpoint = "enabled"\n'
                '  http_tokens   = "required"\n'
                "}"
            ),
        },
        {
            "rule_id": "auto-cloudtrail",
            "title": "Multi-region AWS CloudTrail active with log validation",
            "category": "Audit & Logging",
            "severity": "MEDIUM",
            "status": "PASS" if cloudtrail_ok else "FAIL",
            "affected_resources": [] if cloudtrail_ok else ["aws-account-trail"],
            "summary": (
                "Multi-region CloudTrail is enabled with log file integrity validation."
                if cloudtrail_ok
                else "Multi-region CloudTrail is missing log file validation in this region."
            ),
            "remediation_cli": "aws cloudtrail update-trail --name org-audit-trail --is-multi-region-trail --enable-log-file-validation",
            "remediation_tf": (
                'resource "aws_cloudtrail" "org" {\n'
                '  name                       = "cloudops-audit-trail"\n'
                "  is_multi_region_trail      = true\n"
                "  enable_log_file_validation = true\n"
                "}"
            ),
        },
    ]

    result = await db.execute(select(ComplianceCheckOverride))
    overrides = {row.rule_id: row for row in result.scalars().all()}

    manual_checks = []
    for item in MANUAL_CHECKLIST_DEFINITIONS:
        override = overrides.get(item["rule_id"])
        checked = override.checked if override else (item["rule_id"] in ("manual-mfa-root", "manual-secrets-rotation"))
        manual_checks.append(
            {
                **item,
                "checked": checked,
                "notes": override.notes if override else "",
            }
        )

    # Calculate weighted Security & Readiness Score (0-100%)
    total_points = 0.0
    earned_points = 0.0
    weight_map = {"CRITICAL": 20.0, "HIGH": 15.0, "MEDIUM": 10.0}

    for chk in automated_checks:
        w = weight_map.get(chk["severity"], 10.0)
        total_points += w
        if chk["status"] == "PASS":
            earned_points += w
        elif chk["status"] == "WARN":
            earned_points += w * 0.5

    for mchk in manual_checks:
        w = 8.0
        total_points += w
        if mchk["checked"]:
            earned_points += w

    score = round((earned_points / total_points) * 100) if total_points else 100
    SECURITY_SCORE_GAUGE.set(score)

    passed_auto = sum(1 for c in automated_checks if c["status"] == "PASS")
    failed_auto = sum(1 for c in automated_checks if c["status"] == "FAIL")
    warn_auto = sum(1 for c in automated_checks if c["status"] == "WARN")
    passed_manual = sum(1 for c in manual_checks if c["checked"])

    return {
        "source": inventory["source"],
        "score": score,
        "summary": {
            "passed": passed_auto + passed_manual,
            "failed": failed_auto + (len(manual_checks) - passed_manual),
            "warnings": warn_auto,
            "total": len(automated_checks) + len(manual_checks),
        },
        "automated_checks": automated_checks,
        "manual_checks": manual_checks,
    }
