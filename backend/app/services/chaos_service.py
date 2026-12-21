from dataclasses import asdict, dataclass
from datetime import UTC, datetime

from app.metrics import CHAOS_ACTIVE_GAUGE, CHAOS_EVENTS_COUNTER, CHAOS_INJECTED_LATENCY_MS


@dataclass
class ChaosState:
    active: bool = False
    mode: str = "none"  # none | latency_spike | service_outage | packet_loss
    latency_ms: int = 0
    target_endpoint_id: int | None = None
    reason: str = ""
    triggered_at: str | None = None


class ChaosService:
    def __init__(self) -> None:
        self._state = ChaosState()
        CHAOS_ACTIVE_GAUGE.set(0)
        CHAOS_INJECTED_LATENCY_MS.set(0)

    def get_state(self) -> dict:
        state_dict = asdict(self._state)
        state_dict["active_alerts"] = self._build_alerts()
        return state_dict

    def update_state(
        self,
        *,
        active: bool,
        mode: str,
        latency_ms: int,
        target_endpoint_id: int | None,
        reason: str,
    ) -> dict:
        if not active or mode == "none":
            self._state = ChaosState()
            CHAOS_ACTIVE_GAUGE.set(0)
            CHAOS_INJECTED_LATENCY_MS.set(0)
        else:
            effective_latency = latency_ms if latency_ms > 0 else (850 if mode == "latency_spike" else 1800)
            self._state = ChaosState(
                active=True,
                mode=mode,
                latency_ms=effective_latency,
                target_endpoint_id=target_endpoint_id,
                reason=reason,
                triggered_at=datetime.now(UTC).isoformat(),
            )
            CHAOS_ACTIVE_GAUGE.set(1)
            CHAOS_INJECTED_LATENCY_MS.set(effective_latency)
            CHAOS_EVENTS_COUNTER.labels(mode=mode).inc()
        return self.get_state()

    def _build_alerts(self) -> list[dict]:
        if not self._state.active:
            return []
        if self._state.mode == "service_outage":
            return [
                {
                    "id": "CHAOS-ALERT-OUTAGE",
                    "severity": "CRITICAL",
                    "title": "Simulerad driftstörning aktiv (HTTP 503 Service Unavailable)",
                    "metric": "cloudops_chaos_active == 1",
                    "triggered_at": self._state.triggered_at,
                }
            ]
        if self._state.mode == "latency_spike":
            return [
                {
                    "id": "CHAOS-ALERT-LATENCY",
                    "severity": "WARNING",
                    "title": f"Förhöjd P99-latens detekterad (+{self._state.latency_ms} ms)",
                    "metric": f"cloudops_chaos_injected_latency_ms == {self._state.latency_ms}",
                    "triggered_at": self._state.triggered_at,
                }
            ]
        return [
            {
                "id": "CHAOS-ALERT-PACKETLOSS",
                "severity": "WARNING",
                "title": "Simulerad paketförlust / intermittent 502 på API-gateway",
                "metric": "cloudops_chaos_active == 1",
                "triggered_at": self._state.triggered_at,
            }
        ]


chaos_service = ChaosService()
