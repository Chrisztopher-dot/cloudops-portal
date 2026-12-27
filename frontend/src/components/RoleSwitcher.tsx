import React, { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import type { RoleType } from "../types";

interface Props {
  role: RoleType;
  badgeClass: string;
  onChange: (role: RoleType) => void;
}

const ROLES: { value: RoleType; label: string; hint: string; dot: string }[] = [
  { value: "admin", label: "ADMIN", hint: "Full platform control", dot: "bg-emerald-400" },
  { value: "sre", label: "SRE", hint: "Ops, Chaos & Runbooks", dot: "bg-sky-400" },
  { value: "viewer", label: "VIEWER", hint: "Read-only observer", dot: "bg-amber-400" },
];

export const RoleSwitcher: React.FC<Props> = ({ role, badgeClass, onChange }) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Switch RBAC role"
        aria-expanded={open}
        className={`inline-flex h-9 items-center gap-1.5 rounded-lg border bg-slate-950/90 px-2.5 text-[11px] font-semibold uppercase tracking-wide transition hover:brightness-110 ${badgeClass}`}
      >
        <span>{role.toUpperCase()}</span>
        <ChevronDown className={`h-3.5 w-3.5 opacity-75 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="panel-card absolute right-0 z-50 mt-1.5 w-48 overflow-hidden border-slate-700/80 p-1.5 shadow-2xl">
          <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            RBAC Role
          </div>
          {ROLES.map((opt) => {
            const active = opt.value === role;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition ${
                  active
                    ? "bg-sky-500/18 font-semibold text-white ring-1 ring-sky-500/35"
                    : "text-slate-300 hover:bg-slate-800/70 hover:text-white"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <span className={`h-2 w-2 rounded-full ${opt.dot}`} />
                  <span>
                    <span className="block font-mono text-[11px] font-semibold">{opt.label}</span>
                    <span className="block font-sans text-[10px] font-normal text-slate-400">{opt.hint}</span>
                  </span>
                </span>
                {active && <Check className="h-3.5 w-3.5 shrink-0 text-sky-400" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
