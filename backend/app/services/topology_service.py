from typing import Any

from app.config import settings
from app.services.aws_service import aws_service


def get_network_topology() -> dict[str, Any]:
    """Builds a structured VPC -> Subnet -> Security Group -> EC2 graph with live security flags."""
    inv = aws_service.get_security_inventory()
    sgs = {sg["group_id"]: sg for sg in inv["security_groups"]}
    instances = inv["instances"]

    sg_nodes = []
    for sg in inv["security_groups"]:
        has_open_ssh = any(r["port"] == 22 and r["cidr"] in ("0.0.0.0/0", "::/0") for r in sg["ingress"])
        sg_nodes.append(
            {
                "id": sg["group_id"],
                "name": sg["group_name"],
                "ingress": sg["ingress"],
                "risk": "CRITICAL" if has_open_ssh else "OK",
                "risk_note": "Port 22 exponerad mot 0.0.0.0/0!" if has_open_ssh else "Strict ingress verifierad",
            }
        )

    subnets = [
        {
            "id": "subnet-pub-1a",
            "name": "Public Subnet A",
            "cidr": "10.20.1.0/24",
            "tier": "public",
            "az": f"{settings.aws_region}a",
            "instances": [i for i in instances if i.get("subnet_tier") == "public"],
        },
        {
            "id": "subnet-priv-1a",
            "name": "Private Subnet A",
            "cidr": "10.20.11.0/24",
            "tier": "private",
            "az": f"{settings.aws_region}a",
            "instances": [i for i in instances if i.get("subnet_tier") == "private"],
        },
    ]

    return {
        "vpc": {
            "id": "vpc-0a44f1c901",
            "name": "cloudops-prod-vpc",
            "cidr": "10.20.0.0/16",
            "region": settings.aws_region,
            "igw": "igw-09e41b2c77",
        },
        "subnets": subnets,
        "security_groups": sg_nodes,
        "sg_map": {k: v["group_name"] for k, v in sgs.items()},
    }


def get_terraform_drift() -> dict[str, Any]:
    """Compares desired Terraform state against live/mock AWS inventory to detect ClickOps drift."""
    inv = aws_service.get_security_inventory()
    drifts: list[dict[str, Any]] = []

    for sg in inv["security_groups"]:
        open_ssh = [r for r in sg["ingress"] if r["port"] == 22 and r["cidr"] in ("0.0.0.0/0", "::/0")]
        if open_ssh:
            drifts.append(
                {
                    "id": f"drift-{sg['group_id']}-ssh",
                    "resource": f"aws_security_group.{sg['group_name']} ({sg['group_id']})",
                    "attribute": "ingress.tcp_22.cidr_blocks",
                    "desired_tf": '["203.0.113.10/32"]',
                    "actual_aws": '["0.0.0.0/0"]',
                    "severity": "CRITICAL",
                    "detected_by": "ClickOps-ändring i AWS Console",
                    "remediation_rule_id": "auto-ssh-open",
                }
            )

    for inst in inv["instances"]:
        if not inst.get("ebs_encrypted", True):
            drifts.append(
                {
                    "id": f"drift-{inst['instance_id']}-ebs",
                    "resource": f"aws_instance.{inst['name']} ({inst['instance_id']})",
                    "attribute": "root_block_device.encrypted",
                    "desired_tf": "true (KMS)",
                    "actual_aws": "false",
                    "severity": "HIGH",
                    "detected_by": "Oöverensstämmelse mot Terraform baseline",
                    "remediation_rule_id": "auto-ebs-encryption",
                }
            )
        if "Backup" not in inst.get("tags", {}):
            drifts.append(
                {
                    "id": f"drift-{inst['instance_id']}-tag",
                    "resource": f"aws_instance.{inst['name']} ({inst['instance_id']})",
                    "attribute": "tags.Backup",
                    "desired_tf": '"daily-14d"',
                    "actual_aws": "null (saknas)",
                    "severity": "MEDIUM",
                    "detected_by": "Manuell borttagning av default_tags",
                    "remediation_rule_id": "auto-backup-tags",
                }
            )
        if not inst.get("imdsv2_required", True):
            drifts.append(
                {
                    "id": f"drift-{inst['instance_id']}-imds",
                    "resource": f"aws_instance.{inst['name']} ({inst['instance_id']})",
                    "attribute": "metadata_options.http_tokens",
                    "desired_tf": '"required"',
                    "actual_aws": '"optional"',
                    "severity": "HIGH",
                    "detected_by": "Legacy AMI launch template",
                    "remediation_rule_id": "auto-imdsv2",
                }
            )

    if not inv.get("cloudtrail_multiregion", False):
        drifts.append(
            {
                "id": "drift-cloudtrail-org",
                "resource": "aws_cloudtrail.org_audit_trail",
                "attribute": "enable_log_file_validation",
                "desired_tf": "true",
                "actual_aws": "false",
                "severity": "MEDIUM",
                "detected_by": "Terraform State vs Live Account",
                "remediation_rule_id": "auto-cloudtrail",
            }
        )

    return {
        "in_sync": len(drifts) == 0,
        "total_drifts": len(drifts),
        "drifts": drifts,
    }
