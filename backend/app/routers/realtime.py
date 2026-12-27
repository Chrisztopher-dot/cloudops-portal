import asyncio
import platform
import time
from datetime import UTC, datetime

import psutil
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, status

from app.auth import decode_access_token
from app.config import settings
from app.services.chaos_service import chaos_service

router = APIRouter(tags=["Realtime WebSockets"])

# Prime psutil CPU counter so the first WebSocket snapshot never returns 0.0%
psutil.cpu_percent(interval=None)


def _snapshot_host() -> dict:
    vm = psutil.virtual_memory()
    disk = psutil.disk_usage("/")
    cpu_pct = psutil.cpu_percent(interval=None)
    net = psutil.net_io_counters()
    chaos = chaos_service.get_state()
    if chaos["active"] and chaos["mode"] == "latency_spike":
        cpu_pct = min(98.5, round(cpu_pct + 28.0, 1))
    return {
        "hostname": f"cloudops-prod-{settings.aws_region}" if settings.mock_aws else platform.node(),
        "os": f"{platform.system()} {platform.release()}",
        "cpu_percent": round(cpu_pct, 1),
        "cpu_cores": psutil.cpu_count(logical=True) or 1,
        "memory_percent": round(vm.percent, 1),
        "memory_used_gb": round(vm.used / (1024**3), 2),
        "memory_total_gb": round(vm.total / (1024**3), 2),
        "disk_percent": round(disk.percent, 1),
        "disk_used_gb": round(disk.used / (1024**3), 2),
        "disk_total_gb": round(disk.total / (1024**3), 2),
        "net_sent_mb": round(net.bytes_sent / (1024**2), 2),
        "net_recv_mb": round(net.bytes_recv / (1024**2), 2),
        "uptime_seconds": int(time.time() - psutil.boot_time()),
        "timestamp": datetime.now(UTC).isoformat(),
    }


@router.websocket("/ws/telemetry")
async def websocket_telemetry(websocket: WebSocket):
    if settings.environment.lower() == "production" or settings.require_auth_for_reads:
        token = websocket.query_params.get("token", "").strip()
        if not token:
            auth_header = websocket.headers.get("authorization", "")
            if auth_header.startswith("Bearer "):
                token = auth_header.split(" ", 1)[1].strip()
        if not token:
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION, reason="Authentication required")
            return
        try:
            decode_access_token(token)
        except Exception:
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION, reason="Invalid or expired token")
            return

    await websocket.accept()
    try:
        while True:
            payload = {
                "type": "telemetry",
                "host": _snapshot_host(),
                "chaos": chaos_service.get_state(),
            }
            await websocket.send_json(payload)
            await asyncio.sleep(2.5)
    except WebSocketDisconnect:
        return
    except Exception:
        return
