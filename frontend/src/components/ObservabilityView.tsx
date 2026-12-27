import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bell,
  Cloud,
  Cpu,
  Flame,
  HardDrive,
  MemoryStick,
  Plus,
  RefreshCw,
  Send,
  Server,
  Trash2,
  Wifi,
  Zap,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api, getAuthToken } from "../api/client";
import { useI18n } from "../i18n/I18nContext";
import type { AlertWebhook, AwsOverview, ChaosState, HostMetrics, MonitoredEndpoint, SloBudgetStatus } from "../types";
import { ConfirmModal } from "./ConfirmModal";
import { ModuleSkeleton } from "./Skeletons";
import { Sparkline } from "./Sparkline";
import { useToast } from "./ToastContext";

const LINE_COLORS = ["#38bdf8", "#34d399", "#a78bfa", "#fbbf24", "#fb7185"];

function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  return `${days}d ${hours}h ${mins}m`;
}

interface Props {
  onChaosChange?: (state: ChaosState) => void;
  userRole?: string;
  awsRegion?: string;
  onRegionChange?: (region: string) => void;
}

export const ObservabilityView: React.FC<Props> = ({
  onChaosChange,
  userRole,
  awsRegion = "eu-north-1",
  onRegionChange,
}) => {
  const [host, setHost] = useState<HostMetrics | null>(null);
  const [endpoints, setEndpoints] = useState<MonitoredEndpoint[]>([]);
  const [series, setSeries] = useState<Record<string, string | number>[]>([]);
  const [seriesKeys, setSeriesKeys] = useState<string[]>([]);
  const [aws, setAws] = useState<AwsOverview | null>(null);
  const [servicesHealth, setServicesHealth] = useState<{ name: string; status: string; detail: string }[]>([]);
  const [chaos, setChaos] = useState<ChaosState | null>(null);
  const [slo, setSlo] = useState<SloBudgetStatus | null>(null);
  const [webhooks, setWebhooks] = useState<AlertWebhook[]>([]);
  const [wsConnected, setWsConnected] = useState(false);
  const [cpuHistory, setCpuHistory] = useState<number[]>([22, 26, 24, 31, 28, 35]);
  const [memHistory, setMemHistory] = useState<number[]>([72, 74, 73, 75, 76, 75]);
  const [alertFeedback, setAlertFeedback] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [probing, setProbing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // New endpoint form
  const [showAdd, setShowAdd] = useState(false);
  const [newEp, setNewEp] = useState({
    name: "",
    url: "https://",
    method: "GET",
    expected_status: 200,
    region: "eu-north-1",
  });

  // Chaos controls
  const [chaosLatency, setChaosLatency] = useState(850);
  const [confirmOutage, setConfirmOutage] = useState(false);
  const { addToast } = useToast();
  const { t } = useI18n();

  const loadAll = useCallback(async () => {
    try {
      setError(null);
      const [h, eps, ts, awsData, ch, whs, svcHealth, sloData] = await Promise.all([
        api.getHostMetrics(),
        api.getEndpoints(),
        api.getTimeseries(),
        api.getAwsInstances(awsRegion),
        api.getChaos(),
        api.getWebhooks(),
        api.getServicesHealth(),
        api.getSloBudget(),
      ]);
      setHost(h);
      setCpuHistory((prev) => [...prev.slice(-15), h.cpu_percent]);
      setMemHistory((prev) => [...prev.slice(-15), h.memory_percent]);
      setEndpoints(eps);
      setSeries(ts.series);
      setSeriesKeys(ts.endpoints);
      setAws(awsData);
      setChaos(ch);
      setSlo(sloData);
      setWebhooks(whs);
      setServicesHealth(svcHealth.services);
      onChaosChange?.(ch);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kunde inte hämta telemetridata");
    } finally {
      setLoading(false);
    }
  }, [onChaosChange, awsRegion]);

  useEffect(() => {
    loadAll();
    const timer = setInterval(loadAll, 15000);

    // Live WebSocket telemetry stream (psutil + chaos state every 2.5s)
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const token = getAuthToken();
    const wsQuery = token ? `?token=${encodeURIComponent(token)}` : "";
    const ws = new WebSocket(`${proto}//${window.location.host}/ws/telemetry${wsQuery}`);
    ws.onopen = () => setWsConnected(true);
    ws.onclose = () => setWsConnected(false);
    ws.onerror = () => setWsConnected(false);
    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.type === "telemetry") {
          if (msg.host) {
            setHost(msg.host);
            setCpuHistory((prev) => [...prev.slice(-15), msg.host.cpu_percent]);
            setMemHistory((prev) => [...prev.slice(-15), msg.host.memory_percent]);
          }
          if (msg.chaos) {
            setChaos(msg.chaos);
            onChaosChange?.(msg.chaos);
          }
        }
      } catch {
        // ignore malformed frames
      }
    };

    return () => {
      clearInterval(timer);
      ws.close();
    };
  }, [loadAll, onChaosChange]);

  const handleTestWebhook = async () => {
    setAlertFeedback(null);
    setError(null);
    try {
      const res = await api.sendTestAlert();
      setAlertFeedback(`Test alert sent to ${res.sent} webhook channel(s).`);
      addToast("success", "Test alert sent", `${res.sent} webhook channel(s) notified.`);
      await loadAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to send test alert";
      setError(msg);
      addToast("error", "Test alert blocked", msg);
    }
  };

  useEffect(() => {
    setError(null);
  }, [userRole]);

  const handleProbe = async () => {
    setProbing(true);
    try {
      await api.probeEndpoints();
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Probe misslyckades");
    } finally {
      setProbing(false);
    }
  };

  const handleAddEndpoint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEp.name.trim()) return;
    try {
      await api.createEndpoint(newEp);
      setNewEp({ name: "", url: "https://", method: "GET", expected_status: 200, region: "eu-north-1" });
      setShowAdd(false);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kunde inte lägga till endpoint");
    }
  };

  const handleDeleteEndpoint = async (id: number) => {
    try {
      await api.deleteEndpoint(id);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kunde inte ta bort endpoint");
    }
  };

  const triggerChaos = async (mode: "latency_spike" | "service_outage" | "packet_loss" | "none") => {
    try {
      const active = mode !== "none";
      const updated = await api.setChaos({
        active,
        mode,
        latency_ms: active ? chaosLatency : 0,
        reason: active ? `Manual Chaos drill (${mode})` : "Restored to normal operations",
      });
      setChaos(updated);
      onChaosChange?.(updated);
      await api.probeEndpoints();
      await loadAll();
      addToast(
        active ? "warning" : "success",
        active ? `Chaos active: ${mode}` : "Normal operations restored",
        active ? `Injected latency: +${chaosLatency} ms` : "All endpoints returning to normal status."
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Chaos action failed";
      setError(msg);
      addToast("error", "Chaos action denied", msg);
    }
  };

  if (loading && !host) {
    return <ModuleSkeleton />;
  }

  return (
    <div className="space-y-7">
      {error && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="shrink-0 text-xs text-rose-200 hover:text-white">
            ✕
          </button>
        </div>
      )}

      {/* SLO & Error Budget Strip (reacts live to Chaos Engineering) */}
      {slo && (
        <div
          className={`panel-card flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center sm:px-5 ${
            slo.status === "BURNING"
              ? "border-rose-500/45 bg-rose-950/20"
              : slo.status === "WARNING"
              ? "border-amber-500/35 bg-amber-950/15"
              : "border-emerald-500/25"
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 ${
                slo.status === "BURNING"
                  ? "bg-rose-500/15 text-rose-400 ring-rose-500/30"
                  : slo.status === "WARNING"
                  ? "bg-amber-500/15 text-amber-400 ring-amber-500/30"
                  : "bg-emerald-500/15 text-emerald-400 ring-emerald-500/30"
              }`}
            >
              <Activity className="h-4 w-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                  SLO Availability ({slo.window_days}d · {slo.target_pct}% Target)
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                    slo.status === "BURNING"
                      ? "bg-rose-500/20 text-rose-300"
                      : slo.status === "WARNING"
                      ? "bg-amber-500/20 text-amber-300"
                      : "bg-emerald-500/15 text-emerald-300"
                  }`}
                >
                  {slo.status} · {slo.burn_rate}x burn
                </span>
              </div>
              <div className="mt-0.5 font-mono text-xs text-slate-400">
                Current: <span className="font-semibold text-white">{slo.current_availability_pct}%</span> · Error Budget Left:{" "}
                <span className="font-semibold text-sky-300">
                  {slo.budget_remaining_minutes}m / {slo.budget_total_minutes}m ({slo.budget_remaining_pct}%)
                </span>
              </div>
            </div>
          </div>
          <div className="w-full sm:w-52">
            <div className="mb-1 flex justify-between font-mono text-[10px] text-slate-400">
              <span>Error Budget Remaining</span>
              <span className="text-slate-200">{slo.budget_remaining_pct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800/90">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  slo.status === "BURNING"
                    ? "bg-gradient-to-r from-rose-600 to-rose-400"
                    : slo.status === "WARNING"
                    ? "bg-gradient-to-r from-amber-500 to-yellow-400"
                    : "bg-gradient-to-r from-emerald-500 to-teal-300"
                }`}
                style={{ width: `${Math.min(100, Math.max(4, slo.budget_remaining_pct))}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Host Telemetry Cards (psutil) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="kpi-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {t("obs.hostCpu")} ({host?.cpu_cores ?? 0} vCPU)
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400 ring-1 ring-sky-500/25">
              <Cpu className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="font-mono text-3xl font-bold tracking-tight text-white tabular-nums">
              {host?.cpu_percent ?? 0}%
            </span>
            <span className="truncate font-mono text-[11px] text-slate-400">{host?.hostname}</span>
          </div>
          <div className="mt-2.5">
            <Sparkline
              data={cpuHistory}
              color={(host?.cpu_percent ?? 0) > 80 ? "#fb7185" : "#38bdf8"}
              height={26}
            />
          </div>
          <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/[0.07]">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                (host?.cpu_percent ?? 0) > 80
                  ? "bg-gradient-to-r from-rose-500 to-orange-400"
                  : "bg-gradient-to-r from-sky-400 to-cyan-300"
              }`}
              style={{ width: `${Math.min(100, host?.cpu_percent ?? 0)}%` }}
            />
          </div>
        </div>

        <div className="kpi-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {t("obs.ramUsage")}
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/25">
              <MemoryStick className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="font-mono text-3xl font-bold tracking-tight text-white tabular-nums">
              {host?.memory_percent ?? 0}%
            </span>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {host?.memory_used_gb} / {host?.memory_total_gb} GB
            </span>
          </div>
          <div className="mt-2.5">
            <Sparkline data={memHistory} color="#34d399" height={26} />
          </div>
          <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/[0.07]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-300 transition-all duration-500"
              style={{ width: `${Math.min(100, host?.memory_percent ?? 0)}%` }}
            />
          </div>
        </div>

        <div className="kpi-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {t("obs.diskVolume")}
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/15 text-violet-400 ring-1 ring-violet-500/25">
              <HardDrive className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="font-mono text-3xl font-bold tracking-tight text-white tabular-nums">
              {host?.disk_percent ?? 0}%
            </span>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {host?.disk_used_gb} / {host?.disk_total_gb} GB
            </span>
          </div>
          <div className="mt-3.5 h-1 w-full overflow-hidden rounded-full bg-white/[0.07]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-violet-400 to-fuchsia-400 transition-all duration-500"
              style={{ width: `${Math.min(100, host?.disk_percent ?? 0)}%` }}
            />
          </div>
        </div>

        <div className="kpi-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {t("obs.uptimeNet")}
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/25">
              <Activity className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 font-mono text-2xl font-bold tracking-tight text-white tabular-nums">
            {host ? formatUptime(host.uptime_seconds) : "-"}
          </div>
          <div className="mt-2 flex justify-between font-mono text-[11px] text-slate-400 tabular-nums">
            <span>TX: {host?.net_sent_mb ?? 0} MB</span>
            <span>RX: {host?.net_recv_mb ?? 0} MB</span>
          </div>
          <div className="mt-2.5 flex items-center gap-1.5 font-mono text-[10px]">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                wsConnected ? "bg-emerald-400 animate-pulse" : "bg-slate-500"
              }`}
            />
            <Wifi className={`h-3 w-3 ${wsConnected ? "text-emerald-400" : "text-slate-500"}`} />
            <span className={wsConnected ? "text-emerald-400 font-semibold" : "text-slate-500"}>
              {wsConnected ? "WS LIVE STREAM (2.5s)" : "POLLING FALLBACK"}
            </span>
          </div>
        </div>
      </div>

      {/* Chaos Engineering Panel + Real-time Latency Chart */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="panel-card p-5 xl:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-white">{t("obs.latencyTitle")}</h2>
              <p className="text-xs text-slate-400">{t("obs.latencySub")}</p>
            </div>
            <button
              onClick={handleProbe}
              disabled={probing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/30 bg-sky-500/12 px-3.5 py-1.5 text-xs font-medium text-sky-200 transition hover:border-sky-400/50 hover:bg-sky-500/20 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${probing ? "animate-spin" : ""}`} />
              {t("obs.runProbe")}
            </button>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ top: 14, right: 12, left: 4, bottom: 0 }}>
                <defs>
                  {seriesKeys.map((k, idx) => (
                    <linearGradient key={k} id={`grad-${idx}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={LINE_COLORS[idx % LINE_COLORS.length]} stopOpacity={0.35} />
                      <stop offset="95%" stopColor={LINE_COLORS[idx % LINE_COLORS.length]} stopOpacity={0.0} />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.08)" vertical={false} />
                <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748b" tick={{ fontSize: 11 }} unit=" ms" width={58} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "rgba(9, 14, 26, 0.96)",
                    borderColor: "rgba(56, 189, 248, 0.3)",
                    borderRadius: "12px",
                    boxShadow: "0 12px 30px rgba(0,0,0,0.5)",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                {seriesKeys.map((key, idx) => (
                  <Area
                    key={key}
                    type="monotone"
                    dataKey={key}
                    stroke={LINE_COLORS[idx % LINE_COLORS.length]}
                    fill={`url(#grad-${idx})`}
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chaos Engineering Control Card */}
        <div
          className={`panel-card flex flex-col justify-between p-5 ${
            chaos?.active ? "border-rose-500/60 bg-rose-950/20" : ""
          }`}
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Flame className={`h-5 w-5 ${chaos?.active ? "text-rose-400 animate-pulse" : "text-amber-400"}`} />
                <h2 className="text-base font-semibold text-white">Chaos Engineering</h2>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-semibold ${
                  chaos?.active
                    ? "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                    : "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                }`}
              >
                {chaos?.active ? `${t("obs.chaosActive")}: ${chaos.mode}` : t("obs.normalOps")}
              </span>
            </div>
            <p className="mt-2 text-xs text-slate-400">{t("obs.chaosDesc")}</p>

            <div className="mt-4 space-y-3">
              <div>
                <div className="flex justify-between text-xs text-slate-300">
                  <span>{t("obs.injectedLatency")}</span>
                  <span className="font-mono text-amber-300">+{chaosLatency} ms</span>
                </div>
                <input
                  type="range"
                  min={200}
                  max={2500}
                  step={50}
                  value={chaosLatency}
                  onChange={(e) => setChaosLatency(Number(e.target.value))}
                  className="mt-1 w-full accent-amber-400"
                />
              </div>

              <div className="grid grid-cols-1 gap-2">
                <button
                  onClick={() => triggerChaos("latency_spike")}
                  className="flex items-center justify-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
                >
                  <Zap className="h-4 w-4" />
                  {t("obs.triggerLatency")} (+{chaosLatency} ms)
                </button>
                <button
                  onClick={() => setConfirmOutage(true)}
                  className="flex items-center justify-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
                >
                  <AlertTriangle className="h-4 w-4" />
                  {t("obs.triggerOutage")}
                </button>
                {chaos?.active && (
                  <button
                    onClick={() => triggerChaos("none")}
                    className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                  >
                    {t("obs.restoreNormal")}
                  </button>
                )}
              </div>
            </div>
          </div>

          {chaos?.active_alerts && chaos.active_alerts.length > 0 && (
            <div className="mt-4 space-y-2 border-t border-rose-500/30 pt-3">
              {chaos.active_alerts.map((alert) => (
                <div key={alert.id} className="rounded-lg bg-rose-500/15 p-2.5 text-xs text-rose-200">
                  <div className="font-semibold">{alert.title}</div>
                  <div className="mt-0.5 font-mono text-[11px] text-rose-300/80">{alert.metric}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Monitored Endpoints Table */}
      <div className="panel-card p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">{t("obs.endpointsTitle")}</h2>
            <p className="text-xs text-slate-400">{t("obs.endpointsSub")}</p>
          </div>
          <button
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500"
          >
            <Plus className="h-3.5 w-3.5" />
            {t("obs.addEndpoint")}
          </button>
        </div>

        {showAdd && (
          <form onSubmit={handleAddEndpoint} className="mb-4 grid grid-cols-1 gap-3 rounded-lg border border-slate-700 bg-slate-900/80 p-3 md:grid-cols-5">
            <input
              required
              placeholder="Namn (t.ex. Billing API)"
              value={newEp.name}
              onChange={(e) => setNewEp({ ...newEp, name: e.target.value })}
              className="rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
            />
            <input
              required
              placeholder="https://api.example.com/health"
              value={newEp.url}
              onChange={(e) => setNewEp({ ...newEp, url: e.target.value })}
              className="rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white md:col-span-2"
            />
            <input
              placeholder="Region (eu-north-1)"
              value={newEp.region}
              onChange={(e) => setNewEp({ ...newEp, region: e.target.value })}
              className="rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
            />
            <button type="submit" className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500">
              {t("obs.saveEndpoint")}
            </button>
          </form>
        )}

        {/* Mobile Cards (<md) */}
        <div className="space-y-2.5 md:hidden">
          {endpoints.map((ep) => (
            <div key={ep.id} className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 font-semibold text-white">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${ep.is_up ? "bg-emerald-400" : "bg-rose-500"}`} />
                    <span className="truncate">{ep.name}</span>
                  </div>
                  <div className="mt-0.5 truncate font-mono text-[11px] text-slate-400">{ep.url}</div>
                </div>
                <button
                  onClick={() => handleDeleteEndpoint(ep.id)}
                  className="rounded p-1.5 text-slate-500 hover:bg-rose-500/15 hover:text-rose-400"
                  title={t("obs.remove")}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2 font-mono text-[11px]">
                <span
                  className={`rounded px-2 py-0.5 font-semibold ${
                    ep.is_up ? "bg-emerald-500/15 text-emerald-300" : "bg-rose-500/20 text-rose-300"
                  }`}
                >
                  HTTP {ep.last_status_code}
                </span>
                <span className="text-sky-300">{ep.last_latency_ms} ms</span>
                <span className="text-slate-300">{ep.uptime_pct}%</span>
                <span className="text-slate-500">{ep.region}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop & Tablet Table (md+) */}
        <div className="hidden overflow-x-auto md:block">
          <table className="ops-table w-full text-left text-xs">
            <thead className="border-b border-slate-800/80">
              <tr>
                <th className="pr-4">{t("obs.colService")}</th>
                <th className="py-2.5 pr-4">URL</th>
                <th className="py-2.5 pr-4">Region</th>
                <th className="py-2.5 pr-4">HTTP</th>
                <th className="py-2.5 pr-4">{t("obs.colLatency")}</th>
                <th className="py-2.5 pr-4">Uptime</th>
                <th className="py-2.5 text-right">{t("obs.colAction")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {endpoints.map((ep) => (
                <tr key={ep.id} className="hover:bg-slate-800/30">
                  <td className="py-3 pr-4 font-medium text-white">
                    <span
                      className={`mr-2 inline-block h-2 w-2 rounded-full ${
                        ep.is_up ? "bg-emerald-400" : "bg-rose-500 animate-ping"
                      }`}
                    />
                    {ep.name}
                  </td>
                  <td className="py-3 pr-4 font-mono text-slate-400">{ep.url}</td>
                  <td className="py-3 pr-4 font-mono text-slate-300">{ep.region}</td>
                  <td className="py-3 pr-4">
                    <span
                      className={`rounded px-2 py-0.5 font-mono font-semibold ${
                        ep.is_up
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-rose-500/20 text-rose-300"
                      }`}
                    >
                      {ep.last_status_code}
                    </span>
                  </td>
                  <td className="py-3 pr-4 font-mono text-sky-300">{ep.last_latency_ms} ms</td>
                  <td className="py-3 pr-4 font-mono text-slate-300">{ep.uptime_pct}%</td>
                  <td className="py-3 text-right">
                    <button
                      onClick={() => handleDeleteEndpoint(ep.id)}
                      className="rounded p-1 text-slate-500 hover:bg-rose-500/15 hover:text-rose-400"
                      title={t("obs.remove")}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* AWS EC2 & CloudWatch Alarms */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="panel-card p-5 xl:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-sky-400" />
              <h2 className="text-base font-semibold text-white">
                {t("obs.ec2Title")} ({aws?.region})
              </h2>
            </div>
            <div className="flex items-center gap-2">
              {onRegionChange && (
                <select
                  aria-label="AWS Region"
                  value={awsRegion}
                  onChange={(e) => onRegionChange(e.target.value)}
                  className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[11px] text-sky-300 focus:border-sky-500 focus:outline-none"
                >
                  <option value="eu-north-1">eu-north-1</option>
                  <option value="eu-west-1">eu-west-1</option>
                  <option value="eu-central-1">eu-central-1</option>
                  <option value="us-east-1">us-east-1</option>
                </select>
              )}
              <span className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono text-[11px] text-slate-300">
                {aws?.source === "aws_live" ? "AWS Live (boto3)" : "Mock Fallback"}
              </span>
            </div>
          </div>
          {/* Mobile EC2 Cards (<md) */}
          <div className="space-y-2.5 md:hidden">
            {aws?.instances.map((inst) => (
              <div key={inst.instance_id} className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-white">{inst.name}</div>
                    <div className="font-mono text-[10px] text-slate-400">
                      {inst.instance_id} • {inst.instance_type}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] ${
                      inst.state === "running"
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "bg-slate-700/60 text-slate-300"
                    }`}
                  >
                    {inst.state}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-slate-300">
                  <span>{inst.availability_zone} ({inst.private_ip})</span>
                  <span>CPU {inst.cpu_utilization}% • RAM {inst.memory_utilization}%</span>
                </div>
                <div className="mt-2 flex gap-1.5">
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      inst.ebs_encrypted ? "bg-emerald-500/15 text-emerald-300" : "bg-rose-500/20 text-rose-300"
                    }`}
                  >
                    {inst.ebs_encrypted ? "EBS KMS" : t("obs.unencrypted")}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      inst.imdsv2_required ? "bg-sky-500/15 text-sky-300" : "bg-amber-500/20 text-amber-300"
                    }`}
                  >
                    {inst.imdsv2_required ? "IMDSv2" : "IMDSv1"}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <table className="ops-table w-full text-left text-xs">
              <thead className="border-b border-slate-800/80">
                <tr>
                  <th className="pr-3">{t("obs.colNameId")}</th>
                  <th className="py-2 pr-3">{t("obs.colType")}</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">AZ / IP</th>
                  <th className="py-2 pr-3">CPU / RAM</th>
                  <th className="py-2">{t("obs.colSecurity")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {aws?.instances.map((inst) => (
                  <tr key={inst.instance_id} className="hover:bg-slate-800/30">
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-white">{inst.name}</div>
                      <div className="font-mono text-[11px] text-slate-400">{inst.instance_id}</div>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-300">{inst.instance_type}</td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`rounded-full px-2 py-0.5 font-mono text-[11px] ${
                          inst.state === "running"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-slate-700/60 text-slate-300"
                        }`}
                      >
                        {inst.state}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-300">
                      <div>{inst.availability_zone}</div>
                      <div className="text-slate-500">{inst.private_ip}</div>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-200">
                      {inst.cpu_utilization}% / {inst.memory_utilization}%
                    </td>
                    <td className="py-2.5">
                      <div className="flex flex-wrap gap-1">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                            inst.ebs_encrypted
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-rose-500/20 text-rose-300"
                          }`}
                        >
                          {inst.ebs_encrypted ? "EBS KMS" : t("obs.unencrypted")}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                            inst.imdsv2_required
                              ? "bg-sky-500/15 text-sky-300"
                              : "bg-amber-500/20 text-amber-300"
                          }`}
                        >
                          {inst.imdsv2_required ? "IMDSv2" : "IMDSv1"}
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel-card p-5">
          <div className="mb-4 flex items-center gap-2">
            <Cloud className="h-4 w-4 text-amber-400" />
            <h2 className="text-base font-semibold text-white">{t("obs.alarmsTitle")}</h2>
          </div>
          <div className="space-y-3">
            {aws?.alarms.map((alarm) => (
              <div
                key={alarm.alarm_name}
                className={`rounded-lg border p-3 ${
                  alarm.state === "ALARM"
                    ? "border-rose-500/50 bg-rose-500/10"
                    : "border-slate-800 bg-slate-900/60"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white">{alarm.alarm_name}</span>
                  <span
                    className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                      alarm.state === "ALARM"
                        ? "bg-rose-500/30 text-rose-200"
                        : "bg-emerald-500/15 text-emerald-300"
                    }`}
                  >
                    {alarm.state}
                  </span>
                </div>
                <div className="mt-1 font-mono text-[11px] text-slate-400">{alarm.metric}</div>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                  <span>{t("obs.threshold")}: {alarm.threshold}</span>
                  <span className="truncate font-mono">{alarm.resource}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Platform & Container Service Health Strip */}
      {servicesHealth.length > 0 && (
        <div className="panel-card p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="section-kicker">{t("obs.serviceHealth")}</span>
            <span className="font-mono text-[10px] text-emerald-400">
              {servicesHealth.filter((s) => s.status === "UP").length}/{servicesHealth.length} ACTIVE
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
            {servicesHealth.map((svc) => (
              <div
                key={svc.name}
                className="rounded-xl border border-slate-800/80 bg-slate-900/55 px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-1.5 font-medium text-white">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      svc.status === "UP" ? "bg-emerald-400" : "bg-amber-400"
                    }`}
                  />
                  <span className="truncate text-[11px]">{svc.name}</span>
                </div>
                <div className="mt-0.5 truncate font-mono text-[10px] text-slate-400">{svc.detail}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Alerting Webhooks (Slack / Teams / PagerDuty) */}
      <div className="panel-card p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-sky-400" />
            <div>
              <h2 className="text-base font-semibold text-white">{t("obs.webhooksTitle")}</h2>
              <p className="text-xs text-slate-400">{t("obs.webhooksSub")}</p>
            </div>
          </div>
          <button
            onClick={handleTestWebhook}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25"
          >
            <Send className="h-3.5 w-3.5" />
            {t("obs.sendTestAlert")}
          </button>
        </div>

        {alertFeedback && (
          <div className="mb-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
            {alertFeedback}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {webhooks.map((wh) => (
            <div key={wh.id} className="rounded-lg border border-slate-800 bg-slate-900/60 p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">{wh.name}</span>
                <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-sky-300">
                  {wh.provider}
                </span>
              </div>
              <div className="mt-1 truncate font-mono text-[11px] text-slate-500">{wh.url}</div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="break-words text-slate-400">
                  {t("obs.events")}: {wh.events.split(",").join(", ")}
                </span>
                <span className="whitespace-nowrap font-mono text-emerald-400">{wh.last_status}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
      <ConfirmModal
        open={confirmOutage}
        title={`${t("obs.triggerOutage")}?`}
        message={t("obs.chaosDesc")}
        confirmLabel={t("obs.triggerOutage")}
        danger
        onCancel={() => setConfirmOutage(false)}
        onConfirm={() => {
          setConfirmOutage(false);
          triggerChaos("service_outage");
        }}
      />
    </div>
  );
};
