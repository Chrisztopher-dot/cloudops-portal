import React, { useEffect, useState } from "react";
import { Check, Code2, Copy, Download, FileCode, Layers, ShieldCheck, Sparkles } from "lucide-react";
import { api } from "../api/client";
import { useI18n } from "../i18n/I18nContext";
import type { IaCBlueprintRequest, IaCBlueprintResponse } from "../types";

const DEFAULT_REQ: IaCBlueprintRequest = {
  project_name: "cloudops-core",
  environment: "Prod",
  aws_region: "eu-north-1",
  instance_type: "m6i.large",
  vpc_layout: "Multi-AZ",
  vpc_cidr: "10.20.0.0/16",
  backup_policy: "Daily",
  backup_retention_days: 14,
  strict_ssh_cidr: "203.0.113.10/32",
  enable_https_only: true,
  enable_kms_encryption: true,
  enable_waf: true,
  enable_flow_logs: true,
  enable_imdsv2: true,
};

const HCL_KEYWORDS = new Set([
  "terraform",
  "required_providers",
  "provider",
  "resource",
  "data",
  "variable",
  "output",
  "module",
  "locals",
  "default_tags",
  "ingress",
  "egress",
  "rule",
  "lifecycle",
  "metadata_options",
  "root_block_device",
  "filter",
  "statement",
  "default_action",
  "override_action",
  "managed_rule_group_statement",
  "visibility_config",
]);

function renderHclLine(line: string): React.ReactNode {
  const trimmed = line.trimStart();
  if (trimmed.startsWith("#")) {
    return <span className="italic text-slate-500">{line}</span>;
  }

  // Split preserving strings, comments, words, and symbols
  const tokens = line.split(/("(?:[^"\\]|\\.)*"|\b(?:true|false|null|\d+)\b|\bvar\.[a-zA-Z0-9_]+\b|\b[a-zA-Z_][a-zA-Z0-9_]*\b)/g);

  return tokens.map((tok, i) => {
    if (!tok) return null;
    if (tok.startsWith('"') && tok.endsWith('"')) {
      return (
        <span key={i} className="text-emerald-300">
          {tok}
        </span>
      );
    }
    if (tok === "true" || tok === "false" || tok === "null" || /^\d+$/.test(tok)) {
      return (
        <span key={i} className="text-amber-300">
          {tok}
        </span>
      );
    }
    if (tok.startsWith("var.")) {
      return (
        <span key={i} className="text-cyan-300">
          {tok}
        </span>
      );
    }
    if (HCL_KEYWORDS.has(tok)) {
      return (
        <span key={i} className="font-semibold text-violet-400">
          {tok}
        </span>
      );
    }
    // Attribute key followed by '='
    const nextTok = tokens[i + 1] || "";
    if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(tok) && nextTok.trimStart().startsWith("=")) {
      return (
        <span key={i} className="text-sky-300">
          {tok}
        </span>
      );
    }
    return <span key={i}>{tok}</span>;
  });
}

export const IacGeneratorView: React.FC = () => {
  const [form, setForm] = useState<IaCBlueprintRequest>(DEFAULT_REQ);
  const [result, setResult] = useState<IaCBlueprintResponse | null>(null);
  const [activeTab, setActiveTab] = useState<string>("main.tf");
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { t } = useI18n();

  const generate = async (payload: IaCBlueprintRequest) => {
    setLoading(true);
    setError(null);
    try {
      const resp = await api.generateIaC(payload);
      setResult(resp);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kunde inte generera Terraform-kod");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    generate(DEFAULT_REQ);
  }, []);

  const handleCopy = async () => {
    if (!result) return;
    await navigator.clipboard.writeText(result.files[activeTab] || "");
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadSingle = () => {
    if (!result) return;
    const blob = new Blob([result.files[activeTab] || ""], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = activeTab;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadZip = async () => {
    try {
      const blob = await api.downloadIaCZip(form);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${form.project_name}-${form.environment.toLowerCase()}-terraform.zip`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ZIP-nedladdning misslyckades");
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Configuration Form */}
      <div className="panel-card p-5 xl:col-span-5">
        <div className="mb-4 flex items-center gap-2">
          <Layers className="h-5 w-5 text-sky-400" />
          <div>
            <h2 className="text-base font-semibold text-white">{t("iac.title")}</h2>
            <p className="text-xs text-slate-400">{t("iac.sub")}</p>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            generate(form);
          }}
          className="space-y-4 text-xs"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-slate-300">Projektnamn</label>
              <input
                value={form.project_name}
                onChange={(e) => setForm({ ...form, project_name: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-slate-300">AWS Region</label>
              <select
                value={form.aws_region}
                onChange={(e) => setForm({ ...form, aws_region: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              >
                <option value="eu-north-1">eu-north-1 (Stockholm)</option>
                <option value="eu-west-1">eu-west-1 (Irland)</option>
                <option value="eu-central-1">eu-central-1 (Frankfurt)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-slate-300">Miljö</label>
            <div className="grid grid-cols-3 gap-2">
              {(["Dev", "Staging", "Prod"] as const).map((env) => (
                <button
                  key={env}
                  type="button"
                  onClick={() => setForm({ ...form, environment: env })}
                  className={`rounded-lg border px-3 py-2 font-semibold transition ${
                    form.environment === env
                      ? "border-sky-400 bg-sky-500/20 text-sky-200"
                      : "border-slate-700 bg-slate-900 text-slate-400 hover:border-slate-600"
                  }`}
                >
                  {env}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-slate-300">EC2-instanstyp</label>
              <select
                value={form.instance_type}
                onChange={(e) => setForm({ ...form, instance_type: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-white"
              >
                <option value="t3.micro">t3.micro (2 vCPU, 1 GB)</option>
                <option value="t3.small">t3.small (2 vCPU, 2 GB)</option>
                <option value="t3.medium">t3.medium (2 vCPU, 4 GB)</option>
                <option value="m6i.large">m6i.large (2 vCPU, 8 GB)</option>
                <option value="c6i.xlarge">c6i.xlarge (4 vCPU, 8 GB)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-slate-300">VPC-layout</label>
              <select
                value={form.vpc_layout}
                onChange={(e) =>
                  setForm({ ...form, vpc_layout: e.target.value as "Single-AZ" | "Multi-AZ" })
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              >
                <option value="Single-AZ">Single-AZ (Kostnadsoptimerad)</option>
                <option value="Multi-AZ">Multi-AZ (Hög tillgänglighet)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-slate-300">Backup-policy (AWS Backup)</label>
              <select
                value={form.backup_policy}
                onChange={(e) =>
                  setForm({
                    ...form,
                    backup_policy: e.target.value as IaCBlueprintRequest["backup_policy"],
                  })
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              >
                <option value="Daily">Dagliga snapshots</option>
                <option value="Hourly">Varje timme</option>
                <option value="Weekly">Veckovis</option>
                <option value="None">Ingen backup</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-slate-300">Retention (dagar)</label>
              <input
                type="number"
                min={1}
                max={365}
                value={form.backup_retention_days}
                onChange={(e) => setForm({ ...form, backup_retention_days: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-slate-300">VPC CIDR</label>
              <input
                value={form.vpc_cidr}
                onChange={(e) => setForm({ ...form, vpc_cidr: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-slate-300">Tillåten SSH Admin-CIDR</label>
              <input
                value={form.strict_ssh_cidr}
                onChange={(e) => setForm({ ...form, strict_ssh_cidr: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-white"
              />
            </div>
          </div>

          <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-900/70 p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Nätverks- & Härdningskontroller
            </div>
            {[
              { key: "enable_kms_encryption", label: "KMS-krypterade GP3 EBS-volymer & Backups" },
              { key: "enable_waf", label: "AWS WAFv2 med OWASP CommonRuleSet" },
              { key: "enable_flow_logs", label: "VPC Flow Logs till CloudWatch" },
              { key: "enable_imdsv2", label: "Påtvinga IMDSv2 (skydd mot SSRF)" },
              { key: "enable_https_only", label: "Endast HTTPS (port 443) publikt" },
            ].map((item) => (
              <label key={item.key} className="flex cursor-pointer items-center gap-2.5 text-slate-200">
                <input
                  type="checkbox"
                  checked={Boolean(form[item.key as keyof IaCBlueprintRequest])}
                  onChange={(e) => setForm({ ...form, [item.key]: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-600 bg-slate-950 accent-sky-500"
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            {loading ? t("iac.generating") : t("iac.generate")}
          </button>
        </form>

        {result && (
          <div className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-emerald-300">Uppskattad månadskostnad</span>
              <span className="font-mono text-base font-bold text-white">
                ${result.estimated_monthly_usd} / mån
              </span>
            </div>
            <p className="mt-1 text-slate-300">{result.architecture_summary}</p>
            <ul className="mt-2 space-y-1 text-[11px] text-emerald-200/90">
              {result.security_highlights.map((h) => (
                <li key={h} className="flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span>{h}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Code Viewer */}
      <div className="panel-card flex flex-col overflow-hidden xl:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/90 px-4 py-3">
          <div className="flex items-center gap-1.5">
            {["main.tf", "security.tf", "variables.tf"].map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-mono text-xs font-medium transition ${
                  activeTab === tab
                    ? "bg-sky-500/20 text-sky-300 border border-sky-500/40"
                    : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                }`}
              >
                <FileCode className="h-3.5 w-3.5" />
                {tab}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? t("iac.copied") : t("iac.copy")}
            </button>
            <button
              onClick={handleDownloadSingle}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
            >
              <Code2 className="h-3.5 w-3.5" />
              .tf
            </button>
            <button
              onClick={handleDownloadZip}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              <Download className="h-3.5 w-3.5" />
              {t("iac.downloadZip")}
            </button>
          </div>
        </div>

        {error && (
          <div className="m-4 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
            {error}
          </div>
        )}

        <div className="max-h-[55vh] flex-1 overflow-auto bg-[#070b14] p-4 font-mono text-xs leading-relaxed text-slate-200 xl:max-h-none">
          {(result?.files[activeTab] || "# Laddar Terraform-kod...").split("\n").map((line, idx) => (
            <div key={idx} className="flex hover:bg-slate-800/35">
              <span className="mr-4 inline-block w-8 shrink-0 select-none text-right text-[11px] text-slate-600 tabular-nums">
                {idx + 1}
              </span>
              <span className="whitespace-pre">{renderHclLine(line)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
