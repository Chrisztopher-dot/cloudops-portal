from fastapi import APIRouter, Depends, Query
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import AuditLog
from app.schemas import AuditLogOut

router = APIRouter(prefix="/api/audit", tags=["System Logs & Audit Trail"])


@router.get("/logs", response_model=list[AuditLogOut])
async def list_audit_logs(
    module: str | None = Query(None),
    severity: str | None = Query(None),
    search: str | None = Query(None),
    limit: int = Query(100, ge=1, le=500),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(AuditLog).order_by(desc(AuditLog.created_at)).limit(limit)
    if module and module != "Alla":
        stmt = stmt.where(AuditLog.module == module)
    if severity and severity != "Alla":
        stmt = stmt.where(AuditLog.severity == severity)
    if search:
        pattern = f"%{search}%"
        stmt = stmt.where(
            AuditLog.action.ilike(pattern)
            | AuditLog.target.ilike(pattern)
            | AuditLog.details.ilike(pattern)
            | AuditLog.actor.ilike(pattern)
        )
    res = await db.execute(stmt)
    return list(res.scalars().all())
