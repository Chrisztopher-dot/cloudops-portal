import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Clock,
  FileText,
  Play,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { api } from "../api/client";
import { useI18n } from "../i18n/I18nContext";
import type { Incident, IncidentPriority, IncidentStatus, PostMortem, RunbookExecutionResponse } from "../types";

const PRIORITY_STYLES: Record<IncidentPriority, string> = {
  P1: "bg-rose-500/20 text-rose-300 border-rose-500/40",
  P2: "bg-amber-500/20 text-amber-300 border-amber-500/40",
  P3: "bg-sky-500/20 text-sky-300 border-sky-500/40",
  P4: "bg-slate-700/60 text-slate-300 border-slate-600",
};

const STATUS_STYLES: Record<IncidentStatus, string> = {
  Open: "bg-rose-500/15 text-rose-300",
  "In Progress": "bg-amber-500/15 text-amber-300",
  Waiting: "bg-violet-500/15 text-violet-300",
  Resolved: "bg-emerald-500/15 text-emerald-300",
};

function formatMinutes(mins: number, breachedLabel: string, leftLabel: string): string {
  const abs = Math.abs(mins);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  const label = h > 0 ? `${h}h ${m}m` : `${m}m`;
  return mins < 0 ? `-${label} (${breachedLabel})` : `${label} ${leftLabel}`;
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith("`") && tok.endsWith("`") && tok.length > 2) {
      return (
        <code
          key={i}
          className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-[11px] text-sky-300"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    if (tok.startsWith("**") && tok.endsWith("**") && tok.length > 4) {
      return (
        <strong key={i} className="font-semibold text-white">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={i}>{tok}</React.Fragment>;
  });
}

function renderSimpleMarkdown(md: string): React.ReactNode {
  const lines = md.split("\n");
  let inCode = false;
  const elements: React.ReactNode[] = [];
  let codeBuffer: string[] = [];

  lines.forEach((line, idx) => {
    if (line.trim().startsWith("```")) {
      if (inCode) {
        elements.push(
          <pre key={`code-${idx}`} className="my-2 overflow-x-auto rounded-lg bg-slate-950 p-3 font-mono text-xs text-sky-200">
            <code>{codeBuffer.join("\n")}</code>
          </pre>
        );
        codeBuffer = [];
        inCode = false;
      } else {
        inCode = true;
      }
      return;
    }
    if (inCode) {
      codeBuffer.push(line);
      return;
    }
    if (line.startsWith("## ")) {
      elements.push(
        <h3 key={idx} className="mt-4 mb-1.5 text-sm font-bold text-sky-300">
          {renderInlineMarkdown(line.slice(3))}
        </h3>
      );
    } else if (line.startsWith("# ")) {
      elements.push(
        <h2 key={idx} className="mt-3 mb-2 text-base font-bold text-white">
          {renderInlineMarkdown(line.slice(2))}
        </h2>
      );
    } else if (line.startsWith("- ")) {
      elements.push(
        <li key={idx} className="ml-4 list-disc text-xs leading-relaxed text-slate-300">
          {renderInlineMarkdown(line.slice(2))}
        </li>
      );
    } else if (/^\d+\.\s/.test(line)) {
      elements.push(
        <li key={idx} className="ml-4 list-decimal text-xs leading-relaxed text-slate-300">
          {renderInlineMarkdown(line.replace(/^\d+\.\s/, ""))}
        </li>
      );
    } else if (line.trim() === "") {
      elements.push(<div key={idx} className="h-2" />);
    } else {
      elements.push(
        <p key={idx} className="text-xs leading-relaxed text-slate-300">
          {renderInlineMarkdown(line)}
        </p>
      );
    }
  });
  return elements;
}

export const IncidentsView: React.FC = () => {
  const { t } = useI18n();
  const [subTab, setSubTab] = useState<"incidents" | "postmortems">("incidents");
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [postmortems, setPostmortems] = useState<PostMortem[]>([]);
  const [selectedPm, setSelectedPm] = useState<PostMortem | null>(null);

  const [statusFilter, setStatusFilter] = useState("Alla");
  const [priorityFilter, setPriorityFilter] = useState("Alla");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);

  const [showNewInc, setShowNewInc] = useState(false);
  const [runningAction, setRunningAction] = useState<string | null>(null);
  const [lastExecution, setLastExecution] = useState<RunbookExecutionResponse["execution"] | null>(null);
  const [newInc, setNewInc] = useState({
    title: "",
    description: "",
    priority: "P2" as IncidentPriority,
    status: "Open" as IncidentStatus,
    service: "Core Platform",
    assignee: "SRE On-Call",
  });

  const [showNewPm, setShowNewPm] = useState(false);
  const [newPm, setNewPm] = useState({
    incident_key: "",
    title: "",
    doc_type: "Post-mortem" as "Post-mortem" | "Runbook",
    severity: "P2" as IncidentPriority,
    author: "Platform SRE",
    tags: "rca,network",
    markdown_content:
      "## Sammanfattning\nBeskriv händelsen...\n\n## Rotorsak (RCA)\n- Orsak 1\n\n## Åtgärder\n1. Åtgärd 1",
  });

  const loadData = useCallback(async () => {
    try {
      setError(null);
      const [incList, pmList] = await Promise.all([
        api.getIncidents({ status: statusFilter, priority: priorityFilter, search }),
        api.getPostMortems(),
      ]);
      setIncidents(incList);
      setPostmortems(pmList);
      setSelectedPm((prev) => prev ?? pmList[0] ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kunde inte hämta ITSM-data");
    }
  }, [statusFilter, priorityFilter, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createIncident(newInc);
      setShowNewInc(false);
      setNewInc({
        title: "",
        description: "",
        priority: "P2",
        status: "Open",
        service: "Core Platform",
        assignee: "SRE On-Call",
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kunde inte skapa incident");
    }
  };

  const handleStatusChange = async (id: number, status: IncidentStatus) => {
    try {
      await api.updateIncident(id, { status });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Statusuppdatering misslyckades");
    }
  };

  const handleDeleteIncident = async (id: number) => {
    try {
      await api.deleteIncident(id);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kunde inte radera incident");
    }
  };

  const handleCreatePm = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await api.createPostMortem({
        ...newPm,
        incident_key: newPm.incident_key || null,
      });
      setShowNewPm(false);
      setSelectedPm(created);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kunde inte spara dokument");
    }
  };

  const handleRunbook = async (incidentId: number, action: string, resolveIncident = false) => {
    setRunningAction(`${incidentId}:${action}`);
    setError(null);
    try {
      const res = await api.executeRunbookAction(incidentId, {
        action,
        resolve_incident: resolveIncident,
      });
      setLastExecution(res.execution);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Runbook execution failed (requires SRE/Admin role)");
    } finally {
      setRunningAction(null);
    }
  };

  const handleDeletePm = async (id: number) => {
    try {
      await api.deletePostMortem(id);
      setSelectedPm(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kunde inte radera dokument");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-slate-800 bg-slate-900/90 p-1">
          <button
            onClick={() => setSubTab("incidents")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold ${
              subTab === "incidents" ? "bg-sky-600 text-white" : "text-slate-400 hover:text-white"
            }`}
          >
            <AlertCircle className="h-3.5 w-3.5" />
            {t("inc.tabIncidents")} ({incidents.length})
          </button>
          <button
            onClick={() => setSubTab("postmortems")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold ${
              subTab === "postmortems" ? "bg-sky-600 text-white" : "text-slate-400 hover:text-white"
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            {t("inc.tabRunbooks")} ({postmortems.length})
          </button>
        </div>

        {subTab === "incidents" ? (
          <button
            onClick={() => setShowNewInc((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-500"
          >
            <Plus className="h-4 w-4" />
            {t("inc.newIncident")}
          </button>
        ) : (
          <button
            onClick={() => setShowNewPm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-500"
          >
            <Plus className="h-4 w-4" />
            {t("inc.newDoc")}
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
          {error}
        </div>
      )}

      {lastExecution && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/25 p-4 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="font-semibold text-emerald-300">
              Runbook Executed: {lastExecution.label} ({lastExecution.duration_ms}ms)
            </div>
            <button onClick={() => setLastExecution(null)} className="text-slate-400 hover:text-white">
              ✕
            </button>
          </div>
          <div className="mt-1 font-mono text-[10px] text-slate-400">
            Actor: {lastExecution.executed_by} · Trace ID: {lastExecution.trace_id}
          </div>
          <ul className="mt-2 list-disc space-y-0.5 pl-4 font-mono text-[11px] text-emerald-100/90">
            {lastExecution.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
      )}

      {subTab === "incidents" ? (
        <>
          {showNewInc && (
            <form onSubmit={handleCreateIncident} className="panel-card grid grid-cols-1 gap-3 p-4 text-xs md:grid-cols-3">
              <input
                required
                placeholder="Incident title..."
                value={newInc.title}
                onChange={(e) => setNewInc({ ...newInc, title: e.target.value })}
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white md:col-span-2"
              />
              <select
                value={newInc.priority}
                onChange={(e) => setNewInc({ ...newInc, priority: e.target.value as IncidentPriority })}
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              >
                <option value="P1">P1 — Critical (SLA 1h)</option>
                <option value="P2">P2 — High (SLA 4h)</option>
                <option value="P3">P3 — Medium (SLA 24h)</option>
                <option value="P4">P4 — Low (SLA 72h)</option>
              </select>
              <input
                placeholder="Affected service (e.g. Core API)"
                value={newInc.service}
                onChange={(e) => setNewInc({ ...newInc, service: e.target.value })}
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              />
              <input
                placeholder="Assignee"
                value={newInc.assignee}
                onChange={(e) => setNewInc({ ...newInc, assignee: e.target.value })}
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              />
              <select
                value={newInc.status}
                onChange={(e) => setNewInc({ ...newInc, status: e.target.value as IncidentStatus })}
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              >
                <option value="Open">{t("inc.status.open")}</option>
                <option value="In Progress">{t("inc.status.inProgress")}</option>
                <option value="Waiting">{t("inc.status.waiting")}</option>
                <option value="Resolved">{t("inc.status.resolved")}</option>
              </select>
              <textarea
                rows={2}
                placeholder="Detailed description & impact..."
                value={newInc.description}
                onChange={(e) => setNewInc({ ...newInc, description: e.target.value })}
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white md:col-span-3"
              />
              <div className="flex justify-end gap-2 md:col-span-3">
                <button
                  type="button"
                  onClick={() => setShowNewInc(false)}
                  className="rounded-lg border border-slate-700 px-3 py-1.5 text-slate-300"
                >
                  {t("common.cancel")}
                </button>
                <button type="submit" className="rounded-lg bg-emerald-600 px-4 py-1.5 font-semibold text-white hover:bg-emerald-500">
                  {t("inc.newIncident")}
                </button>
              </div>
            </form>
          )}

          {/* Filters */}
          <div className="panel-card flex flex-wrap items-center gap-3 p-3 text-xs">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
              <input
                placeholder={t("inc.searchPlaceholder")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-lg border border-slate-800 bg-slate-950 py-2 pl-8 pr-3 text-white"
              />
            </div>
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-slate-200"
            >
              <option value="Alla">{t("inc.allPriorities")}</option>
              <option value="P1">P1</option>
              <option value="P2">P2</option>
              <option value="P3">P3</option>
              <option value="P4">P4</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-slate-200"
            >
              <option value="Alla">{t("inc.allStatuses")}</option>
              <option value="Open">{t("inc.status.open")}</option>
              <option value="In Progress">{t("inc.status.inProgress")}</option>
              <option value="Waiting">{t("inc.status.waiting")}</option>
              <option value="Resolved">{t("inc.status.resolved")}</option>
            </select>
          </div>

          {/* Mobile Incident Cards (<md) */}
          <div className="space-y-3 md:hidden">
            {incidents.length === 0 ? (
              <div className="panel-card py-10 text-center text-xs text-slate-400">
                <div>{t("inc.noMatch")}</div>
                {(statusFilter !== "Alla" || priorityFilter !== "Alla" || search) && (
                  <button
                    onClick={() => {
                      setStatusFilter("Alla");
                      setPriorityFilter("Alla");
                      setSearch("");
                    }}
                    className="mt-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-sky-300"
                  >
                    {t("inc.clearFilters")}
                  </button>
                )}
              </div>
            ) : (
              incidents.map((inc) => (
                <div key={inc.id} className="panel-card space-y-2.5 p-4 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold text-sky-400">{inc.ticket_key}</span>
                        <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${PRIORITY_STYLES[inc.priority]}`}>
                          {inc.priority}
                        </span>
                      </div>
                      <div className="mt-1 font-semibold text-white">{inc.title}</div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        {inc.service} • {inc.assignee}
                      </div>
                    </div>
                    <button
                      onClick={() => handleDeleteIncident(inc.id)}
                      className="rounded p-1.5 text-slate-500 hover:bg-rose-500/15 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <select
                      value={inc.status}
                      onChange={(e) => handleStatusChange(inc.id, e.target.value as IncidentStatus)}
                      className={`rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs font-medium ${STATUS_STYLES[inc.status]} bg-slate-950`}
                    >
                      <option value="Open">{t("inc.status.open")}</option>
                      <option value="In Progress">{t("inc.status.inProgress")}</option>
                      <option value="Waiting">{t("inc.status.waiting")}</option>
                      <option value="Resolved">{t("inc.status.resolved")}</option>
                    </select>
                    <div className="flex-1">
                      <div className="flex justify-between font-mono text-[10px]">
                        <span className={inc.sla_breached ? "text-rose-400 font-semibold" : "text-slate-300"}>
                          {inc.status === "Resolved" ? t("inc.slaMet") : formatMinutes(inc.sla_remaining_minutes, t("inc.breached"), t("inc.left"))}
                        </span>
                        <span className="text-slate-500">{inc.sla_progress_pct}%</span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className={`h-full rounded-full ${
                            inc.status === "Resolved"
                              ? "bg-emerald-500"
                              : inc.sla_breached
                              ? "bg-rose-500"
                              : "bg-sky-400"
                          }`}
                          style={{ width: `${Math.min(100, inc.sla_progress_pct)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                  {inc.status !== "Resolved" && (
                    <div className="flex flex-wrap items-center gap-2 border-t border-slate-800/70 pt-2.5">
                      <button
                        onClick={() => handleRunbook(inc.id, "restart_service", false)}
                        disabled={runningAction !== null}
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-sky-500/35 bg-sky-500/10 px-2.5 py-1 font-mono text-[10px] text-sky-300 hover:bg-sky-500/20 disabled:opacity-50"
                      >
                        <Play className="h-2.5 w-2.5" />
                        Restart
                      </button>
                      <button
                        onClick={() => handleRunbook(inc.id, "scale_replicas", true)}
                        disabled={runningAction !== null}
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 font-mono text-[10px] text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50"
                      >
                        Scale & Fix
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Incidents Table (md+) */}
          <div className="panel-card hidden overflow-x-auto p-5 md:block">
            <table className="ops-table w-full text-left text-xs">
              <thead className="border-b border-slate-800/80">
                <tr>
                  <th className="pr-3">{t("inc.colTicket")}</th>
                  <th className="pr-3">{t("inc.colPrio")}</th>
                  <th className="pr-3">Status</th>
                  <th className="pr-3">{t("inc.colServiceAssignee")}</th>
                  <th className="pr-3">{t("inc.colSla")}</th>
                  <th className="text-right">{t("obs.colAction")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {incidents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-xs text-slate-400">
                      <div>{t("inc.noMatch")}</div>
                      {(statusFilter !== "Alla" || priorityFilter !== "Alla" || search) && (
                        <button
                          onClick={() => {
                            setStatusFilter("Alla");
                            setPriorityFilter("Alla");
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
                  incidents.map((inc) => (
                  <tr key={inc.id} className="hover:bg-slate-800/30">
                    <td className="py-3 pr-3 max-w-md">
                      <div className="flex items-center gap-2">
                        <span className="shrink-0 whitespace-nowrap font-mono text-[11px] font-semibold text-sky-400">
                          {inc.ticket_key}
                        </span>
                        <span className="font-medium text-white">{inc.title}</span>
                      </div>
                      {inc.description && (
                        <p className="mt-1 line-clamp-1 text-[11px] text-slate-400">{inc.description}</p>
                      )}
                    </td>
                    <td className="py-3 pr-3">
                      <span className={`rounded border px-2 py-0.5 font-mono font-bold ${PRIORITY_STYLES[inc.priority]}`}>
                        {inc.priority}
                      </span>
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <select
                        value={inc.status}
                        onChange={(e) => handleStatusChange(inc.id, e.target.value as IncidentStatus)}
                        className={`whitespace-nowrap rounded-md border border-slate-700 px-2 py-1 text-xs font-medium ${STATUS_STYLES[inc.status]} bg-slate-950`}
                      >
                        <option value="Open">{t("inc.status.open")}</option>
                        <option value="In Progress">{t("inc.status.inProgress")}</option>
                        <option value="Waiting">{t("inc.status.waiting")}</option>
                        <option value="Resolved">{t("inc.status.resolved")}</option>
                      </select>
                    </td>
                    <td className="py-3 pr-3">
                      <div className="text-slate-200">{inc.service}</div>
                      <div className="text-[11px] text-slate-500">{inc.assignee}</div>
                    </td>
                    <td className="py-3 pr-3 min-w-[170px]">
                      <div className="flex items-center justify-between font-mono text-[11px]">
                        <span className={inc.sla_breached ? "text-rose-400 font-semibold" : "text-slate-300"}>
                          <Clock className="mr-1 inline h-3 w-3" />
                          {inc.status === "Resolved" ? t("inc.slaMet") : formatMinutes(inc.sla_remaining_minutes, t("inc.breached"), t("inc.left"))}
                        </span>
                        <span className="text-slate-500">{inc.sla_progress_pct}%</span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className={`h-full rounded-full ${
                            inc.status === "Resolved"
                              ? "bg-emerald-500"
                              : inc.sla_breached
                              ? "bg-rose-500"
                              : inc.sla_progress_pct > 75
                              ? "bg-amber-400"
                              : "bg-sky-400"
                          }`}
                          style={{ width: `${Math.min(100, inc.sla_progress_pct)}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        {inc.status !== "Resolved" && (
                          <>
                            <button
                              onClick={() => handleRunbook(inc.id, "restart_service", false)}
                              disabled={runningAction !== null}
                              title="Runbook: Rolling Restart Service"
                              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-sky-500/35 bg-sky-500/10 px-2 py-1 font-mono text-[10px] text-sky-300 hover:bg-sky-500/20 disabled:opacity-50"
                            >
                              <Play className="h-2.5 w-2.5" />
                              Restart
                            </button>
                            <button
                              onClick={() => handleRunbook(inc.id, "scale_replicas", true)}
                              disabled={runningAction !== null}
                              title="Runbook: Scale Replicas (+2 Pods) & Resolve"
                              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 font-mono text-[10px] text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50"
                            >
                              Scale & Fix
                            </button>
                          </>
                        )}
                        <button
                          onClick={() => handleDeleteIncident(inc.id)}
                          className="rounded p-1 text-slate-500 hover:bg-rose-500/15 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="space-y-4">
          {showNewPm && (
            <form onSubmit={handleCreatePm} className="panel-card grid grid-cols-1 gap-3 p-4 text-xs md:grid-cols-4">
              <input
                required
                placeholder="Dokumenttitel..."
                value={newPm.title}
                onChange={(e) => setNewPm({ ...newPm, title: e.target.value })}
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white md:col-span-2"
              />
              <select
                value={newPm.doc_type}
                onChange={(e) => setNewPm({ ...newPm, doc_type: e.target.value as "Post-mortem" | "Runbook" })}
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              >
                <option value="Post-mortem">Post-mortem (RCA)</option>
                <option value="Runbook">Runbook</option>
              </select>
              <input
                placeholder="Kopplad incident (t.ex. INC-102)"
                value={newPm.incident_key}
                onChange={(e) => setNewPm({ ...newPm, incident_key: e.target.value })}
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-white"
              />
              <textarea
                required
                rows={7}
                value={newPm.markdown_content}
                onChange={(e) => setNewPm({ ...newPm, markdown_content: e.target.value })}
                className="rounded-lg border border-slate-700 bg-slate-950 p-3 font-mono text-white md:col-span-4"
              />
              <div className="flex justify-end gap-2 md:col-span-4">
                <button
                  type="button"
                  onClick={() => setShowNewPm(false)}
                  className="rounded-lg border border-slate-700 px-3 py-1.5 text-slate-300"
                >
                  Avbryt
                </button>
                <button type="submit" className="rounded-lg bg-emerald-600 px-4 py-1.5 font-semibold text-white">
                  Publicera dokument
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="panel-card space-y-2 p-3 lg:col-span-4">
              {postmortems.map((pm) => (
                <button
                  key={pm.id}
                  onClick={() => setSelectedPm(pm)}
                  className={`w-full rounded-lg border p-3 text-left transition ${
                    selectedPm?.id === pm.id
                      ? "border-sky-500/50 bg-sky-500/10"
                      : "border-slate-800 bg-slate-900/50 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-sky-300">
                      {pm.doc_type}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">{pm.incident_key || t("inc.general")}</span>
                  </div>
                  <div className="mt-1.5 text-xs font-semibold text-white">{pm.title}</div>
                  <div className="mt-1 text-[11px] text-slate-500">{t("inc.by")} {pm.author}</div>
                </button>
              ))}
            </div>

            <div className="panel-card p-5 lg:col-span-8">
              {selectedPm ? (
                <div>
                  <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-sky-400" />
                        <h3 className="text-base font-bold text-white">{selectedPm.title}</h3>
                      </div>
                      <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-slate-400">
                        <span>{t("inc.type")}: {selectedPm.doc_type}</span>
                        <span>•</span>
                        <span>{t("inc.author")}: {selectedPm.author}</span>
                        {selectedPm.incident_key && (
                          <>
                            <span>•</span>
                            <span className="font-mono text-sky-300">{selectedPm.incident_key}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={() => handleDeletePm(selectedPm.id)}
                      className="rounded p-1.5 text-slate-500 hover:bg-rose-500/15 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mt-4">{renderSimpleMarkdown(selectedPm.markdown_content)}</div>
                </div>
              ) : (
                <div className="text-xs text-slate-400">{t("inc.selectDoc")}</div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
