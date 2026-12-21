from prometheus_client import Counter, Gauge

CHAOS_ACTIVE_GAUGE = Gauge(
    "cloudops_chaos_active",
    "1 when Chaos Engineering simulation is active, 0 otherwise",
)
CHAOS_INJECTED_LATENCY_MS = Gauge(
    "cloudops_chaos_injected_latency_ms",
    "Simulated latency in milliseconds injected by Chaos mode",
)
SECURITY_SCORE_GAUGE = Gauge(
    "cloudops_security_readiness_score",
    "Current CloudOps Security & Readiness compliance score (0-100)",
)
ACTIVE_INCIDENTS_GAUGE = Gauge(
    "cloudops_active_incidents_total",
    "Number of non-resolved incidents by priority",
    ["priority"],
)
IAC_GENERATIONS_COUNTER = Counter(
    "cloudops_iac_blueprints_generated_total",
    "Total number of Terraform blueprints generated",
    ["environment"],
)
CHAOS_EVENTS_COUNTER = Counter(
    "cloudops_chaos_events_total",
    "Total number of Chaos Engineering simulations triggered",
    ["mode"],
)
