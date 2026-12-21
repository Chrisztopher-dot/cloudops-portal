from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import require_roles
from app.database import get_db
from app.models import AlertWebhook, User
from app.schemas import AlertWebhookCreate, AlertWebhookOut
from app.services.alerting_service import dispatch_alert
from app.services.audit_service import record_audit

router = APIRouter(prefix="/api/alerts", tags=["Alert Webhooks"])


@router.get("/webhooks", response_model=list[AlertWebhookOut])
async def list_webhooks(db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(AlertWebhook).order_by(desc(AlertWebhook.created_at)))
    return list(res.scalars().all())


@router.post("/webhooks", response_model=AlertWebhookOut, status_code=201)
async def create_webhook(
    payload: AlertWebhookCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("sre", "admin")),
):
    wh = AlertWebhook(**payload.model_dump())
    db.add(wh)
    await db.commit()
    await db.refresh(wh)
    await record_audit(
        db,
        action="WEBHOOK_CREATED",
        module="Alerting",
        actor=user.email,
        target=f"{wh.provider}: {wh.name}",
        details=f"Registrerade larm-webhook för händelser: {wh.events}",
    )
    return wh


@router.delete("/webhooks/{webhook_id}", status_code=204)
async def delete_webhook(
    webhook_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("admin")),
):
    wh = await db.get(AlertWebhook, webhook_id)
    if not wh:
        raise HTTPException(status_code=404, detail="Webhook hittades inte")
    name = wh.name
    await db.delete(wh)
    await db.commit()
    await record_audit(
        db,
        action="WEBHOOK_DELETED",
        module="Alerting",
        actor=user.email,
        target=name,
        details=f"Tog bort alert-webhook #{webhook_id}",
        severity="WARN",
    )


@router.post("/test")
async def send_test_alert(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("sre", "admin")),
):
    deliveries = await dispatch_alert(
        db,
        event_type="CHAOS",
        title="Testlarm från CloudOps Portal",
        message=f"Verifiering av Slack/Teams/PagerDuty-integration initierad av {user.email}.",
        severity="INFO",
    )
    await record_audit(
        db,
        action="ALERT_TEST_SENT",
        module="Alerting",
        actor=user.email,
        target=f"{len(deliveries)} kanal(er)",
        details="Skickade testlarm till konfigurerade webhooks",
    )
    return {"sent": len(deliveries), "deliveries": deliveries}
