import React, { useEffect, useState } from "react";
import { Activity, ArrowUpRight, DollarSign, GitCompare, Server, ShieldCheck, Siren } from "lucide-react";
import { api } from "../api/client";
import { useI18n } from "../i18n/I18nContext";

type ModuleKey = "observability" | "topology" | "finops" | "iac" | "incidents" | "security" | "audit";

interface SummaryData {
  endpointsUp: number;
  endpointsTotal: number;
  ec2Running: number;
  ec2Total: number;
  awsRegion: string;
  securityScore: number;
  drifts: number;
  activeP1P2: number;
  forecastUsd: number;
  budgetUsd: number;
}

interface Props {
  onNavigate: (mod: ModuleKey) => void;
  refreshSignal: number;
}

const LOCALE_BY_LANG: Record<string, string> = {
  en: "en-US",
  sv: "sv-SE",
  de: "de-DE",
  es: "es-ES",
  fr: "fr-FR",
};

export const ExecutiveSummaryBar: React.FC<Props> = ({ onNavigate, refreshSignal }) => {
  const { t, lang } = useI18n();
  const [summary, setSummary] = useState<SummaryData | null>(null);
  const locale = LOCALE_BY_LANG[lang] || "en-US";

  useEffect(() => {
    let mounted = true;
    Promise.all([
      api.getEndpoints(),
      api.getAwsInstances(),
      api.getSecurityAudit(false),
      api.getDrift(),
      api.getIncidents(),
      api.getFinOps(),
    ])
      .then(([eps, aws, sec, drift, incs, fin]) => {
        if (!mounted) return;
        const ec2List = aws.instances || [];
        setSummary({
          endpointsUp: eps.filter((e) => e.is_up).length,
          endpointsTotal: eps.length,
          ec2Running: ec2List.filter((i) => i.state === "running").length,
          ec2Total: ec2List.length,
          awsRegion: aws.region || "eu-north-1",
          securityScore: sec.score,
          drifts: drift.total_drifts,
          activeP1P2: incs.filter((i) => i.status !== "Resolved" && (i.priority === "P1" || i.priority === "P2")).length,
          forecastUsd: fin.forecast_eom_usd,
          budgetUsd: fin.monthly_budget_usd,
        });
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, [refreshSignal]);

  if (!summary) return null;

  const allUp = summary.endpointsUp === summary.endpointsTotal;
  const allEc2Running = summary.ec2Total > 0 && summary.ec2Running === summary.ec2Total;

  const pills = [
    {
      id: "endpoints",
      key: "observability" as ModuleKey,
      label: t("exec.endpoints"),
      value: `${summary.endpointsUp}/${summary.endpointsTotal}`,
      meta: allUp ? t("exec.allOnline") : t("exec.outage"),
      accent: allUp ? "text-emerald-300" : "text-rose-300",
      iconBg: allUp
        ? "bg-emerald-500/12 text-emerald-400 ring-emerald-500/25"
        : "bg-rose-500/15 text-rose-400 ring-rose-500/30",
      icon: Activity,
    },
    {
      id: "fleet",
      key: "observability" as ModuleKey,
      label: t("exec.cloudFleet"),
      value: `${summary.ec2Running}/${summary.ec2Total} EC2`,
      meta: `${summary.awsRegion} · ${t("exec.ec2Running")}`,
      accent: allEc2Running ? "text-cyan-300" : "text-amber-300",
      iconBg: allEc2Running
        ? "bg-cyan-500/12 text-cyan-400 ring-cyan-500/25"
        : "bg-amber-500/15 text-amber-400 ring-amber-500/30",
      icon: Server,
    },
    {
      id: "security",
      key: "security" as ModuleKey,
      label: t("exec.securityScore"),
      value: `${summary.securityScore}%`,
      meta: summary.securityScore >= 80 ? t("exec.passing") : t("exec.actionRequired"),
      accent:
        summary.securityScore >= 80
          ? "text-emerald-300"
          : summary.securityScore >= 60
          ? "text-amber-300"
          : "text-rose-300",
      iconBg:
        summary.securityScore >= 80
          ? "bg-emerald-500/12 text-emerald-400 ring-emerald-500/25"
          : "bg-rose-500/15 text-rose-400 ring-rose-500/30",
      icon: ShieldCheck,
    },
    {
      id: "drift",
      key: "topology" as ModuleKey,
      label: t("exec.iacDrift"),
      value: summary.drifts === 0 ? t("exec.inSync") : `${summary.drifts} drifts`,
      meta: summary.drifts === 0 ? t("exec.tfSynced") : t("exec.clickopsDrift"),
      accent: summary.drifts === 0 ? "text-emerald-300" : "text-amber-300",
      iconBg:
        summary.drifts === 0
          ? "bg-emerald-500/12 text-emerald-400 ring-emerald-500/25"
          : "bg-amber-500/15 text-amber-400 ring-amber-500/30",
      icon: GitCompare,
    },
    {
      id: "incidents",
      key: "incidents" as ModuleKey,
      label: t("exec.activeP1P2"),
      value: String(summary.activeP1P2),
      meta: summary.activeP1P2 > 0 ? t("exec.activeSla") : t("exec.noCritical"),
      accent: summary.activeP1P2 > 0 ? "text-rose-300" : "text-emerald-300",
      iconBg:
        summary.activeP1P2 > 0
          ? "bg-rose-500/15 text-rose-400 ring-rose-500/30"
          : "bg-emerald-500/12 text-emerald-400 ring-emerald-500/25",
      icon: Siren,
    },
    {
      id: "finops",
      key: "finops" as ModuleKey,
      label: t("exec.eomForecast"),
      value: `$${Math.round(summary.forecastUsd).toLocaleString(locale)}`,
      meta: `$${summary.budgetUsd.toLocaleString(locale)} ${t("exec.ofBudget")}`,
      accent: "text-sky-300",
      iconBg: "bg-sky-500/12 text-sky-400 ring-sky-500/25",
      icon: DollarSign,
    },
  ];

  return (
    <section className="mb-5 border-b border-white/[0.06] pb-5">
      <div className="mb-2.5 flex items-center justify-between">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
          Platform Executive Summary
        </span>
        <span className="hidden font-mono text-[10px] text-slate-600 sm:inline">
          Click any KPI to drill down
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 2xl:grid-cols-6">
        {pills.map((p) => {
          const Icon = p.icon;
          return (
            <button
              key={p.id}
              onClick={() => onNavigate(p.key)}
              className="group relative flex h-full items-center gap-2.5 rounded-xl border border-white/[0.07] bg-gradient-to-b from-white/[0.04] to-white/[0.015] px-3 py-2.5 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-sky-400/35 hover:from-white/[0.06] hover:to-white/[0.025] sm:px-3.5 sm:py-2.5"
            >
              <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1 ${p.iconBg}`}>
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-[9.5px] font-semibold uppercase tracking-[0.05em] text-slate-400 sm:text-[10px] sm:tracking-[0.1em]">
                    {p.label}
                  </span>
                  <ArrowUpRight className="h-3 w-3 shrink-0 text-slate-600 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-sky-400" />
                </div>
                <div className={`mt-0.5 font-mono text-[15px] font-semibold leading-tight tabular-nums ${p.accent}`}>
                  {p.value}
                </div>
                <div className="truncate text-[10px] text-slate-500">{p.meta}</div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};
