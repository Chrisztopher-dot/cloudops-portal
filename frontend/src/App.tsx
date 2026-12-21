import React, { Suspense, lazy, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ChevronDown,
  CloudCog,
  DollarSign,
  ExternalLink,
  Flame,
  KeyRound,
  Layers,
  Menu,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  ScrollText,
  Search,
  ShieldCheck,
  Siren,
  UserCheck,
  X,
} from "lucide-react";
import { api, getAuthToken, setAuthToken } from "./api/client";
import { CommandPalette, type PaletteAction } from "./components/CommandPalette";
import { ExecutiveSummaryBar } from "./components/ExecutiveSummaryBar";
import { LanguageSwitcher } from "./components/LanguageSwitcher";
import { ModuleSkeleton } from "./components/Skeletons";
import { useToast } from "./components/ToastContext";
import { useI18n } from "./i18n/I18nContext";
import { LANGUAGES } from "./i18n/translations";
import type { AuthUser, ChaosState, HealthStatus, RoleType } from "./types";

// Code-split each module for faster initial page load
const ObservabilityView = lazy(() =>
  import("./components/ObservabilityView").then((m) => ({ default: m.ObservabilityView }))
);
const TopologyDriftView = lazy(() =>
  import("./components/TopologyDriftView").then((m) => ({ default: m.TopologyDriftView }))
);
const FinOpsView = lazy(() =>
  import("./components/FinOpsView").then((m) => ({ default: m.FinOpsView }))
);
const IacGeneratorView = lazy(() =>
  import("./components/IacGeneratorView").then((m) => ({ default: m.IacGeneratorView }))
);
const IncidentsView = lazy(() =>
  import("./components/IncidentsView").then((m) => ({ default: m.IncidentsView }))
);
const SecurityAuditorView = lazy(() =>
  import("./components/SecurityAuditorView").then((m) => ({ default: m.SecurityAuditorView }))
);
const AuditLogsView = lazy(() =>
  import("./components/AuditLogsView").then((m) => ({ default: m.AuditLogsView }))
);

type ModuleKey = "observability" | "topology" | "finops" | "iac" | "incidents" | "security" | "audit";

interface NavItem {
  key: ModuleKey;
  labelKey: string;
  shortKey: string;
  subtitleKey: string;
  groupKey: "nav.group.monitoring" | "nav.group.platform" | "nav.group.governance";
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  {
    key: "observability",
    labelKey: "nav.observability",
    shortKey: "nav.observability.short",
    subtitleKey: "nav.observability.sub",
    groupKey: "nav.group.monitoring",
    icon: Activity,
  },
  {
    key: "topology",
    labelKey: "nav.topology",
    shortKey: "nav.topology.short",
    subtitleKey: "nav.topology.sub",
    groupKey: "nav.group.monitoring",
    icon: Network,
  },
  {
    key: "finops",
    labelKey: "nav.finops",
    shortKey: "nav.finops.short",
    subtitleKey: "nav.finops.sub",
    groupKey: "nav.group.monitoring",
    icon: DollarSign,
  },
  {
    key: "iac",
    labelKey: "nav.iac",
    shortKey: "nav.iac.short",
    subtitleKey: "nav.iac.sub",
    groupKey: "nav.group.platform",
    icon: Layers,
  },
  {
    key: "incidents",
    labelKey: "nav.incidents",
    shortKey: "nav.incidents.short",
    subtitleKey: "nav.incidents.sub",
    groupKey: "nav.group.platform",
    icon: Siren,
  },
  {
    key: "security",
    labelKey: "nav.security",
    shortKey: "nav.security.short",
    subtitleKey: "nav.security.sub",
    groupKey: "nav.group.governance",
    icon: ShieldCheck,
  },
  {
    key: "audit",
    labelKey: "nav.audit",
    shortKey: "nav.audit.short",
    subtitleKey: "nav.audit.sub",
    groupKey: "nav.group.governance",
    icon: ScrollText,
  },
];

const NAV_GROUPS: NavItem["groupKey"][] = [
  "nav.group.monitoring",
  "nav.group.platform",
  "nav.group.governance",
];

const ROLE_BADGE: Record<RoleType, string> = {
  admin: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35",
  sre: "bg-sky-500/15 text-sky-300 border-sky-500/35",
  viewer: "bg-amber-500/15 text-amber-300 border-amber-500/35",
};

export default function App() {
  const [activeModule, setActiveModule] = useState<ModuleKey>("observability");
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [chaos, setChaos] = useState<ChaosState | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [showLogin, setShowLogin] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [awsRegion, setAwsRegion] = useState("eu-north-1");
  const [refreshSignal, setRefreshSignal] = useState(0);
  const isMac =
    typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
  const [loginEmail, setLoginEmail] = useState("admin@cloudops.se");
  const [loginPassword, setLoginPassword] = useState("cloudops");
  const [loginError, setLoginError] = useState<string | null>(null);
  const { addToast } = useToast();
  const { setLang, t } = useI18n();

  // Global Cmd+K / Ctrl+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const isDemoMode = health?.features?.demo_mode !== false;

  useEffect(() => {
    api
      .health()
      .then((h) => {
        setHealth(h);
        const demoEnabled = h.features?.demo_mode !== false;
        if (getAuthToken()) {
          api
            .getMe()
            .then((u) => {
              if (u) setUser(u);
              else if (demoEnabled) switchRole("admin", true);
              else setShowLogin(true);
            })
            .catch(() => {
              if (demoEnabled) switchRole("admin", true);
              else setShowLogin(true);
            });
        } else if (demoEnabled) {
          switchRole("admin", true);
        } else {
          setShowLogin(true);
        }
      })
      .catch(() => setHealth(null));
    api.getChaos().then(setChaos).catch(() => null);
  }, []);

  const switchRole = async (role: RoleType, silent = false) => {
    try {
      const resp = await api.demoSwitchRole(role);
      setAuthToken(resp.access_token);
      setUser(resp.user);
      if (!silent) {
        addToast("info", `RBAC-roll växlad till ${role.toUpperCase()}`, resp.user.email);
      }
    } catch {
      // ignore on boot
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    try {
      const resp = await api.login(loginEmail, loginPassword);
      setAuthToken(resp.access_token);
      setUser(resp.user);
      setShowLogin(false);
      addToast("success", "Inloggad via JWT", `${resp.user.full_name} (${resp.user.role})`);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : "Inloggning misslyckades");
    }
  };

  const paletteActions: PaletteAction[] = useMemo(
    () => [
      ...NAV_ITEMS.map((item) => ({
        id: `nav-${item.key}`,
        label: t(item.labelKey),
        category: "Navigation",
        hint: t(item.subtitleKey),
        onSelect: () => setActiveModule(item.key),
      })),
      ...LANGUAGES.map((opt) => ({
        id: `lang-${opt.code}`,
        label: `${opt.flag} ${opt.label}`,
        category: t("sidebar.language"),
        hint: `Switch interface language to ${opt.label}`,
        onSelect: () => {
          setLang(opt.code);
          addToast("info", `${opt.flag} ${opt.label}`, `${t("sidebar.language")}: ${opt.label}`);
        },
      })),
      {
        id: "act-probe",
        label: t("obs.runProbe"),
        category: "Action",
        onSelect: async () => {
          try {
            const res = await api.probeEndpoints();
            setRefreshSignal((s) => s + 1);
            addToast("success", "Live probe complete", `${res.probed} endpoints checked.`);
          } catch (err) {
            addToast("error", "Probe failed", err instanceof Error ? err.message : "");
          }
        },
      },
      {
        id: "act-scan",
        label: t("sec.runScan"),
        category: "Action",
        onSelect: async () => {
          try {
            const res = await api.getSecurityAudit(true);
            setRefreshSignal((s) => s + 1);
            setActiveModule("security");
            addToast("info", `Security Score: ${res.score}%`, `${res.summary.passed} passed, ${res.summary.failed} failed.`);
          } catch (err) {
            addToast("error", "Scan failed", err instanceof Error ? err.message : "");
          }
        },
      },
      {
        id: "act-webhook",
        label: t("obs.sendTestAlert"),
        category: "Action",
        onSelect: async () => {
          try {
            const res = await api.sendTestAlert();
            addToast("success", "Test alert sent", `${res.sent} webhook(s) notified.`);
          } catch (err) {
            addToast("error", "Test alert blocked", err instanceof Error ? err.message : "");
          }
        },
      },
      ...(["admin", "sre", "viewer"] as RoleType[]).map((role) => ({
        id: `role-${role}`,
        label: `RBAC → ${role.toUpperCase()}`,
        category: "RBAC",
        onSelect: () => switchRole(role),
      })),
    ],
    [addToast, setLang, t]
  );

  const currentNav = NAV_ITEMS.find((n) => n.key === activeModule) || NAV_ITEMS[0];
  const CurrentIcon = currentNav.icon;

  return (
    <div className="flex min-h-screen text-slate-100">
      {/* Sticky Collapsible Sidebar */}
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 flex-col overflow-y-auto border-r border-slate-800/70 bg-[#080d1a]/95 backdrop-blur-xl transition-all duration-200 lg:flex ${
          sidebarCollapsed ? "w-[74px]" : "w-[272px]"
        }`}
      >
        {/* Brand */}
        <div
          className={`flex items-center border-b border-slate-800/70 py-4 ${
            sidebarCollapsed ? "justify-center px-2" : "justify-between px-4"
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 via-sky-500 to-indigo-600 shadow-lg shadow-sky-500/25 ring-1 ring-white/15">
              <CloudCog className="h-5 w-5 text-white" />
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-bold tracking-tight text-white">CloudOps Portal</span>
                  <span className="rounded bg-sky-500/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-sky-300 ring-1 ring-sky-500/30">
                    PRO
                  </span>
                </div>
                <div className="font-mono text-[10px] uppercase tracking-widest text-slate-400">
                  Control Plane
                </div>
              </div>
            )}
          </div>
          {!sidebarCollapsed && (
            <button
              onClick={() => setSidebarCollapsed(true)}
              title="Fäll ihop sidomeny"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
        </div>

        {sidebarCollapsed && (
          <div className="flex justify-center border-b border-slate-800/70 py-2">
            <button
              onClick={() => setSidebarCollapsed(false)}
              title="Expandera sidomeny"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Grouped Navigation */}
        <nav className="flex-1 space-y-5 px-2.5 py-4">
          {NAV_GROUPS.map((groupKey) => (
            <div key={groupKey}>
              {!sidebarCollapsed && (
                <div className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                  {t(groupKey)}
                </div>
              )}
              <div className="space-y-0.5">
                {NAV_ITEMS.filter((item) => item.groupKey === groupKey).map((item) => {
                  const Icon = item.icon;
                  const active = activeModule === item.key;
                  const itemLabel = t(item.labelKey);
                  return (
                    <button
                      key={item.key}
                      title={sidebarCollapsed ? itemLabel : undefined}
                      onClick={() => setActiveModule(item.key)}
                      className={`group relative flex w-full items-center rounded-xl py-2.5 text-left text-xs font-medium transition-all ${
                        sidebarCollapsed ? "justify-center px-2" : "gap-3 px-3"
                      } ${
                        active
                          ? "bg-gradient-to-r from-sky-500/18 via-sky-500/10 to-transparent text-white shadow-sm ring-1 ring-sky-500/30"
                          : "text-slate-400 hover:bg-slate-800/50 hover:text-slate-100"
                      }`}
                    >
                      {active && (
                        <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.8)]" />
                      )}
                      <Icon
                        className={`h-4 w-4 shrink-0 transition-colors ${
                          active ? "text-sky-400" : "text-slate-500 group-hover:text-slate-300"
                        }`}
                      />
                      {!sidebarCollapsed && (
                        <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                          <span className="truncate">{itemLabel}</span>
                          {item.key === "observability" && (
                            <span className="flex items-center gap-1 rounded-full bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-emerald-300">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                              LIVE
                            </span>
                          )}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* RBAC Identity & System Status */}
        {!sidebarCollapsed && (
        <div className="space-y-3 border-t border-slate-800/70 p-3.5 text-[11px]">
          <div className="rounded-xl border border-slate-800/80 bg-slate-900/70 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-semibold text-slate-200">
                <UserCheck className="h-3.5 w-3.5 text-sky-400" />
                RBAC Session
              </span>
              {user && (
                <span className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${ROLE_BADGE[user.role]}`}>
                  {user.role}
                </span>
              )}
            </div>
            <div className="truncate font-mono text-[10px] text-slate-400">
              {user?.email || "Autentiserar..."}
            </div>
            {isDemoMode && (
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-950/90 p-1">
                {(["admin", "sre", "viewer"] as RoleType[]).map((r) => (
                  <button
                    key={r}
                    onClick={() => switchRole(r)}
                    className={`rounded-md py-1 font-mono text-[10px] uppercase transition ${
                      user?.role === r
                        ? "bg-sky-600 text-white font-semibold shadow-sm"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            )}
            <button
              onClick={() => setShowLogin(true)}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900 py-1.5 text-[10px] font-medium text-slate-300 transition hover:border-slate-600 hover:bg-slate-800 hover:text-white"
            >
              <KeyRound className="h-3 w-3 text-sky-400" />
              Logga in med lösenord
            </button>
          </div>

          <div className="rounded-xl border border-slate-800/80 bg-slate-900/50 px-3 py-2.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Control Plane</span>
              <span className="flex items-center gap-1.5 font-mono text-[10px] font-semibold text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]" />
                {health ? "HEALTHY" : "CONNECTING"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">AWS SDK</span>
              <span className="font-mono text-[10px] text-sky-300">
                {health?.mock_aws ? "MOCK_AWS" : "LIVE BOTO3"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Redis Cache</span>
              <span className="font-mono text-[10px] text-slate-300">
                {health?.redis_connected ? "CONNECTED" : "IN-MEMORY"}
              </span>
            </div>
          </div>
        </div>
        )}
      </aside>

      {/* Main Workspace */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Glassmorphic Top Header */}
        <header className="safe-top sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-slate-800/70 bg-[#080d1a]/85 px-3.5 py-3 backdrop-blur-xl sm:px-7 sm:py-3.5">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Öppna meny"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-800 bg-slate-900/90 text-slate-300 hover:border-sky-500/40 hover:text-white lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/12 text-sky-400 ring-1 ring-sky-500/25 sm:flex">
              <CurrentIcon className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-sm font-bold tracking-tight text-white sm:text-base">
                  {t(currentNav.labelKey)}
                </h1>
                {chaos?.active && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/50 bg-rose-500/20 px-2 py-0.5 font-mono text-[10px] font-semibold text-rose-200 animate-pulse">
                    <Flame className="h-3 w-3" />
                    CHAOS
                  </span>
                )}
              </div>
              <p className="hidden text-xs text-slate-400 md:block">{t(currentNav.subtitleKey)}</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 font-mono text-[11px] sm:gap-2">
            <LanguageSwitcher />
            <button
              onClick={() => setPaletteOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 text-slate-300 transition hover:border-sky-500/50 hover:text-white"
              title={`Command Palette (${isMac ? "⌘K" : "Ctrl+K"})`}
            >
              <Search className="h-3.5 w-3.5 text-sky-400" />
              <span className="hidden md:inline">{t("header.commands")}</span>
              <kbd className="hidden rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400 sm:inline">
                {isMac ? "⌘K" : "Ctrl+K"}
              </kbd>
            </button>

            <div className="relative hidden h-9 items-center rounded-lg border border-slate-700/80 bg-slate-900/90 text-sky-300 transition hover:border-sky-500/50 sm:inline-flex">
              <select
                aria-label="Välj AWS-region"
                value={awsRegion}
                onChange={(e) => {
                  setAwsRegion(e.target.value);
                  addToast("info", `AWS Region: ${e.target.value}`, "Hämtar EC2 & CloudWatch-data...");
                }}
                className="appearance-none cursor-pointer bg-transparent py-1.5 pl-2.5 pr-7 font-mono text-[11px] font-medium focus:outline-none"
              >
                <option value="eu-north-1" className="bg-slate-950 text-sky-300">eu-north-1</option>
                <option value="eu-west-1" className="bg-slate-950 text-sky-300">eu-west-1</option>
                <option value="eu-central-1" className="bg-slate-950 text-sky-300">eu-central-1</option>
                <option value="us-east-1" className="bg-slate-950 text-sky-300">us-east-1</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 opacity-70" />
            </div>

            {user && isDemoMode && (
              <div className={`relative inline-flex h-9 items-center rounded-lg border bg-slate-950/90 transition hover:brightness-110 ${ROLE_BADGE[user.role]}`}>
                <select
                  aria-label="Växla RBAC-roll"
                  value={user.role}
                  onChange={(e) => switchRole(e.target.value as RoleType)}
                  className="appearance-none cursor-pointer bg-transparent py-1.5 pl-2.5 pr-7 text-[11px] font-semibold uppercase leading-tight focus:outline-none"
                >
                  <option value="admin" className="bg-slate-950 text-emerald-300">ADMIN</option>
                  <option value="sre" className="bg-slate-950 text-sky-300">SRE</option>
                  <option value="viewer" className="bg-slate-950 text-amber-300">VIEWER</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 opacity-75" />
              </div>
            )}
            {user && !isDemoMode && (
              <span className={`inline-flex h-9 items-center rounded-lg border px-2.5 text-[11px] font-semibold uppercase ${ROLE_BADGE[user.role]}`}>
                {user.role}
              </span>
            )}
            <a
              href="/metrics"
              target="_blank"
              rel="noreferrer"
              className="hidden h-9 items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-3 text-slate-300 transition hover:border-sky-500/50 hover:bg-slate-800 hover:text-sky-300 sm:inline-flex"
            >
              <span>/metrics</span>
              <ExternalLink className="h-3 w-3 opacity-70" />
            </a>
          </div>
        </header>

        {/* Tablet Nav Strip (md to lg) */}
        <div className="hidden flex-wrap gap-1.5 border-b border-slate-800/70 bg-[#080d1a]/90 px-4 py-2.5 md:flex lg:hidden">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeModule === item.key;
            return (
              <button
                key={item.key}
                onClick={() => setActiveModule(item.key)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                  active
                    ? "bg-sky-500/18 text-sky-200 ring-1 ring-sky-500/35"
                    : "text-slate-400 hover:bg-slate-800/70 hover:text-slate-200"
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${active ? "text-sky-400" : "text-slate-500"}`} />
                {t(item.shortKey)}
              </button>
            );
          })}
        </div>

        {/* Active Chaos Banner */}
        {chaos?.active && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-500/40 bg-gradient-to-r from-rose-950/80 via-rose-900/40 to-rose-950/80 px-6 py-2.5 text-xs text-rose-100">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-rose-400" />
              <span>
                <strong>Chaos Engineering aktivt:</strong> {chaos.reason} (+{chaos.latency_ms} ms)
              </span>
            </div>
            <button
              onClick={() => setActiveModule("observability")}
              className="rounded-md bg-rose-500/25 px-2.5 py-1 font-semibold text-rose-100 hover:bg-rose-500/40"
            >
              Hantera i Observability
            </button>
          </div>
        )}

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-3.5 pt-4 pb-24 sm:px-6 md:p-7">
          <ExecutiveSummaryBar onNavigate={setActiveModule} refreshSignal={refreshSignal} />
          <Suspense fallback={<ModuleSkeleton />}>
            <div key={activeModule} className="animate-module-enter">
              {activeModule === "observability" && (
                <ObservabilityView onChaosChange={setChaos} userRole={user?.role} awsRegion={awsRegion} />
              )}
              {activeModule === "topology" && <TopologyDriftView userRole={user?.role} />}
              {activeModule === "finops" && <FinOpsView />}
              {activeModule === "iac" && <IacGeneratorView />}
              {activeModule === "incidents" && <IncidentsView />}
              {activeModule === "security" && <SecurityAuditorView userRole={user?.role} />}
              {activeModule === "audit" && <AuditLogsView />}
            </div>
          </Suspense>
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (<md) */}
      <nav
        aria-label="Mobilnavigering"
        className="safe-bottom fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-slate-800/90 bg-[#080d1a]/95 px-1 py-1.5 backdrop-blur-xl md:hidden"
      >
        {(["observability", "topology", "finops", "incidents", "security"] as ModuleKey[]).map((key) => {
          const item = NAV_ITEMS.find((n) => n.key === key)!;
          const Icon = item.icon;
          const active = activeModule === key;
          return (
            <button
              key={key}
              onClick={() => setActiveModule(key)}
              className={`flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[10px] font-medium transition ${
                active ? "text-sky-400" : "text-slate-400"
              }`}
            >
              <Icon className={`h-4 w-4 ${active ? "text-sky-400" : "text-slate-500"}`} />
              <span className="truncate max-w-[64px]">{t(item.shortKey)}</span>
            </button>
          );
        })}
      </nav>

      {/* Mobile / Tablet Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 flex bg-black/70 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="safe-top safe-bottom flex h-full w-72 max-w-[85vw] flex-col overflow-y-auto border-r border-slate-800 bg-[#080d1a] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-indigo-600">
                  <CloudCog className="h-5 w-5 text-white" />
                </div>
                <div>
                  <div className="text-sm font-bold text-white">CloudOps Portal</div>
                  <div className="font-mono text-[10px] text-sky-400">Control Plane</div>
                </div>
              </div>
              <button
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Stäng meny"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-5 p-3">
              {NAV_GROUPS.map((groupKey) => (
                <div key={groupKey}>
                  <div className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                    {t(groupKey)}
                  </div>
                  <div className="space-y-1">
                    {NAV_ITEMS.filter((item) => item.groupKey === groupKey).map((item) => {
                      const Icon = item.icon;
                      const active = activeModule === item.key;
                      return (
                        <button
                          key={item.key}
                          onClick={() => {
                            setActiveModule(item.key);
                            setMobileMenuOpen(false);
                          }}
                          className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-medium ${
                            active
                              ? "bg-sky-500/18 text-white ring-1 ring-sky-500/35"
                              : "text-slate-300 hover:bg-slate-800/60"
                          }`}
                        >
                          <Icon className={`h-4 w-4 ${active ? "text-sky-400" : "text-slate-500"}`} />
                          <span>{t(item.labelKey)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-slate-800 p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between text-slate-400">
                <span>RBAC-roll</span>
                <span className="font-mono uppercase text-sky-300">{user?.role}</span>
              </div>
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShowLogin(true);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 py-2 font-medium text-slate-200"
              >
                <KeyRound className="h-3.5 w-3.5 text-sky-400" />
                Logga in med lösenord
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Command Palette (Cmd+K) */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        actions={paletteActions}
      />

      {/* Login Modal */}
      {showLogin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
          <form onSubmit={handleLogin} className="panel-card w-full max-w-sm space-y-4 p-6 text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
                  <KeyRound className="h-4 w-4" />
                </div>
                <h3 className="text-base font-bold text-white">JWT Inloggning (RBAC)</h3>
              </div>
              <button type="button" onClick={() => setShowLogin(false)} className="text-slate-400 hover:text-white">
                ✕
              </button>
            </div>
            {isDemoMode ? (
              <p className="leading-relaxed text-slate-400">
                Demo-konton (lösenord: <code className="rounded bg-slate-800 px-1.5 py-0.5 text-sky-300">cloudops</code>):{" "}
                <code className="text-slate-300">admin@cloudops.se</code>,{" "}
                <code className="text-slate-300">sre@cloudops.se</code>,{" "}
                <code className="text-slate-300">viewer@cloudops.se</code>
              </p>
            ) : (
              <p className="leading-relaxed text-slate-400">
                Produktionsläge aktivt. Autentisera med ditt tilldelade administratörskonto för att få åtkomst.
              </p>
            )}
            {loginError && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/15 p-2.5 text-rose-200">{loginError}</div>
            )}
            <div>
              <label className="mb-1 block font-medium text-slate-300">E-post</label>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-white focus:border-sky-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-300">Lösenord</label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-white focus:border-sky-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 py-2.5 font-semibold text-white shadow-lg shadow-sky-500/20 transition hover:brightness-110"
            >
              Logga in & hämta JWT
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
