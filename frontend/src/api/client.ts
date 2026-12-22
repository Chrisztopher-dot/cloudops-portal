import type {
  AlertWebhook,
  AuditLogEntry,
  AuthUser,
  AwsOverview,
  ChaosState,
  FinOpsOverview,
  HealthStatus,
  HostMetrics,
  IaCBlueprintRequest,
  IaCBlueprintResponse,
  Incident,
  MonitoredEndpoint,
  NetworkTopologyData,
  PostMortem,
  RemediationResponse,
  RoleType,
  RunbookExecutionResponse,
  SecurityAuditReport,
  SloBudgetStatus,
  TerraformDriftData,
  TokenResponse,
} from "../types";

const TOKEN_STORAGE_KEY = "cloudops_jwt_token";

export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setAuthToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getAuthToken();
  const res = await fetch(path, {
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers || {}),
    },
    ...init,
  });

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const errBody = await res.json();
      if (errBody?.detail) {
        detail = typeof errBody.detail === "string" ? errBody.detail : JSON.stringify(errBody.detail);
      }
    } catch {
      // ignore non-json error body
    }
    throw new Error(detail);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export const api = {
  health: () => apiRequest<HealthStatus>("/api/health"),

  // Auth & RBAC
  login: (email: string, password: string) =>
    apiRequest<TokenResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  demoSwitchRole: (role: RoleType) =>
    apiRequest<TokenResponse>("/api/auth/demo-switch", {
      method: "POST",
      body: JSON.stringify({ role }),
    }),
  getMe: () => apiRequest<AuthUser | null>("/api/auth/me"),

  // Observability & AWS
  getHostMetrics: () => apiRequest<HostMetrics>("/api/observability/host-metrics"),
  getSloBudget: () => apiRequest<SloBudgetStatus>("/api/observability/slo"),
  getEndpoints: () => apiRequest<MonitoredEndpoint[]>("/api/observability/endpoints"),
  createEndpoint: (payload: {
    name: string;
    url: string;
    method: string;
    expected_status: number;
    region: string;
  }) =>
    apiRequest<MonitoredEndpoint>("/api/observability/endpoints", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteEndpoint: (id: number) =>
    apiRequest<void>(`/api/observability/endpoints/${id}`, { method: "DELETE" }),
  probeEndpoints: () =>
    apiRequest<{ probed: number; chaos_active: boolean }>("/api/observability/endpoints/probe", {
      method: "POST",
    }),
  getTimeseries: () =>
    apiRequest<{ series: Record<string, string | number>[]; endpoints: string[] }>(
      "/api/observability/timeseries?limit=20"
    ),
  getAwsInstances: (region?: string) =>
    apiRequest<AwsOverview>(`/api/aws/instances${region ? `?region=${encodeURIComponent(region)}` : ""}`),
  getServicesHealth: () =>
    apiRequest<{ services: { name: string; status: string; detail: string }[] }>(
      "/api/observability/services-health"
    ),
  getChaos: () => apiRequest<ChaosState>("/api/observability/chaos"),
  setChaos: (payload: {
    active: boolean;
    mode: string;
    latency_ms: number;
    target_endpoint_id?: number | null;
    reason?: string;
  }) =>
    apiRequest<ChaosState>("/api/observability/chaos", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Alert Webhooks
  getWebhooks: () => apiRequest<AlertWebhook[]>("/api/alerts/webhooks"),
  createWebhook: (payload: {
    name: string;
    provider: string;
    url: string;
    events: string;
  }) =>
    apiRequest<AlertWebhook>("/api/alerts/webhooks", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteWebhook: (id: number) => apiRequest<void>(`/api/alerts/webhooks/${id}`, { method: "DELETE" }),
  sendTestAlert: () =>
    apiRequest<{ sent: number; deliveries: { webhook: string; status: string }[] }>("/api/alerts/test", {
      method: "POST",
    }),

  // FinOps & Cost Optimization
  getFinOps: () => apiRequest<FinOpsOverview>("/api/finops/overview"),

  // Network Topology & Terraform Drift
  getTopology: () => apiRequest<NetworkTopologyData>("/api/topology/network"),
  getDrift: () => apiRequest<TerraformDriftData>("/api/topology/drift"),

  // IaC Blueprint Generator
  generateIaC: (payload: IaCBlueprintRequest) =>
    apiRequest<IaCBlueprintResponse>("/api/iac/generate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  downloadIaCZip: async (payload: IaCBlueprintRequest) => {
    const token = getAuthToken();
    const res = await fetch("/api/iac/download-zip", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`Kunde inte ladda ner ZIP (HTTP ${res.status})`);
    return res.blob();
  },

  // Incidents & Post-Mortems
  getIncidents: (params?: { status?: string; priority?: string; search?: string }) => {
    const q = new URLSearchParams();
    if (params?.status) q.set("status", params.status);
    if (params?.priority) q.set("priority", params.priority);
    if (params?.search) q.set("search", params.search);
    const qs = q.toString();
    return apiRequest<Incident[]>(`/api/incidents${qs ? `?${qs}` : ""}`);
  },
  createIncident: (payload: {
    title: string;
    description: string;
    priority: string;
    status: string;
    service: string;
    assignee: string;
  }) =>
    apiRequest<Incident>("/api/incidents", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateIncident: (id: number, payload: Partial<Incident>) =>
    apiRequest<Incident>(`/api/incidents/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteIncident: (id: number) => apiRequest<void>(`/api/incidents/${id}`, { method: "DELETE" }),
  executeRunbookAction: (
    incidentId: number,
    payload: { action: string; resolve_incident?: boolean }
  ) =>
    apiRequest<RunbookExecutionResponse>(`/api/incidents/${incidentId}/runbook-action`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getPostMortems: () => apiRequest<PostMortem[]>("/api/postmortems"),
  createPostMortem: (payload: {
    incident_key?: string | null;
    title: string;
    doc_type: string;
    severity: string;
    author: string;
    tags: string;
    markdown_content: string;
  }) =>
    apiRequest<PostMortem>("/api/postmortems", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deletePostMortem: (id: number) => apiRequest<void>(`/api/postmortems/${id}`, { method: "DELETE" }),

  // Security & Compliance + Auto-Remediation
  getSecurityAudit: (logScan = false) =>
    apiRequest<SecurityAuditReport>(`/api/security/audit?log_scan=${logScan}`),
  toggleManualCheck: (ruleId: string, checked: boolean, notes = "") =>
    apiRequest<SecurityAuditReport>(`/api/security/checklist/${ruleId}`, {
      method: "PUT",
      body: JSON.stringify({ checked, notes }),
    }),
  remediateRule: (ruleId: string, dryRun = false) =>
    apiRequest<RemediationResponse>(`/api/security/remediate/${ruleId}`, {
      method: "POST",
      body: JSON.stringify({ dry_run: dryRun }),
    }),

  // Audit Trail
  getAuditLogs: (params?: { module?: string; severity?: string; search?: string }) => {
    const q = new URLSearchParams();
    if (params?.module) q.set("module", params.module);
    if (params?.severity) q.set("severity", params.severity);
    if (params?.search) q.set("search", params.search);
    const qs = q.toString();
    return apiRequest<AuditLogEntry[]>(`/api/audit/logs${qs ? `?${qs}` : ""}`);
  },
};
