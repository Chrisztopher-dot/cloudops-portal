import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Wrench,
  XCircle,
} from "lucide-react";
import { api } from "../api/client";
import { useI18n } from "../i18n/I18nContext";
import type { SecurityAuditReport } from "../types";
import { exportComplianceReportJson, exportComplianceReportMarkdown, exportComplianceReportPdf } from "../utils/export";
import { ConfirmModal } from "./ConfirmModal";
import { useToast } from "./ToastContext";

interface Props {
  userRole?: string;
}

export const SecurityAuditorView: React.FC<Props> = ({ userRole }) => {
  const [report, setReport] = useState<SecurityAuditReport | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [scanning, setScanning] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [remediatingId, setRemediatingId] = useState<string | null>(null);
  const [remediationNotice, setRemediationNotice] = useState<{
    message: string;
    actions: string[];
    dryRun: boolean;
  } | null>(null);
  const [pendingRemediate, setPendingRemediate] = useState<{ ruleId: string; title: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { addToast } = useToast();
  const { t } = useI18n();

  const runScan = useCallback(async (logScan = false) => {
    setScanning(true);
    setError(null);
    try {
      const data = await api.getSecurityAudit(logScan);
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Säkerhetsskanning misslyckades");
    } finally {
      setScanning(false);
    }
  }, []);

  useEffect(() => {
    runScan(false);
  }, [runScan]);

  useEffect(() => {
    setError(null);
  }, [userRole]);

  const handleToggleManual = async (ruleId: string, checked: boolean) => {
    try {
      const updated = await api.toggleManualCheck(ruleId, checked);
      setReport(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kunde inte uppdatera checklista");
    }
  };

  const handleRemediate = async (ruleId: string, dryRun: boolean) => {
    setRemediatingId(`${ruleId}-${dryRun ? "dry" : "apply"}`);
    setError(null);
    setRemediationNotice(null);
    try {
      const res = await api.remediateRule(ruleId, dryRun);
      setReport(res.report);
      setRemediationNotice({
        message: res.remediation.message,
        actions: res.remediation.actions,
        dryRun,
      });
      addToast(
        dryRun ? "info" : "success",
        dryRun ? "Dry-Run completed" : "Auto-Remediation applied",
        `New Security Score: ${res.report.score}%`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Auto-Remediation failed";
      setError(msg);
      addToast("error", "Auto-Remediation denied", msg);
    } finally {
      setRemediatingId(null);
    }
  };

  const copySnippet = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const score = report?.score ?? 0;
  const scoreColor =
    score >= 80 ? "text-emerald-400" : score >= 60 ? "text-amber-400" : "text-rose-400";

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="shrink-0 text-rose-200 hover:text-white">
            ✕
          </button>
        </div>
      )}

      {remediationNotice && (
        <div
          className={`rounded-lg border px-4 py-3 text-xs ${
            remediationNotice.dryRun
              ? "border-sky-500/40 bg-sky-500/10 text-sky-200"
              : "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
          }`}
        >
          <div className="font-semibold">{remediationNotice.message}</div>
          {remediationNotice.actions.length > 0 && (
            <ul className="mt-1.5 list-disc pl-4 font-mono text-[11px] opacity-90">
              {remediationNotice.actions.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Score Header with Animated SVG Radial Progress Gauge */}
      <div className="panel-card flex flex-wrap items-center justify-between gap-6 p-6">
        <div className="flex items-center gap-6">
          <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
            <svg className="h-28 w-28 -rotate-90" viewBox="0 0 112 112">
              <circle
                cx="56"
                cy="56"
                r="46"
                fill="none"
                stroke="rgba(30, 41, 59, 0.9)"
                strokeWidth="9"
              />
              <circle
                cx="56"
                cy="56"
                r="46"
                fill="none"
                stroke={score >= 80 ? "#34d399" : score >= 60 ? "#fbbf24" : "#fb7185"}
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 46}
                strokeDashoffset={2 * Math.PI * 46 * (1 - score / 100)}
                className="transition-all duration-700 ease-out"
              />
            </svg>
            <div className="absolute text-center">
              <div className={`font-mono text-2xl font-bold tabular-nums ${scoreColor}`}>{score}%</div>
              <div className="text-[9px] font-semibold uppercase tracking-widest text-slate-400">Readiness</div>
            </div>
          </div>
          <div>
            <h2 className="text-lg font-bold tracking-tight text-white">{t("sec.title")}</h2>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-slate-400">{t("sec.sub")}</p>
            <div className="mt-3 flex flex-wrap gap-2.5 font-mono text-xs">
              <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/12 px-2.5 py-1 text-emerald-300">
                {t("sec.passed")}: {report?.summary.passed ?? 0}
              </span>
              <span className="rounded-lg border border-rose-500/30 bg-rose-500/12 px-2.5 py-1 text-rose-300">
                {t("sec.failed")}: {report?.summary.failed ?? 0}
              </span>
              <span className="rounded-lg border border-amber-500/30 bg-amber-500/12 px-2.5 py-1 text-amber-300">
                {t("sec.warnings")}: {report?.summary.warnings ?? 0}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {report && (
            <>
              <button
                onClick={() => {
                  exportComplianceReportMarkdown(report);
                  addToast("success", "Compliance report exported", "Saved as Markdown (.md)");
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                {t("sec.exportMd")}
              </button>
              <button
                onClick={() => {
                  exportComplianceReportJson(report);
                  addToast("success", "Compliance report exported", "Saved as JSON (.json)");
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                JSON
              </button>
              <button
                onClick={() => {
                  exportComplianceReportPdf(report);
                  addToast("info", "Printable PDF opened", "Save as PDF in your browser dialog");
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/10 px-3 py-2.5 text-xs font-medium text-sky-200 hover:bg-sky-500/20"
              >
                <Download className="h-3.5 w-3.5" />
                PDF
              </button>
            </>
          )}
          <button
            onClick={() => runScan(true)}
            disabled={scanning}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-sky-500/20 transition hover:brightness-110 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${scanning ? "animate-spin" : ""}`} />
            {t("sec.runScan")}
          </button>
        </div>
      </div>

      {/* Automated AWS Checks */}
      <div className="panel-card p-5">
        <div className="mb-4 flex items-center gap-2">
          <ShieldAlert className="h-5 w-5 text-sky-400" />
          <h3 className="text-base font-semibold text-white">{t("sec.autoTitle")}</h3>
        </div>

        <div className="space-y-3">
          {report?.automated_checks.map((chk) => {
            const isOpen = !!expanded[chk.rule_id];
            return (
              <div
                key={chk.rule_id}
                className={`rounded-lg border transition ${
                  chk.status === "FAIL"
                    ? "border-rose-500/40 bg-rose-950/15"
                    : chk.status === "WARN"
                    ? "border-amber-500/40 bg-amber-950/15"
                    : "border-slate-800 bg-slate-900/50"
                }`}
              >
                <button
                  onClick={() => setExpanded((p) => ({ ...p, [chk.rule_id]: !p[chk.rule_id] }))}
                  className="flex w-full items-center justify-between gap-3 p-4 text-left"
                >
                  <div className="flex items-start gap-3">
                    {chk.status === "PASS" ? (
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
                    ) : chk.status === "WARN" ? (
                      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
                    ) : (
                      <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
                    )}
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-white">{chk.title}</span>
                        <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                          {chk.category}
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                            chk.severity === "CRITICAL"
                              ? "bg-rose-500/25 text-rose-200"
                              : chk.severity === "HIGH"
                              ? "bg-amber-500/25 text-amber-200"
                              : "bg-sky-500/20 text-sky-200"
                          }`}
                        >
                          {chk.severity}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-400">{chk.summary}</p>
                    </div>
                  </div>
                  {isOpen ? (
                    <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                  )}
                </button>

                {isOpen && (
                  <div className="space-y-3 border-t border-slate-800/80 p-4">
                    {chk.status !== "PASS" && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-500/30 bg-sky-950/20 px-3 py-2.5 text-xs">
                        <span className="text-sky-200">
                          <strong>One-Click Auto-Remediation:</strong> {t("sec.remediatePrompt")}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleRemediate(chk.rule_id, true)}
                            disabled={remediatingId !== null}
                            className="rounded-md border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 font-semibold text-sky-200 hover:bg-sky-500/25 disabled:opacity-50"
                          >
                            Dry-Run
                          </button>
                          <button
                            onClick={() => setPendingRemediate({ ruleId: chk.rule_id, title: chk.title })}
                            disabled={remediatingId !== null}
                            className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                          >
                            <Wrench className="h-3.5 w-3.5" />
                            Auto-Remediate
                          </button>
                        </div>
                      </div>
                    )}
                    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                      <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                        <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-amber-300">
                          <span className="flex items-center gap-1.5">
                            <Terminal className="h-3.5 w-3.5" />
                            {t("sec.fixCli")}
                          </span>
                          <button
                            onClick={() => copySnippet(`${chk.rule_id}-cli`, chk.remediation_cli)}
                            className="inline-flex items-center gap-1 text-slate-400 hover:text-white"
                          >
                            <Copy className="h-3 w-3" />
                            {copiedId === `${chk.rule_id}-cli` ? t("iac.copied") : t("iac.copy")}
                          </button>
                        </div>
                        <pre className="overflow-x-auto whitespace-pre font-mono text-[11px] text-slate-200">
                          <code>{chk.remediation_cli}</code>
                        </pre>
                      </div>

                      <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                        <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-sky-300">
                          <span>{t("sec.fixTf")}</span>
                          <button
                            onClick={() => copySnippet(`${chk.rule_id}-tf`, chk.remediation_tf)}
                            className="inline-flex items-center gap-1 text-slate-400 hover:text-white"
                          >
                            <Copy className="h-3 w-3" />
                            {copiedId === `${chk.rule_id}-tf` ? t("iac.copied") : t("iac.copy")}
                          </button>
                        </div>
                        <pre className="overflow-x-auto font-mono text-[11px] text-sky-100">
                          <code>{chk.remediation_tf}</code>
                        </pre>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Manual Compliance Checklist */}
      <div className="panel-card p-5">
        <div className="mb-4 flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-emerald-400" />
          <h3 className="text-base font-semibold text-white">{t("sec.manualTitle")}</h3>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {report?.manual_checks.map((item) => (
            <label
              key={item.rule_id}
              className={`flex cursor-pointer items-start gap-3 rounded-lg border p-4 transition ${
                item.checked
                  ? "border-emerald-500/35 bg-emerald-500/10"
                  : "border-slate-800 bg-slate-900/50 hover:border-slate-700"
              }`}
            >
              <input
                type="checkbox"
                checked={item.checked}
                onChange={(e) => handleToggleManual(item.rule_id, e.target.checked)}
                className="mt-1 h-4 w-4 rounded accent-emerald-500"
              />
              <div className="text-xs">
                <div className="font-semibold text-white">{item.title}</div>
                <p className="mt-1 text-slate-400">{item.description}</p>
                <span className="mt-2 inline-block rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                  {item.category} • {item.severity}
                </span>
              </div>
            </label>
          ))}
        </div>
      </div>
      <ConfirmModal
        open={pendingRemediate !== null}
        title="Verkställ Auto-Remediation?"
        message={`Vill du tillämpa automatisk åtgärd för "${pendingRemediate?.title}"? Åtgärden loggas i Audit Trail och uppdaterar säkerhetspoängen samt Terraform Drift.`}
        confirmLabel="Verkställ åtgärd"
        danger={false}
        onCancel={() => setPendingRemediate(null)}
        onConfirm={() => {
          if (pendingRemediate) {
            const id = pendingRemediate.ruleId;
            setPendingRemediate(null);
            handleRemediate(id, false);
          }
        }}
      />
    </div>
  );
};
