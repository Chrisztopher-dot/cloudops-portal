from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import require_roles
from app.database import get_db
from app.models import ComplianceCheckOverride, User
from app.redis_client import cache_client
from app.schemas import ManualCheckToggle, RemediateRequest
from app.services.alerting_service import dispatch_alert
from app.services.audit_service import record_audit
from app.services.aws_service import aws_service
from app.services.compliance_service import evaluate_compliance

router = APIRouter(prefix="/api/security", tags=["Cloud Security & Compliance"])


@router.get("/audit")
async def run_security_audit(
    log_scan: bool = Query(False),
    db: AsyncSession = Depends(get_db),
):
    report = await evaluate_compliance(db)
    if log_scan:
        await record_audit(
            db,
            action="SECURITY_SCAN_EXECUTED",
            module="Security Auditor",
            target=f"Score {report['score']}%",
            details=(
                f"Säkerhetsskanning slutförd ({report['source']}): "
                f"{report['summary']['passed']} godkända, {report['summary']['failed']} underkända."
            ),
            severity="WARN" if report["score"] < 75 else "INFO",
        )
    return report


@router.put("/checklist/{rule_id}")
async def toggle_manual_check(
    rule_id: str,
    payload: ManualCheckToggle,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("sre", "admin")),
):
    res = await db.execute(select(ComplianceCheckOverride).where(ComplianceCheckOverride.rule_id == rule_id))
    override = res.scalar_one_or_none()
    if override is None:
        override = ComplianceCheckOverride(rule_id=rule_id, checked=payload.checked, notes=payload.notes)
        db.add(override)
    else:
        override.checked = payload.checked
        override.notes = payload.notes
    await db.commit()

    await record_audit(
        db,
        action="COMPLIANCE_CHECK_UPDATED",
        module="Security Auditor",
        actor=user.email,
        target=rule_id,
        details=f"Manuell kontroll '{rule_id}' markerad som {'GODKÄND' if payload.checked else 'EJ VERIFIERAD'}",
    )
    return await evaluate_compliance(db)


@router.post("/remediate/{rule_id}")
async def auto_remediate_rule(
    rule_id: str,
    payload: RemediateRequest,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("sre", "admin")),
):
    """One-Click Auto-Remediation (Dry-Run or Apply) with Audit Trail and Webhook notification."""
    outcome = aws_service.remediate_rule(rule_id, dry_run=payload.dry_run)
    await cache_client.delete("aws:ec2_instances")
    updated_report = await evaluate_compliance(db)

    await record_audit(
        db,
        action="AUTO_REMEDIATION_DRYRUN" if payload.dry_run else "AUTO_REMEDIATION_APPLIED",
        module="Security Auditor",
        actor=user.email,
        target=rule_id,
        details=f"{outcome['message']} (Ny Security Score: {updated_report['score']}%)",
        severity="INFO" if payload.dry_run else "WARN",
    )

    if not payload.dry_run and outcome["applied"]:
        await dispatch_alert(
            db,
            event_type="AUTO_REMEDIATION",
            title=f"Auto-Remediation tillämpad för {rule_id}",
            message=f"Utförd av {user.email}: {'; '.join(outcome['actions'])}. Ny poäng: {updated_report['score']}%.",
            severity="INFO",
        )

    return {
        "remediation": outcome,
        "report": updated_report,
    }
