import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  GitCompare,
  Globe,
  Network,
  RefreshCw,
  Server,
  Shield,
  Wrench,
} from "lucide-react";
import { api } from "../api/client";
import type { NetworkTopologyData, TerraformDriftData } from "../types";

interface Props {
  userRole?: string;
}

export const TopologyDriftView: React.FC<Props> = ({ userRole }) => {
  const [topology, setTopology] = useState<NetworkTopologyData | null>(null);
  const [drift, setDrift] = useState<TerraformDriftData | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fixingId, setFixingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [topo, dr] = await Promise.all([api.getTopology(), api.getDrift()]);
      setTopology(topo);
      setDrift(dr);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kunde inte ladda topologi/drift");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setError(null);
  }, [userRole]);

  const handleQuickRemediate = async (ruleId: string, driftId: string) => {
    setFixingId(driftId);
    setError(null);
    setMessage(null);
    try {
      const res = await api.remediateRule(ruleId, false);
      setMessage(res.remediation.message);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Auto-remediation misslyckades");
    } finally {
      setFixingId(null);
    }
  };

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
      {message && (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">
          {message}
        </div>
      )}

      {/* Visual VPC Network Topology */}
      <div className="panel-card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Network className="h-5 w-5 text-sky-400" />
            <div>
              <h2 className="text-base font-semibold text-white">
                Interaktiv VPC- & Nätverkstopologi ({topology?.vpc.cidr})
              </h2>
              <p className="text-xs text-slate-400">
                {topology?.vpc.name} • {topology?.vpc.region} • IGW: {topology?.vpc.igw}
              </p>
            </div>
          </div>
          <button
            onClick={load}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Uppdatera topologi
          </button>
        </div>

        {topology && (
          <div className="bg-dot-grid space-y-5 rounded-xl border border-slate-800/90 bg-[#080d18] p-5">
            {/* Internet -> IGW Header */}
            <div className="flex flex-wrap items-center justify-center gap-3">
              <div className="flex items-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/12 px-4 py-2 text-xs font-semibold text-sky-200 shadow-lg shadow-sky-950/30">
                <Globe className="h-4 w-4 text-sky-400" />
                Internet (0.0.0.0/0)
              </div>
              <svg width="64" height="16" viewBox="0 0 64 16" className="hidden sm:block">
                <line
                  x1="2"
                  y1="8"
                  x2="58"
                  y2="8"
                  stroke="#38bdf8"
                  strokeWidth="2"
                  className="animate-flow-line"
                />
                <polygon points="56,4 63,8 56,12" fill="#38bdf8" />
              </svg>
              <div className="rounded-xl border border-indigo-500/40 bg-indigo-500/12 px-4 py-2 font-mono text-xs text-indigo-200 shadow-lg shadow-indigo-950/30">
                Internet Gateway ({topology.vpc.igw})
              </div>
            </div>

            {/* Animated Traffic Flow Connector SVG (IGW -> Security Groups) */}
            <div className="hidden md:block">
              <svg viewBox="0 0 900 44" className="h-11 w-full" preserveAspectRatio="none">
                {topology.security_groups.map((sg, idx) => {
                  const targetX = idx === 0 ? 150 : idx === 1 ? 450 : 750;
                  const isDanger = sg.risk === "CRITICAL";
                  return (
                    <g key={sg.id}>
                      <path
                        d={`M 450 2 C 450 22, ${targetX} 18, ${targetX} 42`}
                        fill="none"
                        stroke={isDanger ? "#fb7185" : "#34d399"}
                        strokeWidth={isDanger ? "2.4" : "1.8"}
                        strokeOpacity={isDanger ? "0.9" : "0.65"}
                        className={isDanger ? "animate-flow-danger" : "animate-flow-line"}
                      />
                      <circle cx={targetX} cy={41} r="3.5" fill={isDanger ? "#fb7185" : "#34d399"} />
                    </g>
                  );
                })}
                <circle cx="450" cy="3" r="4" fill="#818cf8" />
              </svg>
            </div>

            {/* Security Groups Layer */}
            <div>
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Security Groups (Ingress-filter)
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {topology.security_groups.map((sg) => (
                  <div
                    key={sg.id}
                    className={`rounded-lg border p-3 text-xs ${
                      sg.risk === "CRITICAL"
                        ? "border-rose-500/70 bg-rose-950/30 shadow-lg shadow-rose-950/30"
                        : "border-emerald-500/35 bg-slate-900/70"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 font-semibold text-white">
                        <Shield
                          className={`h-4 w-4 ${
                            sg.risk === "CRITICAL" ? "text-rose-400" : "text-emerald-400"
                          }`}
                        />
                        {sg.name}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                          sg.risk === "CRITICAL"
                            ? "bg-rose-500/30 text-rose-200"
                            : "bg-emerald-500/15 text-emerald-300"
                        }`}
                      >
                        {sg.risk}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-slate-500">{sg.id}</div>
                    <div className="mt-2 space-y-1 font-mono text-[11px]">
                      {sg.ingress.map((r, i) => (
                        <div
                          key={i}
                          className={`rounded px-2 py-0.5 ${
                            r.port === 22 && r.cidr === "0.0.0.0/0"
                              ? "bg-rose-500/25 text-rose-200 font-semibold"
                              : "bg-slate-950 text-slate-300"
                          }`}
                        >
                          TCP/{r.port} ← {r.cidr}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Subnets & EC2 Nodes */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {topology.subnets.map((sub) => (
                <div
                  key={sub.id}
                  className={`rounded-xl border border-dashed p-4 ${
                    sub.tier === "public"
                      ? "border-amber-500/40 bg-amber-950/10"
                      : "border-emerald-500/40 bg-emerald-950/10"
                  }`}
                >
                  <div className="mb-3 flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-white">{sub.name}</div>
                      <div className="font-mono text-[11px] text-slate-400">
                        {sub.cidr} • {sub.az}
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] uppercase ${
                        sub.tier === "public"
                          ? "bg-amber-500/20 text-amber-300"
                          : "bg-emerald-500/20 text-emerald-300"
                      }`}
                    >
                      {sub.tier} subnet
                    </span>
                  </div>

                  <div className="space-y-2">
                    {sub.instances.map((inst) => (
                      <div
                        key={inst.instance_id}
                        className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/90 p-3 text-xs"
                      >
                        <div className="flex items-center gap-2.5">
                          <Server
                            className={`h-4 w-4 ${
                              inst.state === "running" ? "text-emerald-400" : "text-slate-500"
                            }`}
                          />
                          <div>
                            <div className="font-semibold text-white">{inst.name}</div>
                            <div className="font-mono text-[11px] text-slate-400">
                              {inst.private_ip} {inst.public_ip ? `• Pub: ${inst.public_ip}` : ""}
                            </div>
                          </div>
                        </div>
                        <div className="text-right font-mono text-[10px]">
                          <div className="text-sky-300">{inst.instance_type}</div>
                          <div className="text-slate-500">
                            {inst.security_group_id ? topology.sg_map[inst.security_group_id] : ""}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Terraform Drift Detection */}
      <div className="panel-card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <GitCompare className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="text-base font-semibold text-white">Terraform State Drift Detection</h2>
              <p className="text-xs text-slate-400">
                Jämför önskat Terraform-läge (IaC) mot live AWS-resurser för att upptäcka manuella ClickOps-ändringar
              </p>
            </div>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-xs font-semibold ${
              drift?.in_sync
                ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/40"
                : "bg-amber-500/15 text-amber-300 border border-amber-500/40"
            }`}
          >
            {drift?.in_sync ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" /> IN SYNC (0 DRIFTS)
              </>
            ) : (
              <>
                <AlertTriangle className="h-3.5 w-3.5" /> {drift?.total_drifts} DRIFT(S) DETEKTERADE
              </>
            )}
          </span>
        </div>

        {drift?.in_sync ? (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-200">
            Alla resurser överensstämmer med Terraform state. Ingen konfigurationsdrift upptäckt.
          </div>
        ) : (
          <div className="space-y-3">
            {drift?.drifts.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-800 bg-slate-900/70 p-4 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-white">{item.resource}</span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-sky-300">
                      {item.attribute}
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                        item.severity === "CRITICAL"
                          ? "bg-rose-500/25 text-rose-200"
                          : "bg-amber-500/20 text-amber-200"
                      }`}
                    >
                      {item.severity}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-3 font-mono text-[11px]">
                    <span className="text-emerald-300">+ Terraform: {item.desired_tf}</span>
                    <span className="text-rose-300">- AWS Live: {item.actual_aws}</span>
                  </div>
                  <div className="text-[11px] text-slate-500">{item.detected_by}</div>
                </div>

                <button
                  onClick={() => handleQuickRemediate(item.remediation_rule_id, item.id)}
                  disabled={fixingId === item.id}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
                >
                  <Wrench className="h-3.5 w-3.5" />
                  {fixingId === item.id ? "Synkar..." : "Återställ till IaC"}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
