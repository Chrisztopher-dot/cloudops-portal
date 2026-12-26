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

export function exportFinOpsJson(data: FinOpsOverview) {
  triggerDownload(
    `cloudops-finops-report-${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify(data, null, 2),
    "application/json;charset=utf-8"
  );
}

export function exportComplianceReportJson(report: SecurityAuditReport) {
  triggerDownload(
    `cloudops-compliance-report-${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify(report, null, 2),
    "application/json;charset=utf-8"
  );
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function openPrintablePdf(title: string, htmlBody: string) {
  const w = window.open("", "_blank", "width=900,height=700");
  if (!w) return;
  w.document.write(`<!doctype html><html><head><title>${escapeHtml(title)}</title><style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; padding: 32px; line-height: 1.5; }
    h1 { font-size: 22px; margin: 0 0 6px; color: #020617; }
    h2 { font-size: 15px; margin: 22px 0 8px; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; }
    .meta { font-size: 12px; color: #475569; margin-bottom: 18px; }
    .kpi-row { display: flex; gap: 16px; margin: 14px 0 20px; }
    .kpi { flex: 1; border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; }
    .kpi-label { font-size: 10px; text-transform: uppercase; color: #64748b; }
    .kpi-val { font-size: 20px; font-weight: 700; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 8px; }
    th, td { border-bottom: 1px solid #e2e8f0; text-align: left; padding: 8px 6px; }
    th { background: #f8fafc; font-weight: 600; }
    .badge { display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 700; }
    .pass { background: #dcfce7; color: #166534; }
    .fail { background: #fee2e2; color: #991b1b; }
    .warn { background: #fef3c7; color: #92400e; }
  </style></head><body>${htmlBody}</body></html>`);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 250);
}

export function exportFinOpsPdf(data: FinOpsOverview) {
  const rows = data.idle_resources
    .map(
      (r) =>
        `<tr><td><strong>${escapeHtml(r.name)}</strong><br/><small>${escapeHtml(r.resource_id)}</small></td><td>${escapeHtml(r.type)}</td><td>${escapeHtml(r.finding)}</td><td>${escapeHtml(r.recommendation)}</td><td><strong>$${r.potential_savings_usd.toFixed(2)}</strong></td></tr>`
    )
    .join("");
  openPrintablePdf(
    "CloudOps Portal — FinOps Executive Report",
    `<h1>CloudOps Portal — FinOps Executive Report</h1>
     <div class="meta">Generated: ${new Date().toLocaleString()}</div>
     <div class="kpi-row">
       <div class="kpi"><div class="kpi-label">Month-to-Date Spend</div><div class="kpi-val">$${data.month_to_date_usd.toFixed(2)}</div></div>
       <div class="kpi"><div class="kpi-label">EOM Forecast</div><div class="kpi-val">$${data.forecast_eom_usd.toFixed(2)}</div></div>
       <div class="kpi"><div class="kpi-label">Monthly Budget</div><div class="kpi-val">$${data.monthly_budget_usd.toFixed(2)}</div></div>
       <div class="kpi"><div class="kpi-label">Potential Savings</div><div class="kpi-val">$${data.potential_monthly_savings_usd.toFixed(2)}/mo</div></div>
     </div>
     <h2>Idle Resources & Right-Sizing Recommendations</h2>
     <table><thead><tr><th>Resource</th><th>Type</th><th>Finding</th><th>Recommendation</th><th>Savings/mo</th></tr></thead><tbody>${rows}</tbody></table>`
  );
}

export function exportComplianceReportPdf(report: SecurityAuditReport) {
  const rows = report.automated_checks
    .map((c) => {
      const cls = c.status === "PASS" ? "pass" : c.status === "FAIL" ? "fail" : "warn";
      return `<tr><td><span class="badge ${cls}">${escapeHtml(c.status)}</span></td><td><strong>${escapeHtml(c.title)}</strong></td><td>${escapeHtml(c.category)}</td><td>${escapeHtml(c.severity)}</td><td>${escapeHtml(c.summary)}</td></tr>`;
    })
    .join("");
  openPrintablePdf(
    "CloudOps Portal — Cloud Security & Compliance Report",
    `<h1>CloudOps Portal — Cloud Security & Compliance Report</h1>
     <div class="meta">Generated: ${escapeHtml(new Date().toLocaleString())} · Source: ${escapeHtml(report.source)}</div>
     <div class="kpi-row">
       <div class="kpi"><div class="kpi-label">Readiness Score</div><div class="kpi-val">${report.score}%</div></div>
       <div class="kpi"><div class="kpi-label">Passed</div><div class="kpi-val">${report.summary.passed}</div></div>
       <div class="kpi"><div class="kpi-label">Failed</div><div class="kpi-val">${report.summary.failed}</div></div>
       <div class="kpi"><div class="kpi-label">Warnings</div><div class="kpi-val">${report.summary.warnings}</div></div>
     </div>
     <h2>Automated AWS Security Checks</h2>
     <table><thead><tr><th>Status</th><th>Control</th><th>Category</th><th>Severity</th><th>Summary</th></tr></thead><tbody>${rows}</tbody></table>`
  );
}
