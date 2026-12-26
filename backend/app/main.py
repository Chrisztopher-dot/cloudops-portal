import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from prometheus_fastapi_instrumentator import Instrumentator

from app.auth import decode_access_token
from app.config import settings
from app.database import AsyncSessionLocal, init_db
from app.logging_config import actor_ctx, logger, request_id_ctx, trace_id_ctx
from app.redis_client import cache_client
from app.routers import alerts, audit, auth, finops, iac, incidents, observability, realtime, security, topology
from app.seed import seed_database


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings.validate_production_secrets()
    await init_db()
    await cache_client.connect()
    if settings.auto_seed:
        async with AsyncSessionLocal() as session:
            await seed_database(session)
    logger.info("CloudOps Portal API started (env=%s, mock_aws=%s)", settings.environment, settings.mock_aws)
    yield
    await cache_client.close()


_is_prod = settings.environment.lower() == "production"
app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="Enterprise Infrastructure & Platform Control Plane API",
    docs_url=None if _is_prod else "/docs",
    redoc_url=None if _is_prod else "/redoc",
    openapi_url=None if _is_prod else "/openapi.json",
    lifespan=lifespan,
)

origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip() and o.strip() != "*"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Request-ID", "X-Trace-ID", "traceparent"],
)


@app.middleware("http")
async def correlation_and_rate_limit_middleware(request: Request, call_next):
    req_id = request.headers.get("X-Request-ID") or f"req-{uuid.uuid4().hex[:12]}"
    incoming_tp = request.headers.get("traceparent", "")
    tp_parts = incoming_tp.split("-")
    if len(tp_parts) == 4 and len(tp_parts[1]) == 32:
        trace_id = tp_parts[1]
    else:
        trace_id = request.headers.get("X-Trace-ID") or uuid.uuid4().hex
    span_id = uuid.uuid4().hex[:16]
    traceparent = f"00-{trace_id}-{span_id}-01"

    req_token = request_id_ctx.set(req_id)
    trace_token = trace_id_ctx.set(trace_id)
    actor_token = actor_ctx.set("anonymous")

    def _apply_security_headers(resp):
        resp.headers["X-Request-ID"] = req_id
        resp.headers["X-Trace-ID"] = trace_id
        resp.headers["traceparent"] = traceparent
        resp.headers.setdefault("X-Content-Type-Options", "nosniff")
        resp.headers.setdefault("X-Frame-Options", "DENY")
        resp.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        resp.headers.setdefault("Permissions-Policy", "geolocation=(), microphone=(), camera=()")
        return resp

    try:
        if request.url.path.startswith("/api/") and request.url.path != "/api/health":
            client_ip = request.client.host if request.client else "unknown"
            allowed, remaining = await cache_client.check_rate_limit(
                identifier=client_ip,
                limit=settings.rate_limit_per_minute,
                window_seconds=60,
            )
            if not allowed:
                return JSONResponse(
                    status_code=429,
                    content={"detail": "Rate limit exceeded. Please try again shortly."},
                    headers={"X-Request-ID": req_id, "X-Trace-ID": trace_id, "traceparent": traceparent},
                )

            # Enforce JWT authentication on all /api/* routes in production (except login/health)
            require_jwt = settings.environment.lower() == "production" or settings.require_auth_for_reads
            public_paths = {"/api/health", "/api/auth/login"}
            if require_jwt and request.url.path not in public_paths:
                auth_header = request.headers.get("Authorization", "")
                if not auth_header.startswith("Bearer "):
                    return JSONResponse(
                        status_code=401,
                        content={"detail": "Authentication required. Sign in with a JWT bearer token."},
                        headers={"X-Request-ID": req_id, "X-Trace-ID": trace_id, "traceparent": traceparent},
                    )
                try:
                    claims = decode_access_token(auth_header.split(" ", 1)[1].strip())
                    actor_ctx.set(claims.get("email", "authenticated-user"))
                except Exception:
                    return JSONResponse(
                        status_code=401,
                        content={"detail": "Invalid or expired JWT token."},
                        headers={"X-Request-ID": req_id, "X-Trace-ID": trace_id, "traceparent": traceparent},
                    )

            response = await call_next(request)
            response.headers["X-RateLimit-Remaining"] = str(remaining)
            return _apply_security_headers(response)

        response = await call_next(request)
        return _apply_security_headers(response)
    finally:
        request_id_ctx.reset(req_token)
        trace_id_ctx.reset(trace_token)
        actor_ctx.reset(actor_token)


# Expose /metrics for Prometheus
Instrumentator(
    should_group_status_codes=False,
    excluded_handlers=["/metrics"],
).instrument(app).expose(app, endpoint="/metrics", include_in_schema=True)

app.include_router(auth.router)
app.include_router(observability.router)
app.include_router(realtime.router)
app.include_router(alerts.router)
app.include_router(finops.router)
app.include_router(topology.router)
app.include_router(iac.router)
app.include_router(incidents.router)
app.include_router(security.router)
app.include_router(audit.router)


@app.get("/api/health", tags=["Health"])
async def health_check():
    return {
        "status": "healthy",
        "service": settings.app_name,
        "version": settings.app_version,
        "environment": settings.environment,
        "mock_aws": settings.mock_aws,
        "redis_connected": cache_client.connected,
        "features": {
            "rbac_jwt": True,
            "demo_mode": settings.environment != "production" and settings.allow_demo_switch,
            "websocket_telemetry": True,
            "finops_cost_explorer": True,
            "topology_and_drift": True,
            "auto_remediation": True,
            "alert_webhooks": True,
            "slo_error_budget": True,
            "distributed_tracing": True,
            "runbook_automation": True,
        },
    }
