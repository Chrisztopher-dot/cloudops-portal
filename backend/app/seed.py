import asyncio
import random
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import hash_password
from app.config import settings
from app.database import AsyncSessionLocal, init_db
from app.models import AlertWebhook, AuditLog, EndpointMetric, Incident, MonitoredEndpoint, PostMortem, User


async def seed_database(db: AsyncSession) -> None:
    # Ensure RBAC demo users always exist
    existing_users = await db.execute(select(func.count(User.id)))
    if (existing_users.scalar_one() or 0) == 0:
        admin_pw = hash_password(settings.admin_password)
        demo_pw = hash_password("cloudops")
        db.add_all(
            [
                User(
                    email="admin@cloudops.se",
                    full_name="Chris Z (Platform Admin)",
                    hashed_password=admin_pw,
                    role="admin",
                ),
                User(
                    email="sre@cloudops.se",
                    full_name="Anna Lindqvist (SRE)",
                    hashed_password=demo_pw,
                    role="sre",
                ),
                User(
                    email="viewer@cloudops.se",
                    full_name="Erik Holm (Read-Only Viewer)",
                    hashed_password=demo_pw,
                    role="viewer",
                ),
            ]
        )
        await db.flush()

    existing_webhooks = await db.execute(select(func.count(AlertWebhook.id)))
    if (existing_webhooks.scalar_one() or 0) == 0:
        db.add_all(
            [
                AlertWebhook(
                    name="SRE Critical Alerts (#sre-oncall)",
                    provider="Slack",
                    url="https://hooks.slack.com/services/T000/B000/CLOUDOPS_DEMO",
                    enabled=True,
                    events="CHAOS,P1_INCIDENT,SECURITY_CRITICAL",
                    last_status="200 OK (Simulerad)",
                ),
                AlertWebhook(
                    name="SecOps Teams Channel",
                    provider="Teams",
                    url="https://outlook.office.com/webhook/cloudops-secops-demo",
                    enabled=True,
                    events="SECURITY_CRITICAL,AUTO_REMEDIATION",
                    last_status="Redo",
                ),
            ]
        )
        await db.flush()

    existing_eps = await db.execute(select(func.count(MonitoredEndpoint.id)))
    if (existing_eps.scalar_one() or 0) > 0:
        await db.commit()
        return

    now = datetime.now(UTC)

    # 1. Seed Monitored Endpoints & historical latency series
    endpoints_data = [
        ("Core API Gateway", "https://api.cloudops.internal/health", "GET", 200, "eu-north-1", 34.2, 99.98),
        ("Auth & SSO IdP", "https://sso.cloudops.internal/ready", "GET", 200, "eu-north-1", 48.5, 99.95),
        ("PostgreSQL Primary Proxy", "https://db-proxy.cloudops.internal/ping", "GET", 200, "eu-north-1", 19.4, 99.99),
        ("Edge Nginx Ingress", "https://portal.cloudops.internal/healthz", "GET", 200, "eu-west-1", 27.8, 99.97),
    ]
    endpoints: list[MonitoredEndpoint] = []
    for name, url, method, expected, region, lat, uptime in endpoints_data:
        ep = MonitoredEndpoint(
            name=name,
            url=url,
            method=method,
            expected_status=expected,
            region=region,
            last_status_code=200,
            last_latency_ms=lat,
            is_up=True,
            uptime_pct=uptime,
            last_checked_at=now,
        )
        db.add(ep)
        endpoints.append(ep)
    await db.flush()

    for step in range(18, 0, -1):
        ts = now - timedelta(minutes=step * 2)
        for ep in endpoints:
            lat = round(max(12.0, ep.last_latency_ms + random.uniform(-10.0, 18.0)), 1)
            db.add(
                EndpointMetric(
                    endpoint_id=ep.id,
                    latency_ms=lat,
                    status_code=200,
                    is_up=True,
                    recorded_at=ts,
                )
            )

    # 2. Seed Incidents (P1-P4 with SLA deadlines)
    incidents_data = [
        Incident(
            ticket_key="INC-101",
            title="Förhöjd CPU-last på staging-worker-batch-02 (>75%)",
            description="CloudWatch-larm utlöst efter nattlig ETL-körning. Auto Scaling Group nådde maxkapacitet.",
            priority="P2",
            status="Pågår",
            service="Batch Processing",
            assignee="Anna Lindqvist (SRE)",
            sla_target_minutes=240,
            sla_deadline=now + timedelta(minutes=135),
            created_at=now - timedelta(minutes=105),
            updated_at=now - timedelta(minutes=15),
        ),
        Incident(
            ticket_key="INC-102",
            title="Öppen SSH-port (22) detekterad i dev-legacy-bastion-sg",
            description="Automatisk säkerhetsskanning identifierade 0.0.0.0/0-regel på port 22 i Dev VPC.",
            priority="P1",
            status="Öppen",
            service="Network Security",
            assignee="Marcus Ek (SecOps)",
            sla_target_minutes=60,
            sla_deadline=now + timedelta(minutes=38),
            created_at=now - timedelta(minutes=22),
            updated_at=now - timedelta(minutes=5),
        ),
        Incident(
            ticket_key="INC-103",
            title="Certbot TLS-förnyelse kräver verifiering i eu-west-1",
            description="ACME HTTP-01 challenge väntar på DNS-propagering för ny edge-subdomän.",
            priority="P3",
            status="Väntar",
            service="Edge Ingress / Nginx",
            assignee="Johan Berg (NetOps)",
            sla_target_minutes=1440,
            sla_deadline=now + timedelta(hours=18),
            created_at=now - timedelta(hours=6),
            updated_at=now - timedelta(hours=1),
        ),
        Incident(
            ticket_key="INC-104",
            title="Redis cache-eviction spik vid rapportexport",
            description="maxmemory-policy justerad till allkeys-lru samt minnesgräns höjd till 1 GB.",
            priority="P4",
            status="Löst",
            service="Caching Layer (Redis)",
            assignee="Anna Lindqvist (SRE)",
            sla_target_minutes=4320,
            sla_deadline=now + timedelta(hours=40),
            resolved_at=now - timedelta(hours=4),
            created_at=now - timedelta(hours=32),
            updated_at=now - timedelta(hours=4),
        ),
    ]
    db.add_all(incidents_data)

    # 3. Seed Post-Mortems & Runbooks (Markdown)
    postmortems_data = [
        PostMortem(
            incident_key="INC-104",
            title="Post-Mortem: Redis Memory Exhaustion vid Bulk-Export",
            doc_type="Post-mortem",
            severity="P2",
            author="Anna Lindqvist",
            tags="redis,caching,rca,performance",
            markdown_content=(
                "## Sammanfattning\n"
                "Mellan kl 09:14 och 09:31 UTC upplevde Core API förhöjd svarstid (+420 ms) till följd av "
                "cache-evictions i Redis-klustret.\n\n"
                "## Rotorsak (Root Cause Analysis)\n"
                "- En schemalagd export cachade ofiltrerade JSON-payloads utan TTL.\n"
                "- `maxmemory` nådde 100% vilket triggade synkrona evictions.\n\n"
                "## Åtgärder & Förebyggande\n"
                "1. Införde obligatorisk `TTL <= 300s` i `CacheAndRateLimiter`.\n"
                "2. Lade till Prometheus-larm för `redis_memory_used_bytes / redis_memory_max_bytes > 0.85`.\n"
                "3. Uppdaterade Terraform-modulen för ElastiCache/Redis med CloudWatch-larm.\n"
            ),
        ),
        PostMortem(
            incident_key="INC-102",
            title="Runbook: Omedelbar stängning av exponerad SSH-port (SG Remediation)",
            doc_type="Runbook",
            severity="P1",
            author="Marcus Ek",
            tags="runbook,aws,security-group,ssh,ssm",
            markdown_content=(
                "## Syfte\n"
                "Standardprocedur när Security Auditor rapporterar `Port 22 öppen mot 0.0.0.0/0`.\n\n"
                "## Steg-för-steg\n"
                "1. Identifiera berörd Security Group i **Cloud Security Auditor**.\n"
                "2. Kör AWS CLI för att återkalla regeln:\n"
                "```bash\n"
                "aws ec2 revoke-security-group-ingress \\\n"
                "  --group-id sg-08c1a2f39d01a002 \\\n"
                "  --protocol tcp --port 22 --cidr 0.0.0.0/0\n"
                "```\n"
                "3. Verifiera att administratörer använder **AWS SSM Session Manager** istället för direkt SSH.\n"
                "4. Kör en ny säkerhetsskanning i portalen och verifiera att poängen stiger.\n"
            ),
        ),
    ]
    db.add_all(postmortems_data)

    # 4. Seed Audit Logs
    audit_entries = [
        AuditLog(
            action="SYSTEM_INITIALIZED",
            module="Platform",
            actor="system-bootstrap",
            severity="INFO",
            target="CloudOps Portal v1.0",
            details="PostgreSQL-databas initierad och seedad med baseline-data.",
            created_at=now - timedelta(hours=3),
        ),
        AuditLog(
            action="SECURITY_SCAN_EXECUTED",
            module="Security Auditor",
            actor="scheduled-auditor",
            severity="WARN",
            target="eu-north-1",
            details="Automatisk efterlevnadskontroll upptäckte öppen SSH-port och okrypterade EBS-volymer.",
            created_at=now - timedelta(hours=1, minutes=20),
        ),
        AuditLog(
            action="IAC_BLUEPRINT_GENERATED",
            module="IaC Generator",
            actor="chris.z@cloudops.se",
            severity="INFO",
            target="payments-core (Prod)",
            details="Genererade Multi-AZ Terraform-konfiguration (m6i.large, KMS, WAFv2).",
            created_at=now - timedelta(minutes=45),
        ),
        AuditLog(
            action="INCIDENT_CREATED",
            module="Incident Management",
            actor="secops-bot",
            severity="CRITICAL",
            target="INC-102",
            details="P1-incident skapad automatiskt för öppen port 22 i dev-legacy-bastion-sg.",
            created_at=now - timedelta(minutes=22),
        ),
    ]
    db.add_all(audit_entries)

    await db.commit()


async def _cli_main() -> None:
    await init_db()
    async with AsyncSessionLocal() as session:
        await seed_database(session)
    print("CloudOps Portal database seeded successfully.")


if __name__ == "__main__":
    asyncio.run(_cli_main())
