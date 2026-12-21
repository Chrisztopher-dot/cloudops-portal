from datetime import UTC, datetime

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.logging_config import logger
from app.models import AlertWebhook


async def dispatch_alert(
    db: AsyncSession,
    *,
    event_type: str,
    title: str,
    message: str,
    severity: str = "CRITICAL",
) -> list[dict]:
    """Dispatches formatted alert notifications to all enabled matching webhooks."""
    res = await db.execute(select(AlertWebhook).where(AlertWebhook.enabled.is_(True)))
    webhooks = list(res.scalars().all())
    results: list[dict] = []
    now = datetime.now(UTC)

    for wh in webhooks:
        subscribed = {e.strip().upper() for e in wh.events.split(",") if e.strip()}
        if event_type.upper() not in subscribed and "ALL" not in subscribed:
            continue

        payload = {
            "source": "CloudOps Portal",
            "event": event_type,
            "severity": severity,
            "title": title,
            "text": f"[{severity}] {title}\n{message}",
            "timestamp": now.isoformat(),
        }

        status_text = "200 OK (Simulerad demo-webhook)"
        is_demo = "CLOUDOPS_DEMO" in wh.url or "demo" in wh.url.lower()
        if not is_demo:
            try:
                async with httpx.AsyncClient(timeout=3.0) as client:
                    resp = await client.post(wh.url, json=payload)
                    status_text = f"HTTP {resp.status_code}"
            except Exception as exc:
                status_text = f"Fel: {type(exc).__name__}"

        wh.last_status = status_text
        wh.last_triggered_at = now
        results.append({"webhook": wh.name, "provider": wh.provider, "status": status_text})
        logger.info("alert_dispatched webhook=%s event=%s status=%s", wh.name, event_type, status_text)

    if results:
        await db.commit()
    return results
