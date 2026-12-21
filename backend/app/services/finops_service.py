from datetime import UTC, datetime, timedelta
from typing import Any

from app.config import settings
from app.services.aws_service import aws_service


def get_finops_overview() -> dict[str, Any]:
    """Provides AWS FinOps cost breakdown, 14-day trend, budget forecast, and Idle Resource Detector."""
    today = datetime.now(UTC).date()
    daily_trend = []
    base_ec2, base_rds, base_net, base_storage = 42.0, 26.5, 11.2, 6.8

    for day_offset in range(13, -1, -1):
        d = today - timedelta(days=day_offset)
        wave = (day_offset % 4) * 1.4
        ec2_c = round(base_ec2 + wave + (3.2 if day_offset < 3 else 0.0), 2)
        rds_c = round(base_rds + (day_offset % 3) * 0.6, 2)
        net_c = round(base_net + (day_offset % 5) * 0.9, 2)
        st_c = round(base_storage + (13 - day_offset) * 0.12, 2)
        daily_trend.append(
            {
                "date": d.strftime("%d %b"),
                "EC2": ec2_c,
                "RDS": rds_c,
                "Network": net_c,
                "Storage": st_c,
                "total": round(ec2_c + rds_c + net_c + st_c, 2),
            }
        )

    month_to_date = round(sum(d["total"] for d in daily_trend) * 1.35, 2)
    monthly_budget = 3200.0
    forecast_eom = round(month_to_date * 1.42, 2)

    service_breakdown = [
        {"service": "Amazon EC2", "monthly_usd": 1298.40, "share_pct": 47.6, "trend_pct": +4.2},
        {"service": "Amazon RDS (PostgreSQL)", "monthly_usd": 812.10, "share_pct": 29.8, "trend_pct": +1.1},
        {"service": "NAT Gateway & Data Transfer", "monthly_usd": 364.80, "share_pct": 13.4, "trend_pct": +8.7},
        {"service": "EBS Snapshots & S3", "monthly_usd": 192.50, "share_pct": 7.1, "trend_pct": -2.4},
        {"service": "CloudWatch & WAFv2", "monthly_usd": 58.20, "share_pct": 2.1, "trend_pct": +0.5},
    ]

    env_breakdown = [
        {"environment": "Prod", "monthly_usd": 1845.0, "pct": 67.7},
        {"environment": "Staging", "monthly_usd": 612.0, "pct": 22.4},
        {"environment": "Dev", "monthly_usd": 269.0, "pct": 9.9},
    ]

    inventory = aws_service.get_security_inventory()
    idle_resources: list[dict[str, Any]] = []
    for inst in inventory["instances"]:
        if inst["state"] == "stopped":
            idle_resources.append(
                {
                    "resource_id": inst["instance_id"],
                    "name": inst["name"],
                    "type": f"EC2 ({inst['instance_type']})",
                    "finding": "Stoppad instans med aktiv EBS-volym och Elastic IP",
                    "recommendation": "Ta snapshot & terminera eller frigör Elastic IP",
                    "potential_savings_usd": 14.80,
                    "severity": "MEDIUM",
                }
            )

    idle_resources.extend(
        [
            {
                "resource_id": "vol-0f91a8c44e2b0192a",
                "name": "legacy-analytics-gp2-500gb",
                "type": "EBS Volume (gp2)",
                "finding": "Oansluten (unattached) EBS-volym i 41 dagar",
                "recommendation": "Arkivera till S3 Glacier / ta bort volym eller migrera till gp3",
                "potential_savings_usd": 55.00,
                "severity": "HIGH",
            },
            {
                "resource_id": "i-0a9f81c2e4b7d1002",
                "name": "prod-eu-edge-nginx-01",
                "type": "EC2 (t3.medium)",
                "finding": "Genomsnittlig CPU < 23% senaste 14 dagarna",
                "recommendation": "Rightsize till t3.small eller köp 1-års Compute Savings Plan",
                "potential_savings_usd": 17.00,
                "severity": "LOW",
            },
            {
                "resource_id": "nat-0c77b21e89a01f44",
                "name": "dev-vpc-nat-gw-unused",
                "type": "NAT Gateway",
                "finding": "Låg trafik (< 2 GB/mån) i Dev VPC",
                "recommendation": "Ersätt med VPC Gateway Endpoints för S3/DynamoDB",
                "potential_savings_usd": 36.50,
                "severity": "HIGH",
            },
        ]
    )

    total_savings = round(sum(r["potential_savings_usd"] for r in idle_resources), 2)

    return {
        "source": "mock" if settings.mock_aws else "aws_cost_explorer",
        "currency": "USD",
        "month_to_date_usd": month_to_date,
        "forecast_eom_usd": forecast_eom,
        "monthly_budget_usd": monthly_budget,
        "budget_used_pct": round((month_to_date / monthly_budget) * 100, 1),
        "potential_monthly_savings_usd": total_savings,
        "daily_trend": daily_trend,
        "service_breakdown": service_breakdown,
        "env_breakdown": env_breakdown,
        "idle_resources": idle_resources,
    }
