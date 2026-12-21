import type { AuditLogEntry, FinOpsOverview, SecurityAuditReport } from "../types";

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function escapeCsv(val: unknown): string {
  const s = String(val ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportAuditLogsCsv(logs: AuditLogEntry[]) {
  const header = ["Timestamp", "Severity", "Module", "Action", "Target", "Actor", "RequestID", "Details"];
  const rows = logs.map((l) => [
    l.created_at,
    l.severity,
    l.module,
    l.action,
    l.target,
    l.actor,
    l.request_id || "-",
    l.details,
  ]);
  const csv = [header, ...rows].map((r) => r.map(escapeCsv).join(",")).join("\n");
  triggerDownload(`cloudops-audit-trail-${new Date().toISOString().slice(0, 10)}.csv`, csv, "text/csv;charset=utf-8");
}

export function exportAuditLogsJson(logs: AuditLogEntry[]) {
  triggerDownload(
    `cloudops-audit-trail-${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify(logs, null, 2),
    "application/json;charset=utf-8"
  );
}

export function exportComplianceReportMarkdown(report: SecurityAuditReport) {
  const date = new Date().toISOString();
  const lines: string[] = [
    "# CloudOps Portal — Cloud Security & Compliance Report",
    "",
    `- **Genererad:** ${date}`,
    `- **Källa:** ${report.source}`,
    `- **Security & Readiness Score:** **${report.score}%**`,
    `- **Sammanfattning:** ${report.summary.passed} godkända | ${report.summary.failed} underkända | ${report.summary.warnings} varningar`,
    "",
    "## Automatiserade AWS-kontroller",
    "",
  ];

  for (const chk of report.automated_checks) {
    lines.push(`### [${chk.status}] ${chk.title} (${chk.severity})`);
    lines.push(`- **Kategori:** ${chk.category}`);
    lines.push(`- **Bedömning:** ${chk.summary}`);
    if (chk.status !== "PASS") {
      lines.push(`- **AWS CLI-åtgärd:** \`${chk.remediation_cli}\``);
    }
    lines.push("");
  }

  lines.push("## Manuell Compliance-checklista", "");
  for (const m of report.manual_checks) {
    lines.push(`- [${m.checked ? "x" : " "}] **${m.title}** (${m.category}, ${m.severity})`);
  }

  triggerDownload(
    `cloudops-compliance-report-${new Date().toISOString().slice(0, 10)}.md`,
    lines.join("\n"),
    "text/markdown;charset=utf-8"
  );
}

export function exportFinOpsCsv(data: FinOpsOverview) {
  const header = ["ResourceID", "Name", "Type", "Severity", "Finding", "Recommendation", "MonthlySavingsUSD"];
  const rows = data.idle_resources.map((r) => [
    r.resource_id,
    r.name,
    r.type,
    r.severity,
    r.finding,
    r.recommendation,
    r.potential_savings_usd.toFixed(2),
  ]);
  const csv = [header, ...rows].map((r) => r.map(escapeCsv).join(",")).join("\n");
  triggerDownload(`cloudops-finops-savings-${new Date().toISOString().slice(0, 10)}.csv`, csv, "text/csv;charset=utf-8");
}
