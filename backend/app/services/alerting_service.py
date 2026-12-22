import ipaddress
import socket
from datetime import UTC, datetime
from urllib.parse import urlparse

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.logging_config import logger
from app.models import AlertWebhook


def _is_safe_webhook_url(url: str) -> bool:
    """Block SSRF attempts against non-HTTPS, loopback, link-local (IMDS), or private IPs."""
    parsed = urlparse(url)
    if parsed.scheme != "https" or not parsed.hostname:
        return False
    host = parsed.hostname.strip().lower()
    if host in {"localhost", "metadata.google.internal"}:
        return False
    try:
        ip = ipaddress.ip_address(host)
        return ip.is_global
    except ValueError:
        pass
    try:
        addrinfos = socket.getaddrinfo(host, parsed.port or 443, type=socket.SOCK_STREAM)
    except OSError:
        return False
    if not addrinfos:
        return False
    for info in addrinfos:
        resolved_ip = ipaddress.ip_address(info[4][0])
        if not resolved_ip.is_global:
            return False
    return True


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

        status_text = "200 OK (Simulated demo webhook)"
        is_demo = "CLOUDOPS_DEMO" in wh.url or "demo" in wh.url.lower()
        if not is_demo:
            if not _is_safe_webhook_url(wh.url):
                status_text = "Blocked (SSRF protection: HTTPS & public host required)"
            else:
                try:
                    async with httpx.AsyncClient(timeout=3.0, follow_redirects=False) as client:
                        resp = await client.post(wh.url, json=payload)
                        status_text = f"HTTP {resp.status_code}"
                except Exception as exc:
                    status_text = f"Error: {type(exc).__name__}"

        wh.last_status = status_text
        wh.last_triggered_at = now
        results.append({"webhook": wh.name, "provider": wh.provider, "status": status_text})
        logger.info("alert_dispatched webhook=%s event=%s status=%s", wh.name, event_type, status_text)

    if results:
        await db.commit()
    return results
