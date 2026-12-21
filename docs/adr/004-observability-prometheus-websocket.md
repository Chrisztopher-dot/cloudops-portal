# ADR-004: Observability Stack — Prometheus Metrics, Correlation IDs & WebSockets

- **Status**: Accepted
- **Date**: 2026-12-21
- **Deciders**: SRE & Observability

## Context
Modern control planes require both real-time operator feedback (sub-second latency graphs and host telemetry) and long-term, standards-compliant observability for alerting and post-incident RCA.

## Decision
1. **Prometheus + Grafana**: FastAPI exposes native `/metrics` via `prometheus-fastapi-instrumentator` plus custom domain gauges (`cloudops_security_score`, `cloudops_chaos_active`, `cloudops_active_incidents_total`), scraped by Prometheus and visualized in pre-provisioned Grafana dashboards (`monitoring/grafana/`).
2. **Real-Time WebSocket Telemetry (`/ws/telemetry`)**: Pushes live host CPU/RAM/disk metrics and chaos state directly to the React dashboard without aggressive HTTP polling.
3. **Request Correlation (`X-Request-ID`) & Structured JSON Logs**: Every HTTP request is tagged with a correlation ID propagated into structured JSON logs and PostgreSQL `audit_logs` records for end-to-end traceability.

## Consequences
- **Positive**: Operators can trace any UI action or Chaos drill across browser, API logs, Prometheus metrics, and PostgreSQL audit trail.
- **Trade-off**: Nginx reverse proxy requires WebSocket upgrade headers (`Upgrade` / `Connection`) on `/ws/` (configured in `nginx/nginx.conf`).
