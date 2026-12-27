import React, { useEffect, useState } from "react";
import { DollarSign, Download, PiggyBank, TrendingUp, Zap } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "../api/client";
import { useI18n } from "../i18n/I18nContext";
import type { FinOpsOverview } from "../types";
import { exportFinOpsCsv, exportFinOpsJson, exportFinOpsPdf } from "../utils/export";
import { ModuleSkeleton } from "./Skeletons";
import { Sparkline } from "./Sparkline";
import { useToast } from "./ToastContext";

export const FinOpsView: React.FC = () => {
  const [data, setData] = useState<FinOpsOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { addToast } = useToast();
  const { t } = useI18n();

  useEffect(() => {
    api
      .getFinOps()
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : "Kunde inte hämta FinOps-data"));
  }, []);

  if (error) {
    return (
      <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-300">
        {error}
      </div>
    );
  }

  if (!data) {
    return <ModuleSkeleton />;
  }

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="kpi-card p-5">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>{t("fin.mtd")}</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400 ring-1 ring-sky-500/25">
              <DollarSign className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 font-mono text-3xl font-bold tracking-tight text-white tabular-nums">
            ${data.month_to_date_usd.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            {data.budget_used_pct}% · ${data.monthly_budget_usd.toLocaleString("en-US")} {t("exec.ofBudget")}
          </div>
          <div className="mt-2">
            <Sparkline data={data.daily_trend.map((d) => d.total)} color="#38bdf8" height={24} />
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full rounded-full ${
                data.budget_used_pct > 85
                  ? "bg-gradient-to-r from-amber-500 to-orange-400"
                  : "bg-gradient-to-r from-sky-500 to-cyan-300"
              }`}
              style={{ width: `${Math.min(100, data.budget_used_pct)}%` }}
            />
          </div>
        </div>

        <div className="kpi-card p-5">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>{t("fin.forecast")}</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/25">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 font-mono text-3xl font-bold tracking-tight text-white tabular-nums">
            ${data.forecast_eom_usd.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-1 text-[11px] text-amber-300">
            {data.forecast_eom_usd > data.monthly_budget_usd ? t("fin.overBudget") : t("fin.withinBudget")}
          </div>
        </div>

        <div className="kpi-card border-emerald-500/35 bg-emerald-950/20 p-5">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
            <span>{t("fin.savings")}</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-500/30">
              <PiggyBank className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 font-mono text-3xl font-bold tracking-tight text-emerald-300 tabular-nums">
            ${data.potential_monthly_savings_usd.toFixed(2)}
          </div>
          <div className="mt-1 text-[11px] text-emerald-200/80">
            {data.idle_resources.length} {t("fin.optFound")}
          </div>
        </div>

        <div className="kpi-card p-5">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>{t("fin.costByEnv")}</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/15 text-violet-400 ring-1 ring-violet-500/25">
              <Zap className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 space-y-1.5 text-xs">
            {data.env_breakdown.map((env) => (
              <div key={env.environment} className="flex items-center justify-between font-mono tabular-nums">
                <span className="text-slate-300">{env.environment}</span>
                <span className="text-white">
                  ${env.monthly_usd.toLocaleString("en-US")} <span className="text-slate-500">({env.pct}%)</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Stacked Daily Cost Chart + Service Breakdown */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="panel-card p-5 xl:col-span-2">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-white">{t("fin.chartTitle")}</h2>
            <p className="text-xs text-slate-400">{t("fin.chartSub")}</p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.daily_trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="date" stroke="#64748b" tick={{ fontSize: 11 }} />
                <YAxis stroke="#64748b" tick={{ fontSize: 11 }} tickFormatter={(v) => `$${v}`} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "#334155",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Bar dataKey="EC2" stackId="a" fill="#38bdf8" />
                <Bar dataKey="RDS" stackId="a" fill="#818cf8" />
                <Bar dataKey="Network" stackId="a" fill="#fbbf24" />
                <Bar dataKey="Storage" stackId="a" fill="#34d399" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel-card p-5">
          <h2 className="mb-4 text-base font-semibold text-white">{t("fin.breakdownTitle")}</h2>
          <div className="space-y-3">
            {data.service_breakdown.map((svc) => (
              <div key={svc.service} className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-white">{svc.service}</span>
                  <span className="font-mono font-bold text-sky-300">
                    ${svc.monthly_usd.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                  <span>{svc.share_pct}% {t("fin.ofTotal")}</span>
                  <span className={svc.trend_pct > 0 ? "text-amber-300" : "text-emerald-300"}>
                    {svc.trend_pct > 0 ? `+${svc.trend_pct}%` : `${svc.trend_pct}%`} MoM
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Idle Resource Detector */}
      <div className="panel-card p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">{t("fin.idleTitle")}</h2>
            <p className="text-xs text-slate-400">{t("fin.idleSub")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 font-mono text-xs font-semibold text-emerald-300">
              {t("fin.totalSavings")}: ${data.potential_monthly_savings_usd.toFixed(2)} / mo
            </span>
            <button
              onClick={() => {
                exportFinOpsCsv(data);
                addToast("success", "FinOps report exported", "Downloaded as CSV");
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
            <button
              onClick={() => {
                exportFinOpsJson(data);
                addToast("success", "FinOps report exported", "Downloaded as JSON");
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              JSON
            </button>
            <button
              onClick={() => {
                exportFinOpsPdf(data);
                addToast("info", "Printable PDF opened", "Save as PDF in your browser dialog");
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-xs text-sky-200 hover:bg-sky-500/20"
            >
              <Download className="h-3.5 w-3.5" />
              PDF
            </button>
          </div>
        </div>

        {/* Mobile Idle Resource Cards (<md) */}
        <div className="space-y-2.5 md:hidden">
          {data.idle_resources.map((res) => (
            <div key={res.resource_id} className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate font-semibold text-white">{res.name}</div>
                  <div className="font-mono text-[10px] text-slate-500">{res.type} • {res.resource_id}</div>
                </div>
                <span className="shrink-0 font-mono font-bold text-emerald-400">
                  +${res.potential_savings_usd.toFixed(2)}
                </span>
              </div>
              <p className="mt-1.5 text-slate-300">{res.finding}</p>
              <p className="mt-1 text-sky-300">{res.recommendation}</p>
            </div>
          ))}
        </div>

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-2.5 pr-3">{t("fin.colResource")}</th>
                <th className="py-2.5 pr-3">{t("obs.colType")}</th>
                <th className="py-2.5 pr-3">{t("fin.colFinding")}</th>
                <th className="py-2.5 pr-3">{t("fin.colRecommendation")}</th>
                <th className="py-2.5 text-right">{t("fin.colSavings")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {data.idle_resources.map((res) => (
                <tr key={res.resource_id} className="hover:bg-slate-800/30">
                  <td className="py-3 pr-3">
                    <div className="font-medium text-white">{res.name}</div>
                    <div className="font-mono text-[11px] text-slate-500">{res.resource_id}</div>
                  </td>
                  <td className="py-3 pr-3 font-mono text-slate-300">{res.type}</td>
                  <td className="py-3 pr-3 text-slate-300">{res.finding}</td>
                  <td className="py-3 pr-3 text-sky-300">{res.recommendation}</td>
                  <td className="py-3 text-right font-mono font-bold text-emerald-400">
                    +${res.potential_savings_usd.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
