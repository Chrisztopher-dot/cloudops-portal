import io
import zipfile

import pytest

from app.services.aws_service import aws_service


async def _get_token(client, role: str = "admin") -> str:
    resp = await client.post("/api/auth/demo-switch", json={"role": role})
    assert resp.status_code == 200
    return resp.json()["access_token"]


@pytest.mark.asyncio
async def test_health_correlation_id_and_prometheus_metrics(client):
    health = await client.get("/api/health")
    assert health.status_code == 200
    assert "x-request-id" in health.headers
    assert "x-trace-id" in health.headers
    assert "traceparent" in health.headers
    body = health.json()
    assert body["status"] == "healthy"
    assert body["mock_aws"] is True
    assert body["features"]["rbac_jwt"] is True
    assert body["features"]["slo_error_budget"] is True
    assert body["features"]["distributed_tracing"] is True
    assert body["features"]["runbook_automation"] is True

    slo = await client.get("/api/observability/slo")
    assert slo.status_code == 200
    assert slo.json()["target_pct"] == 99.9
    assert slo.json()["budget_total_minutes"] == 43.2

    metrics = await client.get("/metrics")
    assert metrics.status_code == 200
    assert "cloudops_chaos_active" in metrics.text


@pytest.mark.asyncio
async def test_jwt_login_and_rbac_enforcement(client):
    # Real password login
    login = await client.post("/api/auth/login", json={"email": "admin@cloudops.se", "password": "cloudops"})
    assert login.status_code == 200
    admin_token = login.json()["access_token"]
    assert login.json()["user"]["role"] == "admin"

    # Viewer cannot trigger Chaos Engineering (403 Forbidden)
    viewer_token = await _get_token(client, "viewer")
    forbidden = await client.post(
        "/api/observability/chaos",
        headers={"Authorization": f"Bearer {viewer_token}"},
        json={"active": True, "mode": "latency_spike", "latency_ms": 500},
    )
    assert forbidden.status_code == 403

    # Admin can verify /me
    me = await client.get("/api/auth/me", headers={"Authorization": f"Bearer {admin_token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "admin@cloudops.se"


@pytest.mark.asyncio
async def test_observability_host_aws_chaos_and_webhooks(client):
    sre_token = await _get_token(client, "sre")
    headers = {"Authorization": f"Bearer {sre_token}"}

    host = await client.get("/api/observability/host-metrics")
    assert host.status_code == 200
    assert "cpu_percent" in host.json()

    aws = await client.get("/api/aws/instances")
    assert aws.status_code == 200
    assert len(aws.json()["instances"]) >= 3

    chaos_on = await client.post(
        "/api/observability/chaos",
        headers=headers,
        json={"active": True, "mode": "latency_spike", "latency_ms": 900, "reason": "Pytest Chaos"},
    )
    assert chaos_on.status_code == 200
    assert chaos_on.json()["active"] is True

    probe = await client.post("/api/observability/endpoints/probe")
    assert probe.status_code == 200
    assert probe.json()["chaos_active"] is True

    test_alert = await client.post("/api/alerts/test", headers=headers)
    assert test_alert.status_code == 200
    assert test_alert.json()["sent"] >= 1

    chaos_off = await client.post(
        "/api/observability/chaos",
        headers=headers,
        json={"active": False, "mode": "none", "latency_ms": 0},
    )
    assert chaos_off.status_code == 200
    assert chaos_off.json()["active"] is False


@pytest.mark.asyncio
async def test_finops_topology_drift_and_auto_remediation(client):
    aws_service.reset_mock_state()
    admin_token = await _get_token(client, "admin")
    headers = {"Authorization": f"Bearer {admin_token}"}

    finops = await client.get("/api/finops/overview")
    assert finops.status_code == 200
    assert finops.json()["potential_monthly_savings_usd"] > 0
    assert len(finops.json()["idle_resources"]) >= 3

    topo = await client.get("/api/topology/network")
    assert topo.status_code == 200
    assert topo.json()["vpc"]["cidr"] == "10.20.0.0/16"

    drift_before = await client.get("/api/topology/drift")
    assert drift_before.status_code == 200
    assert drift_before.json()["total_drifts"] > 0

    # Dry-run remediation does not mutate state
    dry = await client.post("/api/security/remediate/auto-ssh-open", headers=headers, json={"dry_run": True})
    assert dry.status_code == 200
    assert dry.json()["remediation"]["applied"] is False
    assert len(dry.json()["remediation"]["actions"]) >= 1

    # Apply remediation fixes SSH exposure and reduces drift
    applied = await client.post("/api/security/remediate/auto-ssh-open", headers=headers, json={"dry_run": False})
    assert applied.status_code == 200
    assert applied.json()["remediation"]["applied"] is True

    drift_after = await client.get("/api/topology/drift")
    assert drift_after.json()["total_drifts"] < drift_before.json()["total_drifts"]
    aws_service.reset_mock_state()


@pytest.mark.asyncio
async def test_iac_blueprint_generation_and_zip(client):
    payload = {
        "project_name": "edge-platform",
        "environment": "Prod",
        "aws_region": "eu-north-1",
        "instance_type": "m6i.large",
        "vpc_layout": "Multi-AZ",
        "backup_policy": "Daily",
        "backup_retention_days": 30,
        "enable_kms_encryption": True,
        "enable_waf": True,
    }
    resp = await client.post("/api/iac/generate", json=payload)
    assert resp.status_code == 200
    data = resp.json()
    assert set(data["files"].keys()) == {"main.tf", "security.tf", "variables.tf"}

    zip_resp = await client.post("/api/iac/download-zip", json=payload)
    assert zip_resp.status_code == 200
    with zipfile.ZipFile(io.BytesIO(zip_resp.content)) as zf:
        assert {"main.tf", "security.tf", "variables.tf", "README.md"}.issubset(set(zf.namelist()))


@pytest.mark.asyncio
async def test_incidents_sla_postmortems_and_security_audit(client):
    admin_token = await _get_token(client, "admin")
    headers = {"Authorization": f"Bearer {admin_token}"}

    create = await client.post(
        "/api/incidents",
        headers=headers,
        json={
            "title": "API Gateway 502 i eu-north-1",
            "description": "Testincident för SLA & webhook",
            "priority": "P1",
            "status": "Open",
            "service": "Core API",
            "assignee": "Test SRE",
        },
    )
    assert create.status_code == 201
    inc = create.json()
    assert inc["sla_target_minutes"] == 60

    patch = await client.patch(f"/api/incidents/{inc['id']}", headers=headers, json={"status": "Resolved"})
    assert patch.status_code == 200
    assert patch.json()["resolved_at"] is not None

    audit = await client.get("/api/security/audit?log_scan=true")
    assert audit.status_code == 200

    toggle = await client.put(
        "/api/security/checklist/manual-dr-drill",
        headers=headers,
        json={"checked": True, "notes": "Verifierad i Q4"},
    )
    assert toggle.status_code == 200

    logs = await client.get("/api/audit/logs?limit=25")
    assert logs.status_code == 200
    actions = {entry["action"] for entry in logs.json()}
    assert "SECURITY_SCAN_EXECUTED" in actions
    assert "COMPLIANCE_CHECK_UPDATED" in actions


@pytest.mark.asyncio
async def test_production_mode_blocks_demo_switch_and_unauthenticated_reads(client, monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "environment", "production")
    monkeypatch.setattr(settings, "allow_demo_switch", False)

    # Unauthenticated read must be blocked with 401
    unauth = await client.get("/api/aws/instances")
    assert unauth.status_code == 401

    # Demo role switch must be blocked with 403 (after auth or 401 without token)
    login = await client.post("/api/auth/login", json={"email": "admin@cloudops.se", "password": "cloudops"})
    assert login.status_code == 200
    token = login.json()["access_token"]

    demo_blocked = await client.post(
        "/api/auth/demo-switch",
        headers={"Authorization": f"Bearer {token}"},
        json={"role": "admin"},
    )
    assert demo_blocked.status_code == 403

    # Authenticated read succeeds
    authed = await client.get("/api/aws/instances", headers={"Authorization": f"Bearer {token}"})
    assert authed.status_code == 200


@pytest.mark.asyncio
async def test_slo_burn_rate_and_runbook_execution(client):
    sre_token = await _get_token(client, "sre")
    headers = {"Authorization": f"Bearer {sre_token}"}

    # Trigger chaos and verify SLO burn rate jumps
    await client.post(
        "/api/observability/chaos",
        headers=headers,
        json={"active": True, "mode": "service_outage", "latency_ms": 0},
    )
    slo_chaos = await client.get("/api/observability/slo")
    assert slo_chaos.status_code == 200
    assert slo_chaos.json()["status"] == "BURNING"
    assert slo_chaos.json()["burn_rate"] >= 6.0

    # Restore normal ops
    await client.post(
        "/api/observability/chaos",
        headers=headers,
        json={"active": False, "mode": "none", "latency_ms": 0},
    )

    # Execute a self-service runbook action on an existing incident
    incidents = (await client.get("/api/incidents")).json()
    assert len(incidents) >= 1
    inc_id = incidents[0]["id"]

    runbook = await client.post(
        f"/api/incidents/{inc_id}/runbook-action",
        headers=headers,
        json={"action": "restart_service", "resolve_incident": False},
    )
    assert runbook.status_code == 200
    assert runbook.json()["execution"]["status"] == "SUCCESS"
    assert len(runbook.json()["execution"]["steps"]) >= 3
    assert runbook.json()["execution"]["trace_id"] != "-"


def test_production_secret_validation_rejects_weak_defaults():
    from app.config import Settings

    weak = Settings(
        environment="production",
        jwt_secret="cloudops-portal-dev-jwt-secret-change-in-production",
        admin_password="cloudops",
        cors_origins="*",
    )
    with pytest.raises(RuntimeError, match="Insecure production configuration"):
        weak.validate_production_secrets()

    strong = Settings(
        environment="production",
        jwt_secret="a" * 48,
        admin_password="StrongProdPassword!987",
        cors_origins="https://cloudops.example.com",
    )
    strong.validate_production_secrets()


def test_jwt_rejects_algorithm_confusion():
    import base64
    import hashlib
    import hmac
    import json
    import time

    from fastapi import HTTPException

    from app.auth import decode_access_token
    from app.config import settings

    def _b64(obj: dict) -> str:
        return base64.urlsafe_b64encode(json.dumps(obj).encode()).rstrip(b"=").decode()

    header = _b64({"alg": "none", "typ": "JWT"})
    payload = _b64({"sub": "1", "email": "admin@cloudops.se", "role": "admin", "exp": int(time.time()) + 300})
    sig = base64.urlsafe_b64encode(
        hmac.new(settings.jwt_secret.encode(), f"{header}.{payload}".encode(), hashlib.sha256).digest()
    ).rstrip(b"=").decode()

    with pytest.raises(HTTPException) as exc:
        decode_access_token(f"{header}.{payload}.{sig}")
    assert exc.value.status_code == 401


def test_webhook_ssrf_guard_blocks_internal_targets():
    from app.services.alerting_service import _is_safe_webhook_url

    assert _is_safe_webhook_url("http://hooks.slack.com/services/T/B/X") is False
    assert _is_safe_webhook_url("https://169.254.169.254/latest/meta-data/") is False
    assert _is_safe_webhook_url("https://127.0.0.1/admin") is False
    assert _is_safe_webhook_url("https://10.0.0.5/internal") is False
    assert _is_safe_webhook_url("https://localhost:8000/api/health") is False
    assert _is_safe_webhook_url("https://8.8.8.8/webhook") is True


def test_pbkdf2_600k_and_legacy_120k_backwards_compatibility():
    import hashlib

    from app.auth import PBKDF2_ITERATIONS, hash_password, verify_password

    new_hash = hash_password("StrongTestPass!123")
    assert new_hash.startswith(f"pbkdf2_sha256${PBKDF2_ITERATIONS}$")
    assert verify_password("StrongTestPass!123", new_hash) is True
    assert verify_password("wrong", new_hash) is False

    # Legacy 2-part hash (120,000 iterations) must continue verifying cleanly
    salt = "abcdef0123456789abcdef0123456789"
    legacy_dk = hashlib.pbkdf2_hmac("sha256", b"cloudops", salt.encode("utf-8"), 120_000).hex()
    legacy_hash = f"{salt}${legacy_dk}"
    assert verify_password("cloudops", legacy_hash) is True
    assert verify_password("wrong", legacy_hash) is False


@pytest.mark.asyncio
async def test_incident_mutations_enforce_rbac(client):
    viewer_token = await _get_token(client, "viewer")
    sre_token = await _get_token(client, "sre")
    viewer_headers = {"Authorization": f"Bearer {viewer_token}"}
    sre_headers = {"Authorization": f"Bearer {sre_token}"}

    # Viewer cannot create incidents
    denied_create = await client.post(
        "/api/incidents",
        headers=viewer_headers,
        json={
            "title": "Unauthorized incident",
            "description": "Should be blocked",
            "priority": "P3",
            "status": "Open",
            "service": "Core API",
            "assignee": "Viewer",
        },
    )
    assert denied_create.status_code == 403

    # SRE can create, but cannot delete (admin-only)
    created = await client.post(
        "/api/incidents",
        headers=sre_headers,
        json={
            "title": "SRE created incident",
            "description": "RBAC check",
            "priority": "P3",
            "status": "Open",
            "service": "Core API",
            "assignee": "SRE",
        },
    )
    assert created.status_code == 201
    inc_id = created.json()["id"]

    denied_delete = await client.delete(f"/api/incidents/{inc_id}", headers=sre_headers)
    assert denied_delete.status_code == 403


@pytest.mark.asyncio
async def test_webhook_urls_are_masked_in_api_responses(client):
    resp = await client.get("/api/alerts/webhooks")
    assert resp.status_code == 200
    hooks = resp.json()
    assert len(hooks) >= 1
    for hook in hooks:
        assert "CLOUDOPS_DEMO" not in hook["url"]
        assert "****" in hook["url"]
        assert hook["url"].startswith("https://")


@pytest.mark.asyncio
async def test_websocket_telemetry_auth_in_production(client, monkeypatch):
    from fastapi import status as fa_status

    from app.config import settings
    from app.routers.realtime import websocket_telemetry

    class FakeWebSocket:
        def __init__(self, token: str | None = None, auth_header: str | None = None):
            self.query_params = {"token": token} if token else {}
            self.headers = {"authorization": auth_header} if auth_header else {}
            self.closed_code = None
            self.accepted = False

        async def close(self, code=1000, reason=None):
            self.closed_code = code

        async def accept(self):
            self.accepted = True

        async def send_json(self, _payload):
            raise RuntimeError("stop loop after first frame")

    monkeypatch.setattr(settings, "environment", "production")

    # Missing token must be rejected with 1008
    ws_unauth = FakeWebSocket()
    await websocket_telemetry(ws_unauth)
    assert ws_unauth.accepted is False
    assert ws_unauth.closed_code == fa_status.WS_1008_POLICY_VIOLATION

    # Invalid token must be rejected with 1008
    ws_bad = FakeWebSocket(token="invalid.jwt.token")
    await websocket_telemetry(ws_bad)
    assert ws_bad.accepted is False
    assert ws_bad.closed_code == fa_status.WS_1008_POLICY_VIOLATION

    # Valid JWT must be accepted (switch back briefly to mint demo token)
    monkeypatch.setattr(settings, "environment", "development")
    token = await _get_token(client, "viewer")
    monkeypatch.setattr(settings, "environment", "production")

    ws_ok = FakeWebSocket(token=token)
    await websocket_telemetry(ws_ok)
    assert ws_ok.accepted is True
    assert ws_ok.closed_code is None


@pytest.mark.asyncio
async def test_iac_generator_uses_aws_provider_v6(client):
    resp = await client.post(
        "/api/iac/generate",
        json={
            "project_name": "sync-check",
            "environment": "Prod",
            "aws_region": "eu-north-1",
            "vpc_cidr": "10.30.0.0/16",
            "vpc_layout": "Multi-AZ",
            "instance_type": "t3.micro",
            "strict_ssh_cidr": "203.0.113.10/32",
            "backup_policy": "Daily",
            "backup_retention_days": 14,
            "enable_kms_encryption": True,
            "enable_imdsv2": True,
            "enable_https_only": True,
            "enable_waf": False,
            "enable_flow_logs": False,
        },
    )
    assert resp.status_code == 200
    assert 'version = "~> 6.0"' in resp.json()["files"]["main.tf"]
