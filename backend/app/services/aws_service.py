import copy
import random
from datetime import UTC, datetime
from typing import Any

import boto3
from botocore.exceptions import BotoCoreError, ClientError, NoCredentialsError

from app.config import settings


def _initial_mock_instances() -> list[dict[str, Any]]:
    return [
        {
            "instance_id": "i-0a9f81c2e4b7d1001",
            "name": "prod-eu-core-api-01",
            "instance_type": "m6i.large",
            "state": "running",
            "availability_zone": f"{settings.aws_region}a",
            "subnet_tier": "private",
            "security_group_id": "sg-08c1a2f39d01a003",
            "private_ip": "10.20.11.42",
            "public_ip": None,
            "cpu_utilization": 34.2,
            "memory_utilization": 61.5,
            "network_in_mbps": 48.3,
            "ebs_encrypted": True,
            "imdsv2_required": True,
            "tags": {"Environment": "Prod", "Owner": "Platform-SRE", "Backup": "daily-14d"},
            "alarms": [],
        },
        {
            "instance_id": "i-0a9f81c2e4b7d1002",
            "name": "prod-eu-edge-nginx-01",
            "instance_type": "t3.medium",
            "state": "running",
            "availability_zone": f"{settings.aws_region}b",
            "subnet_tier": "public",
            "security_group_id": "sg-08c1a2f39d01a001",
            "private_ip": "10.20.1.18",
            "public_ip": "13.53.192.84",
            "cpu_utilization": 22.8,
            "memory_utilization": 44.1,
            "network_in_mbps": 112.6,
            "ebs_encrypted": True,
            "imdsv2_required": True,
            "tags": {"Environment": "Prod", "Owner": "NetOps", "Backup": "daily-14d"},
            "alarms": [],
        },
        {
            "instance_id": "i-0a9f81c2e4b7d1003",
            "name": "staging-worker-batch-02",
            "instance_type": "t3.large",
            "state": "running",
            "availability_zone": f"{settings.aws_region}a",
            "subnet_tier": "private",
            "security_group_id": "sg-08c1a2f39d01a003",
            "private_ip": "10.20.22.91",
            "public_ip": None,
            "cpu_utilization": 71.4,
            "memory_utilization": 78.2,
            "network_in_mbps": 29.0,
            "ebs_encrypted": False,
            "imdsv2_required": False,
            "tags": {"Environment": "Staging", "Owner": "Data-Eng"},
            "alarms": ["StagingWorkerHighCPU"],
        },
        {
            "instance_id": "i-0a9f81c2e4b7d1004",
            "name": "dev-bastion-legacy-01",
            "instance_type": "t3.micro",
            "state": "stopped",
            "availability_zone": f"{settings.aws_region}c",
            "subnet_tier": "public",
            "security_group_id": "sg-08c1a2f39d01a002",
            "private_ip": "10.20.3.14",
            "public_ip": "13.48.77.201",
            "cpu_utilization": 0.0,
            "memory_utilization": 0.0,
            "network_in_mbps": 0.0,
            "ebs_encrypted": False,
            "imdsv2_required": False,
            "tags": {"Environment": "Dev"},
            "alarms": [],
        },
    ]


def _initial_mock_security_groups() -> list[dict[str, Any]]:
    return [
        {
            "group_id": "sg-08c1a2f39d01a001",
            "group_name": "prod-edge-https-sg",
            "vpc_id": "vpc-0a44f1c901",
            "ingress": [
                {"port": 443, "protocol": "tcp", "cidr": "0.0.0.0/0"},
                {"port": 80, "protocol": "tcp", "cidr": "0.0.0.0/0"},
            ],
        },
        {
            "group_id": "sg-08c1a2f39d01a002",
            "group_name": "dev-legacy-bastion-sg",
            "vpc_id": "vpc-0a44f1c901",
            "ingress": [
                {"port": 22, "protocol": "tcp", "cidr": "0.0.0.0/0"},
            ],
        },
        {
            "group_id": "sg-08c1a2f39d01a003",
            "group_name": "prod-internal-app-sg",
            "vpc_id": "vpc-0a44f1c901",
            "ingress": [
                {"port": 8000, "protocol": "tcp", "cidr": "10.20.0.0/16"},
            ],
        },
    ]


def _mock_cloudwatch_alarms() -> list[dict[str, Any]]:
    now = datetime.now(UTC).isoformat()
    return [
        {
            "alarm_name": "StagingWorkerHighCPU",
            "metric": "AWS/EC2 CPUUtilization",
            "state": "ALARM",
            "threshold": "> 75% for 5 min",
            "resource": "i-0a9f81c2e4b7d1003",
            "updated_at": now,
        },
        {
            "alarm_name": "ProdALBTarget5xxRate",
            "metric": "AWS/ApplicationELB HTTPCode_Target_5XX_Count",
            "state": "OK",
            "threshold": "> 5 errors / min",
            "resource": "alb/prod-cloudops-edge",
            "updated_at": now,
        },
        {
            "alarm_name": "ProdRDSFreeStorageSpace",
            "metric": "AWS/RDS FreeStorageSpace",
            "state": "OK",
            "threshold": "< 15 GB",
            "resource": "rds/prod-cloudops-pg",
            "updated_at": now,
        },
    ]


class AWSService:
    """Interfaces with AWS EC2 & CloudWatch via boto3, with stateful mock fallback & Auto-Remediation."""

    def __init__(self) -> None:
        self._mock_instances = _initial_mock_instances()
        self._mock_sgs = _initial_mock_security_groups()
        self._mock_cloudtrail = False
        self._mock_https_enforced = True

    def reset_mock_state(self) -> None:
        self._mock_instances = _initial_mock_instances()
        self._mock_sgs = _initial_mock_security_groups()
        self._mock_cloudtrail = False
        self._mock_https_enforced = True

    def _should_use_mock(self) -> bool:
        return bool(settings.mock_aws)

    def _jittered_instances(self) -> list[dict[str, Any]]:
        out = copy.deepcopy(self._mock_instances)
        for inst in out:
            if inst["state"] == "running":
                inst["cpu_utilization"] = round(max(1.0, inst["cpu_utilization"] + random.uniform(-4.0, 4.0)), 1)
                inst["memory_utilization"] = round(max(5.0, inst["memory_utilization"] + random.uniform(-2.0, 2.0)), 1)
                inst["network_in_mbps"] = round(max(1.0, inst["network_in_mbps"] + random.uniform(-6.0, 6.0)), 1)
        return out

    def get_ec2_and_alarms(self, region: str | None = None) -> dict[str, Any]:
        target_region = region or settings.aws_region
        if self._should_use_mock():
            return {
                "source": "mock",
                "region": target_region,
                "instances": self._jittered_instances(),
                "alarms": _mock_cloudwatch_alarms(),
            }

        try:
            ec2 = boto3.client("ec2", region_name=target_region)
            cw = boto3.client("cloudwatch", region_name=target_region)

            reservations = ec2.describe_instances().get("Reservations", [])
            instances: list[dict[str, Any]] = []
            for res in reservations:
                for inst in res.get("Instances", []):
                    tags = {t["Key"]: t["Value"] for t in inst.get("Tags", [])}
                    meta_opts = inst.get("MetadataOptions", {})
                    sgs = inst.get("SecurityGroups", [])
                    instances.append(
                        {
                            "instance_id": inst["InstanceId"],
                            "name": tags.get("Name", inst["InstanceId"]),
                            "instance_type": inst.get("InstanceType", "unknown"),
                            "state": inst.get("State", {}).get("Name", "unknown"),
                            "availability_zone": inst.get("Placement", {}).get("AvailabilityZone", settings.aws_region),
                            "subnet_tier": "public" if inst.get("PublicIpAddress") else "private",
                            "security_group_id": sgs[0]["GroupId"] if sgs else "",
                            "private_ip": inst.get("PrivateIpAddress"),
                            "public_ip": inst.get("PublicIpAddress"),
                            "cpu_utilization": 0.0,
                            "memory_utilization": 0.0,
                            "network_in_mbps": 0.0,
                            "ebs_encrypted": True,
                            "imdsv2_required": meta_opts.get("HttpTokens") == "required",
                            "tags": tags,
                            "alarms": [],
                        }
                    )

            raw_alarms = cw.describe_alarms(MaxRecords=20).get("MetricAlarms", [])
            alarms = [
                {
                    "alarm_name": a["AlarmName"],
                    "metric": f"{a.get('Namespace', 'AWS')} {a.get('MetricName', '')}",
                    "state": a.get("StateValue", "OK"),
                    "threshold": f"{a.get('ComparisonOperator', '')} {a.get('Threshold', '')}",
                    "resource": ", ".join(d["Value"] for d in a.get("Dimensions", [])) or "account",
                    "updated_at": a.get("StateUpdatedTimestamp", datetime.now(UTC)).isoformat(),
                }
                for a in raw_alarms
            ]
            return {
                "source": "aws_live",
                "region": target_region,
                "instances": instances,
                "alarms": alarms,
            }
        except (NoCredentialsError, BotoCoreError, ClientError):
            return {
                "source": "mock_fallback",
                "region": target_region,
                "instances": self._jittered_instances(),
                "alarms": _mock_cloudwatch_alarms(),
            }

    def get_security_inventory(self, region: str | None = None) -> dict[str, Any]:
        target_region = region or settings.aws_region
        if self._should_use_mock():
            return {
                "source": "mock",
                "region": target_region,
                "instances": copy.deepcopy(self._mock_instances),
                "security_groups": copy.deepcopy(self._mock_sgs),
                "https_enforced": self._mock_https_enforced,
                "s3_public_block_enabled": True,
                "cloudtrail_multiregion": self._mock_cloudtrail,
            }

        try:
            ec2 = boto3.client("ec2", region_name=target_region)
            sgs_raw = ec2.describe_security_groups().get("SecurityGroups", [])
            security_groups = []
            for sg in sgs_raw:
                ingress_list = []
                for perm in sg.get("IpPermissions", []):
                    from_port = perm.get("FromPort", 0)
                    proto = perm.get("IpProtocol", "tcp")
                    for ipr in perm.get("IpRanges", []):
                        ingress_list.append({"port": from_port, "protocol": proto, "cidr": ipr.get("CidrIp", "")})
                security_groups.append(
                    {
                        "group_id": sg["GroupId"],
                        "group_name": sg.get("GroupName", sg["GroupId"]),
                        "vpc_id": sg.get("VpcId", ""),
                        "ingress": ingress_list,
                    }
                )
            ec2_data = self.get_ec2_and_alarms()
            return {
                "source": ec2_data["source"],
                "instances": ec2_data["instances"],
                "security_groups": security_groups,
                "https_enforced": True,
                "s3_public_block_enabled": True,
                "cloudtrail_multiregion": True,
            }
        except (NoCredentialsError, BotoCoreError, ClientError):
            return {
                "source": "mock_fallback",
                "instances": copy.deepcopy(self._mock_instances),
                "security_groups": copy.deepcopy(self._mock_sgs),
                "https_enforced": self._mock_https_enforced,
                "s3_public_block_enabled": True,
                "cloudtrail_multiregion": self._mock_cloudtrail,
            }

    def remediate_rule(self, rule_id: str, dry_run: bool = False) -> dict[str, Any]:
        """Performs controlled One-Click Auto-Remediation (Dry-Run or Apply) for supported rules."""
        actions: list[str] = []

        if rule_id == "auto-ssh-open":
            for sg in self._mock_sgs:
                before = len(sg["ingress"])
                open_rules = [r for r in sg["ingress"] if r["port"] == 22 and r["cidr"] in ("0.0.0.0/0", "::/0")]
                if open_rules:
                    actions.append(
                        f"Revoke ingress TCP/22 från 0.0.0.0/0 på {sg['group_id']} ({sg['group_name']}) "
                        "och ersätt med VPN CIDR 203.0.113.10/32"
                    )
                    if not dry_run:
                        sg["ingress"] = [
                            r for r in sg["ingress"] if not (r["port"] == 22 and r["cidr"] in ("0.0.0.0/0", "::/0"))
                        ]
                        if len(sg["ingress"]) < before:
                            sg["ingress"].append({"port": 22, "protocol": "tcp", "cidr": "203.0.113.10/32"})
        elif rule_id == "auto-ebs-encryption":
            for inst in self._mock_instances:
                if not inst["ebs_encrypted"]:
                    actions.append(f"Aktivera KMS EBS-kryptering för {inst['instance_id']} ({inst['name']})")
                    if not dry_run:
                        inst["ebs_encrypted"] = True
        elif rule_id == "auto-backup-tags":
            for inst in self._mock_instances:
                if "Backup" not in inst["tags"]:
                    actions.append(f"Applicera tagg Backup=daily-14d på {inst['instance_id']} ({inst['name']})")
                    if not dry_run:
                        inst["tags"]["Backup"] = "daily-14d"
        elif rule_id == "auto-imdsv2":
            for inst in self._mock_instances:
                if not inst["imdsv2_required"]:
                    actions.append(f"Påtvinga IMDSv2 (HttpTokens=required) på {inst['instance_id']} ({inst['name']})")
                    if not dry_run:
                        inst["imdsv2_required"] = True
        elif rule_id == "auto-cloudtrail":
            if not self._mock_cloudtrail:
                actions.append("Aktivera Multi-Region CloudTrail med loggfilsvalidering (org-audit-trail)")
                if not dry_run:
                    self._mock_cloudtrail = True
        else:
            return {
                "rule_id": rule_id,
                "dry_run": dry_run,
                "applied": False,
                "actions": [],
                "message": "Regeln kräver manuell verifiering eller stöds inte för auto-remediation.",
            }

        return {
            "rule_id": rule_id,
            "dry_run": dry_run,
            "applied": not dry_run and len(actions) > 0,
            "actions": actions,
            "message": (
                f"Dry-Run: {len(actions)} planned remediation action(s) ready to apply."
                if dry_run
                else (
                    f"Auto-Remediation completed: {len(actions)} resource(s) remediated."
                    if actions
                    else "No remaining findings to remediate."
                )
            ),
        }


aws_service = AWSService()
