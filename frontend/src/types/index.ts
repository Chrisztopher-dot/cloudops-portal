export interface HealthStatus {
  status: string;
  service: string;
  version: string;
  environment: string;
  mock_aws: boolean;
  redis_connected: boolean;
  features?: {
    rbac_jwt?: boolean;
    demo_mode?: boolean;
  };
}

export interface HostMetrics {
  hostname: string;
  os: string;
  cpu_percent: number;
  cpu_cores: number;
  memory_percent: number;
  memory_used_gb: number;
  memory_total_gb: number;
  disk_percent: number;
  disk_used_gb: number;
  disk_total_gb: number;
  net_sent_mb: number;
  net_recv_mb: number;
  uptime_seconds: number;
  timestamp: string;
}

export interface MonitoredEndpoint {
  id: number;
  name: string;
  url: string;
  method: string;
  expected_status: number;
  region: string;
  last_status_code: number;
  last_latency_ms: number;
  is_up: boolean;
  uptime_pct: number;
  last_checked_at: string;
}

export interface AwsInstance {
  instance_id: string;
  name: string;
  instance_type: string;
  state: string;
  availability_zone: string;
  private_ip: string | null;
  public_ip: string | null;
  cpu_utilization: number;
  memory_utilization: number;
  network_in_mbps: number;
  ebs_encrypted: boolean;
  imdsv2_required: boolean;
  tags: Record<string, string>;
  alarms: string[];
}

export interface CloudWatchAlarm {
  alarm_name: string;
  metric: string;
  state: string;
  threshold: string;
  resource: string;
  updated_at: string;
}

export interface SloBudgetStatus {
  target_pct: number;
  window_days: number;
  current_availability_pct: number;
  budget_total_minutes: number;
  budget_consumed_minutes: number;
  budget_remaining_minutes: number;
  budget_remaining_pct: number;
  burn_rate: number;
  status: "HEALTHY" | "WARNING" | "BURNING";
  chaos_active: boolean;
  endpoints_up: number;
  endpoints_total: number;
}

export interface RunbookExecutionResponse {
  incident: Incident;
  execution: {
    action: string;
    label: string;
    status: string;
    duration_ms: number;
    steps: string[];
    executed_by: string;
    trace_id: string;
    executed_at: string;
  };
}

export interface AwsOverview {
  source: string;
  region: string;
  cached?: boolean;
  instances: AwsInstance[];
  alarms: CloudWatchAlarm[];
}

export interface ChaosAlert {
  id: string;
  severity: string;
  title: string;
  metric: string;
  triggered_at: string | null;
}

export interface ChaosState {
  active: boolean;
  mode: "none" | "latency_spike" | "service_outage" | "packet_loss";
  latency_ms: number;
  target_endpoint_id: number | null;
  reason: string;
  triggered_at: string | null;
  active_alerts: ChaosAlert[];
}

export interface IaCBlueprintRequest {
  project_name: string;
  environment: "Dev" | "Staging" | "Prod";
  aws_region: string;
  instance_type: string;
  vpc_layout: "Single-AZ" | "Multi-AZ";
  vpc_cidr: string;
  backup_policy: "None" | "Daily" | "Hourly" | "Weekly";
  backup_retention_days: number;
  strict_ssh_cidr: string;
  enable_https_only: boolean;
  enable_kms_encryption: boolean;
  enable_waf: boolean;
  enable_flow_logs: boolean;
  enable_imdsv2: boolean;
}

export interface IaCBlueprintResponse {
  files: Record<string, string>;
  estimated_monthly_usd: number;
  security_highlights: string[];
  architecture_summary: string;
}

export type IncidentPriority = "P1" | "P2" | "P3" | "P4";
export type IncidentStatus = "Open" | "In Progress" | "Waiting" | "Resolved";

export interface Incident {
  id: number;
  ticket_key: string;
  title: string;
  description: string;
  priority: IncidentPriority;
  status: IncidentStatus;
  service: string;
  assignee: string;
  sla_target_minutes: number;
  sla_deadline: string;
  sla_remaining_minutes: number;
  sla_breached: boolean;
  sla_progress_pct: number;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PostMortem {
  id: number;
  incident_key: string | null;
  title: string;
  doc_type: "Post-mortem" | "Runbook";
  severity: IncidentPriority;
  author: string;
  tags: string;
  markdown_content: string;
  created_at: string;
  updated_at: string;
}

export interface AutomatedSecurityCheck {
  rule_id: string;
  title: string;
  category: string;
  severity: "CRITICAL" | "HIGH" | "MEDIUM";
  status: "PASS" | "FAIL" | "WARN";
  affected_resources: string[];
  summary: string;
  remediation_cli: string;
  remediation_tf: string;
}

export interface ManualSecurityCheck {
  rule_id: string;
  title: string;
  category: string;
  severity: "CRITICAL" | "HIGH" | "MEDIUM";
  description: string;
  remediation_cli: string;
  remediation_tf: string;
  checked: boolean;
  notes: string;
}

export interface SecurityAuditReport {
  source: string;
  score: number;
  summary: {
    passed: number;
    failed: number;
    warnings: number;
    total: number;
  };
  automated_checks: AutomatedSecurityCheck[];
  manual_checks: ManualSecurityCheck[];
}

export interface AuditLogEntry {
  id: number;
  action: string;
  module: string;
  actor: string;
  severity: "INFO" | "WARN" | "CRITICAL";
  target: string;
  details: string;
  ip_address?: string;
  request_id?: string;
  created_at: string;
}

export type RoleType = "viewer" | "sre" | "admin";

export interface AuthUser {
  id: number;
  email: string;
  full_name: string;
  role: RoleType;
  is_active: boolean;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: AuthUser;
}

export interface AlertWebhook {
  id: number;
  name: string;
  provider: "Slack" | "Teams" | "PagerDuty" | "Custom";
  url: string;
  enabled: boolean;
  events: string;
  last_status: string;
  last_triggered_at: string | null;
  created_at: string;
}

export interface FinOpsOverview {
  source: string;
  currency: string;
  month_to_date_usd: number;
  forecast_eom_usd: number;
  monthly_budget_usd: number;
  budget_used_pct: number;
  potential_monthly_savings_usd: number;
  daily_trend: {
    date: string;
    EC2: number;
    RDS: number;
    Network: number;
    Storage: number;
    total: number;
  }[];
  service_breakdown: {
    service: string;
    monthly_usd: number;
    share_pct: number;
    trend_pct: number;
  }[];
  env_breakdown: {
    environment: string;
    monthly_usd: number;
    pct: number;
  }[];
  idle_resources: {
    resource_id: string;
    name: string;
    type: string;
    finding: string;
    recommendation: string;
    potential_savings_usd: number;
    severity: "HIGH" | "MEDIUM" | "LOW";
  }[];
}

export interface NetworkTopologyData {
  vpc: {
    id: string;
    name: string;
    cidr: string;
    region: string;
    igw: string;
  };
  subnets: {
    id: string;
    name: string;
    cidr: string;
    tier: "public" | "private";
    az: string;
    instances: (AwsInstance & { security_group_id?: string; subnet_tier?: string })[];
  }[];
  security_groups: {
    id: string;
    name: string;
    ingress: { port: number; protocol: string; cidr: string }[];
    risk: "CRITICAL" | "OK";
    risk_note: string;
  }[];
  sg_map: Record<string, string>;
}

export interface TerraformDriftData {
  in_sync: boolean;
  total_drifts: number;
  drifts: {
    id: string;
    resource: string;
    attribute: string;
    desired_tf: string;
    actual_aws: string;
    severity: "CRITICAL" | "HIGH" | "MEDIUM";
    detected_by: string;
    remediation_rule_id: string;
  }[];
}

export interface RemediationResponse {
  remediation: {
    rule_id: string;
    dry_run: boolean;
    applied: boolean;
    actions: string[];
    message: string;
  };
  report: SecurityAuditReport;
}
