import React, { useCallback, useEffect, useState } from "react";
import { Download, RefreshCw, ScrollText, Search } from "lucide-react";
import { api } from "../api/client";
import { useI18n } from "../i18n/I18nContext";
import type { AuditLogEntry } from "../types";
import { exportAuditLogsCsv, exportAuditLogsJson } from "../utils/export";
import { useToast } from "./ToastContext";

const SEVERITY_BADGE: Record<string, string> = {
  INFO: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  WARN: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  CRITICAL: "bg-rose-500/20 text-rose-300 border-rose-500/40",
};

export const AuditLogsView: React.FC = () => {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [moduleFilter, setModuleFilter] = useState("Alla");
  const [severityFilter, setSeverityFilter] = useState("Alla");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { addToast } = useToast();
  const { t } = useI18n();

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getAuditLogs({
        module: moduleFilter,
        severity: severityFilter,
        search,
      });
      setLogs(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kunde inte hämta audit-loggar");
    } finally {
      setLoading(false);
    }
  }, [moduleFilter, severityFilter, search]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  return (
    <div className="space-y-4">
      <div className="panel-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-2">
          <ScrollText className="h-5 w-5 text-sky-400" />
          <div>
            <h2 className="text-base font-semibold text-white">{t("audit.title")}</h2>
            <p className="text-xs text-slate-400">{t("audit.sub")}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              exportAuditLogsCsv(logs);
              addToast("success", "Audit Trail exporterad", `${logs.length} händelser sparade som CSV`);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>
          <button
            onClick={() => {
              exportAuditLogsJson(logs);
              addToast("success", "Audit Trail exporterad", `${logs.length} händelser sparade som JSON`);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            JSON
          </button>
          <button
            onClick={loadLogs}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            {t("audit.refresh")}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
          {error}
        </div>
      )}

      <div className="panel-card flex flex-wrap items-center gap-3 p-3 text-xs">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
          <input
            placeholder={t("audit.searchPlaceholder")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-slate-800 bg-slate-950 py-2 pl-8 pr-3 text-white"
          />
        </div>
        <select
          value={moduleFilter}
          onChange={(e) => setModuleFilter(e.target.value)}
          className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-slate-200"
        >
          <option value="Alla">{t("audit.allModules")}</option>
          <option value="Observability">Observability</option>
          <option value="Chaos Engineering">Chaos Engineering</option>
          <option value="IaC Generator">IaC Generator</option>
          <option value="Incident Management">Incident Management</option>
          <option value="Security Auditor">Security Auditor</option>
          <option value="Auth & RBAC">Auth & RBAC</option>
          <option value="Alerting">Alerting</option>
          <option value="Platform">Platform</option>
        </select>
        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-slate-200"
        >
          <option value="Alla">{t("audit.allLevels")}</option>
          <option value="INFO">INFO</option>
          <option value="WARN">WARN</option>
          <option value="CRITICAL">CRITICAL</option>
        </select>
        {(moduleFilter !== "Alla" || severityFilter !== "Alla" || search) && (
          <button
            onClick={() => {
              setModuleFilter("Alla");
              setSeverityFilter("Alla");
              setSearch("");
            }}
            className="whitespace-nowrap rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-sky-300 hover:border-sky-500/40 hover:bg-slate-800"
          >
            {t("inc.clearFilters")}
          </button>
        )}
      </div>

      {/* Mobile Audit Timeline Cards (<md) */}
      <div className="space-y-2.5 md:hidden">
        {logs.length === 0 ? (
          <div className="panel-card py-10 text-center text-xs text-slate-400">
            <div>{t("audit.noMatch")}</div>
            {(moduleFilter !== "Alla" || severityFilter !== "Alla" || search) && (
              <button
                onClick={() => {
                  setModuleFilter("Alla");
                  setSeverityFilter("Alla");
                  setSearch("");
                }}
                className="mt-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-sky-300"
              >
                {t("inc.clearFilters")}
              </button>
            )}
          </div>
        ) : (
          logs.map((log) => (
            <div key={log.id} className="panel-card space-y-1.5 p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                    SEVERITY_BADGE[log.severity] || SEVERITY_BADGE.INFO
                  }`}
                >
                  {log.severity}
                </span>
                <span className="font-mono text-[10px] text-slate-400">
                  {new Date(log.created_at).toLocaleString("sv-SE")}
                </span>
              </div>
              <div className="font-mono text-[11px] font-semibold text-sky-300">{log.action}</div>
              <div className="text-slate-200">{log.details}</div>
              <div className="flex flex-wrap justify-between gap-1 pt-1 font-mono text-[10px] text-slate-500">
                <span>{log.module} • {log.target || "-"}</span>
                <span>{log.actor}</span>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="panel-card hidden overflow-x-auto p-5 md:block">
        <table className="ops-table w-full text-left text-xs">
          <thead className="border-b border-slate-800/80">
            <tr>
              <th className="pr-3">{t("audit.colTime")}</th>
              <th className="pr-3">{t("audit.colLevel")}</th>
              <th className="pr-3">{t("audit.colModule")}</th>
              <th className="pr-3">{t("audit.colEvent")}</th>
              <th className="pr-3">{t("audit.colTargetActor")}</th>
              <th>{t("audit.colDetails")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {logs.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-xs text-slate-400">
                  <div>{t("audit.noMatch")}</div>
                  {(moduleFilter !== "Alla" || severityFilter !== "Alla" || search) && (
                    <button
                      onClick={() => {
                        setModuleFilter("Alla");
                        setSeverityFilter("Alla");
                        setSearch("");
                      }}
                      className="mt-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-sky-300 hover:bg-slate-800"
                    >
                      {t("inc.clearFilters")}
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              logs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-800/30">
                  <td className="py-2.5 pr-3 whitespace-nowrap font-mono text-[11px] text-slate-400">
                    {new Date(log.created_at).toLocaleString("sv-SE")}
                  </td>
                  <td className="py-2.5 pr-3">
                    <span
                      className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        SEVERITY_BADGE[log.severity] || SEVERITY_BADGE.INFO
                      }`}
                    >
                      {log.severity}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3 text-slate-300">{log.module}</td>
                  <td className="py-2.5 pr-3 font-mono text-[11px] font-semibold text-sky-300">
                    {log.action}
                  </td>
                  <td className="py-2.5 pr-3">
                    <div className="text-white">{log.target || "-"}</div>
                    <div className="font-mono text-[10px] text-slate-500">
                      {log.actor} {log.request_id && log.request_id !== "-" ? `• ${log.request_id}` : ""}
                    </div>
                  </td>
                  <td className="py-2.5 text-slate-300">{log.details}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
