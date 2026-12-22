from datetime import datetime
from typing import Literal
from urllib.parse import urlparse

from pydantic import BaseModel, ConfigDict, Field, field_serializer


# --- Observability ---
class EndpointCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    url: str = Field(..., min_length=4, max_length=500)
    method: Literal["GET", "HEAD", "POST"] = "GET"
    expected_status: int = Field(200, ge=100, le=599)
    region: str = "eu-north-1"


class EndpointOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    url: str
    method: str
    expected_status: int
    region: str
    last_status_code: int
    last_latency_ms: float
    is_up: bool
    uptime_pct: float
    last_checked_at: datetime


class ChaosConfigRequest(BaseModel):
    active: bool
    mode: Literal["none", "latency_spike", "service_outage", "packet_loss"] = "none"
    latency_ms: int = Field(0, ge=0, le=5000)
    target_endpoint_id: int | None = None
    reason: str = "Planerad Chaos Engineering-övning"


# --- IaC Blueprint Generator ---
class IaCBlueprintRequest(BaseModel):
    project_name: str = Field("cloudops-workload", min_length=2, max_length=40)
    environment: Literal["Dev", "Staging", "Prod"] = "Prod"
    aws_region: str = "eu-north-1"
    instance_type: str = "t3.medium"
    vpc_layout: Literal["Single-AZ", "Multi-AZ"] = "Multi-AZ"
    vpc_cidr: str = "10.20.0.0/16"
    backup_policy: Literal["None", "Daily", "Hourly", "Weekly"] = "Daily"
    backup_retention_days: int = Field(14, ge=1, le=365)
    strict_ssh_cidr: str = "203.0.113.10/32"
    enable_https_only: bool = True
    enable_kms_encryption: bool = True
    enable_waf: bool = True
    enable_flow_logs: bool = True
    enable_imdsv2: bool = True


class IaCBlueprintResponse(BaseModel):
    files: dict[str, str]
    estimated_monthly_usd: float
    security_highlights: list[str]
    architecture_summary: str


# --- Incidents & Post-Mortems ---
PriorityType = Literal["P1", "P2", "P3", "P4"]
StatusType = Literal["Open", "In Progress", "Waiting", "Resolved"]


class IncidentCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    description: str = ""
    priority: PriorityType = "P3"
    status: StatusType = "Open"
    service: str = "Core Platform"
    assignee: str = "SRE On-Call"


class IncidentUpdate(BaseModel):
    title: str | None = Field(None, min_length=3, max_length=200)
    description: str | None = None
    priority: PriorityType | None = None
    status: StatusType | None = None
    service: str | None = None
    assignee: str | None = None


class IncidentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    ticket_key: str
    title: str
    description: str
    priority: str
    status: str
    service: str
    assignee: str
    sla_target_minutes: int
    sla_deadline: datetime
    sla_remaining_minutes: int = 0
    sla_breached: bool = False
    sla_progress_pct: float = 0.0
    resolved_at: datetime | None
    created_at: datetime
    updated_at: datetime


class PostMortemCreate(BaseModel):
    incident_key: str | None = None
    title: str = Field(..., min_length=3, max_length=200)
    doc_type: Literal["Post-mortem", "Runbook"] = "Post-mortem"
    severity: PriorityType = "P2"
    author: str = "Platform SRE"
    tags: str = "rca,aws,network"
    markdown_content: str = Field(..., min_length=10)


class PostMortemUpdate(BaseModel):
    title: str | None = None
    doc_type: Literal["Post-mortem", "Runbook"] | None = None
    severity: PriorityType | None = None
    author: str | None = None
    tags: str | None = None
    markdown_content: str | None = None


class PostMortemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    incident_key: str | None
    title: str
    doc_type: str
    severity: str
    author: str
    tags: str
    markdown_content: str
    created_at: datetime
    updated_at: datetime


# --- Security & Compliance ---
class ManualCheckToggle(BaseModel):
    checked: bool
    notes: str = ""


class RemediateRequest(BaseModel):
    dry_run: bool = False


# --- Auth & RBAC ---
RoleType = Literal["viewer", "sre", "admin"]


class LoginRequest(BaseModel):
    email: str
    password: str


class DemoSwitchRequest(BaseModel):
    role: RoleType


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    full_name: str
    role: str
    is_active: bool


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# --- Alert Webhooks ---
class AlertWebhookCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    provider: Literal["Slack", "Teams", "PagerDuty", "Custom"] = "Slack"
    url: str = Field(..., min_length=8, max_length=500)
    enabled: bool = True
    events: str = "CHAOS,P1_INCIDENT,SECURITY_CRITICAL"


class AlertWebhookOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    provider: str
    url: str
    enabled: bool
    events: str
    last_status: str
    last_triggered_at: datetime | None
    created_at: datetime

    @field_serializer("url")
    def _mask_webhook_url(self, url: str) -> str:
        parsed = urlparse(url)
        if not parsed.scheme or not parsed.netloc:
            return "****"
        segments = [seg for seg in parsed.path.split("/") if seg]
        prefix = f"/{segments[0]}" if segments else ""
        return f"{parsed.scheme}://{parsed.netloc}{prefix}/...****"


# --- Audit Logs ---
class AuditLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    action: str
    module: str
    actor: str
    severity: str
    target: str
    details: str
    ip_address: str = "127.0.0.1"
    request_id: str = "-"
    created_at: datetime
