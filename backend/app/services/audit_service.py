from sqlalchemy.ext.asyncio import AsyncSession

from app.logging_config import actor_ctx, logger, request_id_ctx
from app.models import AuditLog


async def record_audit(
    db: AsyncSession,
    *,
    action: str,
    module: str,
    target: str = "",
    details: str = "",
    severity: str = "INFO",
    actor: str | None = None,
    ip_address: str = "127.0.0.1",
) -> AuditLog:
    resolved_actor = actor or actor_ctx.get() or "platform-admin"
    req_id = request_id_ctx.get()
    entry = AuditLog(
        action=action,
        module=module,
        actor=resolved_actor,
        severity=severity,
        target=target,
        details=details,
        ip_address=ip_address,
        request_id=req_id,
    )
    db.add(entry)
    await db.commit()
    await db.refresh(entry)
    logger.info("audit action=%s module=%s target=%s severity=%s", action, module, target, severity)
    return entry
