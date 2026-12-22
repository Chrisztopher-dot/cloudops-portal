import React, { useState } from "react";
import { Activity, ArrowRight, CheckCircle2, Compass, GitBranch, Layers, ShieldCheck, X } from "lucide-react";

type ModuleKey = "observability" | "topology" | "finops" | "iac" | "incidents" | "security" | "audit";

interface Props {
  open: boolean;
  onClose: () => void;
  onNavigate: (mod: ModuleKey) => void;
}

const TOUR_STEPS: {
  title: string;
  subtitle: string;
  module: ModuleKey;
  badge: string;
  icon: React.ComponentType<{ className?: string }>;
  highlights: string[];
}[] = [
  {
    title: "1. Live Observability, SLO & Chaos",
    subtitle: "Real-time WebSocket telemetry, 99.9% SLO Error Budget, and controlled Chaos Engineering.",
    module: "observability",
    badge: "SRE & Telemetry",
    icon: Activity,
    highlights: [
      "Watch live host CPU/RAM/Disk & WebSocket telemetry streaming every 2.5s.",
      "Trigger a Chaos latency spike or outage and watch the SLO Error Budget burn rate react live.",
      "Prometheus /metrics and W3C X-Trace-ID headers correlate every request.",
    ],
  },
  {
    title: "2. VPC Topology & Terraform Drift",
    subtitle: "Interactive AWS VPC diagram paired with automated ClickOps drift detection.",
    module: "topology",
    badge: "Networking & IaC",
    icon: GitBranch,
    highlights: [
      "Inspect public/private subnets, Internet Gateway, and live EC2 health pulses.",
      "Spot out-of-band console changes compared against desired Terraform state.",
    ],
  },
  {
    title: "3. Security Auditor & Auto-Remediation",
    subtitle: "Automated AWS posture checks with Dry-Run preview and 1-click remediation.",
    module: "security",
    badge: "DevSecOps",
    icon: ShieldCheck,
    highlights: [
      "Review radial Security Readiness Score and failing controls (open SSH, unencrypted EBS).",
      "Run Dry-Run or Apply Auto-Remediation and export Markdown, JSON, or PDF compliance reports.",
    ],
  },
  {
    title: "4. Self-Service IaC & Incident Runbooks",
    subtitle: "Generate production Terraform HCL bundles and execute 1-click SRE runbooks.",
    module: "incidents",
    badge: "Platform & ITSM",
    icon: Layers,
    highlights: [
      "Execute automated Runbook actions (Rolling Restart, Scale Replicas, Flush Cache) directly on incidents.",
      "Every action logs an immutable entry with X-Trace-ID correlation in the Audit Trail.",
    ],
  },
];

export const DemoTourModal: React.FC<Props> = ({ open, onClose, onNavigate }) => {
  const [stepIndex, setStepIndex] = useState(0);

  if (!open) return null;

  const current = TOUR_STEPS[stepIndex];
  const Icon = current.icon;
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  const goToStep = (idx: number) => {
    setStepIndex(idx);
    onNavigate(TOUR_STEPS[idx].module);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-sky-500/30 bg-[#0b1120] p-6 shadow-2xl shadow-sky-950/60">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400 ring-1 ring-sky-500/30">
              <Compass className="h-4 w-4" />
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-widest text-sky-400">
                30-Second Guided Demo Tour
              </div>
              <h2 className="text-base font-bold text-white">{current.title}</h2>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close tour"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-slate-300">{current.subtitle}</p>

        <div className="mt-4 rounded-xl border border-white/[0.06] bg-white/[0.025] p-4">
          <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold text-sky-300">
            <Icon className="h-4 w-4" />
            <span>{current.badge}</span>
          </div>
          <ul className="space-y-2 text-xs text-slate-300">
            {current.highlights.map((h) => (
              <li key={h} className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span>{h}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Step dots */}
        <div className="mt-5 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            {TOUR_STEPS.map((s, idx) => (
              <button
                key={s.title}
                onClick={() => goToStep(idx)}
                aria-label={`Step ${idx + 1}`}
                className={`h-2 rounded-full transition-all ${
                  idx === stepIndex ? "w-6 bg-sky-400" : "w-2 bg-slate-700 hover:bg-slate-500"
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {stepIndex > 0 && (
              <button
                onClick={() => goToStep(stepIndex - 1)}
                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
              >
                Back
              </button>
            )}
            <button
              onClick={() => {
                if (isLast) {
                  onNavigate(current.module);
                  onClose();
                } else {
                  goToStep(stepIndex + 1);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-sky-500 to-indigo-600 px-4 py-1.5 text-xs font-semibold text-white shadow-lg shadow-sky-500/20 hover:brightness-110"
            >
              {isLast ? "Explore Portal" : "Next Step"}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
