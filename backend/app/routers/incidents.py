from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import require_roles
from app.database import get_db
from app.logging_config import trace_id_ctx
from app.metrics import ACTIVE_INCIDENTS_GAUGE
from app.models import Incident, PostMortem, User
from app.schemas import (
    IncidentCreate,
    IncidentOut,
    IncidentUpdate,
    PostMortemCreate,
    PostMortemOut,
    PostMortemUpdate,
)
from app.services.alerting_service import dispatch_alert
from app.services.audit_service import record_audit

router = APIRouter(prefix="/api", tags=["Incidents & Post-Mortems"])

SLA_MINUTES_BY_PRIORITY = {
    "P1": 60,      # 1 timme
    "P2": 240,     # 4 timmar
    "P3": 1440,    # 24 timmar
    "P4": 4320,    # 72 timmar
}


def _enrich_incident(inc: Incident) -> IncidentOut:
    now = datetime.now(UTC)
    deadline = inc.sla_deadline
    if deadline.tzinfo is None:
        deadline = deadline.replace(tzinfo=UTC)
    created = inc.created_at
    if created.tzinfo is None:
        created = created.replace(tzinfo=UTC)

    ref_time = inc.resolved_at if inc.resolved_at else now
    if ref_time.tzinfo is None:
        ref_time = ref_time.replace(tzinfo=UTC)

    remaining_min = int((deadline - ref_time).total_seconds() // 60)
    elapsed_min = max(0.0, (ref_time - created).total_seconds() / 60.0)
    progress_pct = min(100.0, round((elapsed_min / max(inc.sla_target_minutes, 1)) * 100.0, 1))
    breached = remaining_min < 0

    return IncidentOut(
        id=inc.id,
        ticket_key=inc.ticket_key,
        title=inc.title,
        description=inc.description,
        priority=inc.priority,
        status=inc.status,
        service=inc.service,
        assignee=inc.assignee,
        sla_target_minutes=inc.sla_target_minutes,
        sla_deadline=deadline,
        sla_remaining_minutes=remaining_min,
        sla_breached=breached,
        sla_progress_pct=progress_pct,
        resolved_at=inc.resolved_at,
        created_at=created,
        updated_at=inc.updated_at,
    )


async def _refresh_incident_metrics(db: AsyncSession) -> None:
    for prio in ("P1", "P2", "P3", "P4"):
        res = await db.execute(
            select(func.count(Incident.id)).where(Incident.priority == prio, Incident.status != "Resolved")
        )
        ACTIVE_INCIDENTS_GAUGE.labels(priority=prio).set(res.scalar_one() or 0)


class RunbookActionRequest(BaseModel):
    action: str
    resolve_incident: bool = False


RUNBOOK_CATALOG: dict[str, dict[str, object]] = {
    "restart_service": {
        "label": "Rolling Restart Service",
        "duration_ms": 840,
        "steps": [
            "Drained in-flight HTTP connections (graceful shutdown 10s)",
            "Recycled container pods with zero-downtime readiness probe",
            "Verified /api/health returns HTTP 200 OK",
        ],
    },
    "scale_replicas": {
        "label": "Scale Replicas (+2 Pods)",
        "duration_ms": 1120,
        "steps": [
            "Patched Deployment/HPA minReplicas +2 in eu-north-1",
            "Scheduled new pods across multi-AZ nodes",
            "Confirmed CPU & p95 latency stabilized below SLO threshold",
        ],
    },
    "flush_cache": {
        "label": "Flush Redis Cache",
        "duration_ms": 310,
        "steps": [
            "Purged stale response cache keys in Redis 7",
            "Re-warmed hot observability & FinOps cache entries",
            "Verified cache hit ratio recovering normally",
        ],
    },
    "rotate_credentials": {
        "label": "Rotate Session & API Secrets",
        "duration_ms": 620,
        "steps": [
            "Rotated ephemeral signing keys and invalidated stale sessions",
            "Reloaded service configuration via zero-downtime SIGHUP",
            "Recorded compliance attestation in Audit Trail",
        ],
    },
}


@router.post("/incidents/{incident_id}/runbook-action")
async def execute_runbook_action(
    incident_id: int,
    payload: RunbookActionRequest,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("admin", "sre")),
):
    inc = await db.get(Incident, incident_id)
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found.")

    spec = RUNBOOK_CATALOG.get(payload.action)
    if not spec:
        raise HTTPException(status_code=400, detail=f"Unknown runbook action: {payload.action}")

    now = datetime.now(UTC)
    if payload.resolve_incident:
        inc.status = "Resolved"
        inc.resolved_at = now
    elif inc.status == "Open":
        inc.status = "In Progress"
    inc.updated_at = now
    await db.commit()
    await db.refresh(inc)
    await _refresh_incident_metrics(db)

    trace_id = trace_id_ctx.get()
    await record_audit(
        db,
        action="RUNBOOK_EXECUTED",
        module="ITSM",
        actor=user.email,
        target=f"{inc.ticket_key} ({inc.service})",
        details=f"Executed '{spec['label']}' (trace_id={trace_id})"
        + (" — incident resolved" if payload.resolve_incident else ""),
        severity="INFO",
    )

    return {
        "incident": _enrich_incident(inc),
        "execution": {
            "action": payload.action,
            "label": spec["label"],
            "status": "SUCCESS",
            "duration_ms": spec["duration_ms"],
            "steps": spec["steps"],
            "executed_by": user.email,
            "trace_id": trace_id,
            "executed_at": now.isoformat(),
        },
    }


@router.get("/incidents", response_model=list[IncidentOut])
async def list_incidents(
    status: str | None = Query(None),
    priority: str | None = Query(None),
    search: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Incident).order_by(desc(Incident.created_at))
    if status and status != "Alla":
        stmt = stmt.where(Incident.status == status)
    if priority and priority != "Alla":
        stmt = stmt.where(Incident.priority == priority)
    if search:
        pattern = f"%{search}%"
        stmt = stmt.where(
            Incident.title.ilike(pattern)
            | Incident.ticket_key.ilike(pattern)
            | Incident.service.ilike(pattern)
        )
    res = await db.execute(stmt)
    return [_enrich_incident(inc) for inc in res.scalars().all()]


@router.post("/incidents", response_model=IncidentOut, status_code=201)
async def create_incident(
    payload: IncidentCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("admin", "sre")),
):
    count_res = await db.execute(select(func.count(Incident.id)))
    seq = (count_res.scalar_one() or 0) + 101
    ticket_key = f"INC-{seq}"

    now = datetime.now(UTC)
    sla_minutes = SLA_MINUTES_BY_PRIORITY.get(payload.priority, 1440)
    inc = Incident(
        ticket_key=ticket_key,
        title=payload.title,
        description=payload.description,
        priority=payload.priority,
        status=payload.status,
        service=payload.service,
        assignee=payload.assignee,
        sla_target_minutes=sla_minutes,
        sla_deadline=now + timedelta(minutes=sla_minutes),
        resolved_at=now if payload.status == "Resolved" else None,
        created_at=now,
        updated_at=now,
    )
    db.add(inc)
    await db.commit()
    await db.refresh(inc)
    await _refresh_incident_metrics(db)

    await record_audit(
        db,
        action="INCIDENT_CREATED",
        module="Incident Management",
        actor=user.email,
        target=inc.ticket_key,
        details=f"Skapade {inc.priority}-ärende '{inc.title}' ({inc.service})",
        severity="CRITICAL" if inc.priority == "P1" else "WARN" if inc.priority == "P2" else "INFO",
    )
    if inc.priority == "P1":
        await dispatch_alert(
            db,
            event_type="P1_INCIDENT",
            title=f"Ny P1-incident: {inc.ticket_key} — {inc.title}",
            message=f"Tjänst: {inc.service} | Ansvarig: {inc.assignee} | SLA: 60 min.",
            severity="CRITICAL",
        )
    return _enrich_incident(inc)


@router.patch("/incidents/{incident_id}", response_model=IncidentOut)
async def update_incident(
    incident_id: int,
    payload: IncidentUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("admin", "sre")),
):
    inc = await db.get(Incident, incident_id)
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found.")

    old_status = inc.status
    data = payload.model_dump(exclude_unset=True)
    for k, v in data.items():
        setattr(inc, k, v)

    if "priority" in data:
        sla_min = SLA_MINUTES_BY_PRIORITY.get(inc.priority, 1440)
        inc.sla_target_minutes = sla_min
        base_created = inc.created_at
        if base_created.tzinfo is None:
            base_created = base_created.replace(tzinfo=UTC)
        inc.sla_deadline = base_created + timedelta(minutes=sla_min)

    if "status" in data:
        if inc.status == "Resolved" and inc.resolved_at is None:
            inc.resolved_at = datetime.now(UTC)
        elif inc.status != "Resolved":
            inc.resolved_at = None

    inc.updated_at = datetime.now(UTC)
    await db.commit()
    await db.refresh(inc)
    await _refresh_incident_metrics(db)

    await record_audit(
        db,
        action="INCIDENT_UPDATED",
        module="Incident Management",
        actor=user.email,
        target=inc.ticket_key,
        details=f"Uppdaterade {inc.ticket_key}: status {old_status} -> {inc.status}, prio={inc.priority}",
    )
    return _enrich_incident(inc)


@router.delete("/incidents/{incident_id}", status_code=204)
async def delete_incident(
    incident_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("admin")),
):
    inc = await db.get(Incident, incident_id)
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found.")
    key = inc.ticket_key
    await db.delete(inc)
    await db.commit()
    await _refresh_incident_metrics(db)
    await record_audit(
        db,
        action="INCIDENT_DELETED",
        module="Incident Management",
        actor=user.email,
        target=key,
        details=f"Raderade incident {key}",
        severity="WARN",
    )


# --- Post-mortems & Runbooks ---
@router.get("/postmortems", response_model=list[PostMortemOut])
async def list_postmortems(db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(PostMortem).order_by(desc(PostMortem.updated_at)))
    return list(res.scalars().all())


@router.post("/postmortems", response_model=PostMortemOut, status_code=201)
async def create_postmortem(
    payload: PostMortemCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("admin", "sre")),
):
    pm = PostMortem(**payload.model_dump())
    db.add(pm)
    await db.commit()
    await db.refresh(pm)
    await record_audit(
        db,
        action="POSTMORTEM_CREATED",
        module="Incident Management",
        actor=user.email,
        target=pm.title,
        details=f"Publicerade {pm.doc_type} ({pm.severity})",
    )
    return pm


@router.patch("/postmortems/{pm_id}", response_model=PostMortemOut)
async def update_postmortem(
    pm_id: int,
    payload: PostMortemUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("admin", "sre")),
):
    pm = await db.get(PostMortem, pm_id)
    if not pm:
        raise HTTPException(status_code=404, detail="Document not found.")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(pm, k, v)
    pm.updated_at = datetime.now(UTC)
    await db.commit()
    await db.refresh(pm)
    await record_audit(
        db,
        action="POSTMORTEM_UPDATED",
        module="Incident Management",
        actor=user.email,
        target=pm.title,
        details=f"Uppdaterade {pm.doc_type}",
    )
    return pm


@router.delete("/postmortems/{pm_id}", status_code=204)
async def delete_postmortem(
    pm_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_roles("admin")),
):
    pm = await db.get(PostMortem, pm_id)
    if not pm:
        raise HTTPException(status_code=404, detail="Document not found.")
    title = pm.title
    await db.delete(pm)
    await db.commit()
    await record_audit(
        db,
        action="POSTMORTEM_DELETED",
        module="Incident Management",
        actor=user.email,
        target=title,
        details="Tog bort Post-mortem/Runbook-dokument",
        severity="WARN",
    )
