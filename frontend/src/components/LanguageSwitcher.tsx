import React, { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { useI18n } from "../i18n/I18nContext";
import { LANGUAGES } from "../i18n/translations";

export const LanguageSwitcher: React.FC = () => {
  const { lang, currentLanguage, setLang, t } = useI18n();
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
        aria-label={t("sidebar.language")}
        aria-expanded={open}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 text-xs font-medium text-slate-200 transition hover:border-sky-500/50 hover:text-white"
        title={`${t("sidebar.language")}: ${currentLanguage.label}`}
      >
        <span className="text-base leading-none" role="img" aria-label={currentLanguage.label}>
          {currentLanguage.flag}
        </span>
        <span className="hidden font-mono text-[11px] font-semibold sm:inline">
          {currentLanguage.short}
        </span>
        <ChevronDown className={`h-3.5 w-3.5 opacity-70 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="panel-card absolute right-0 z-50 mt-1.5 w-44 overflow-hidden border-slate-700/80 p-1.5 shadow-2xl">
          <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            {t("sidebar.language")}
          </div>
          {LANGUAGES.map((opt) => {
            const active = opt.code === lang;
            return (
              <button
                key={opt.code}
                type="button"
                onClick={() => {
                  setLang(opt.code);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition ${
                  active
                    ? "bg-sky-500/18 font-semibold text-white ring-1 ring-sky-500/35"
                    : "text-slate-300 hover:bg-slate-800/70 hover:text-white"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <span className="text-base leading-none">{opt.flag}</span>
                  <span>{opt.label}</span>
                </span>
                {active && <Check className="h-3.5 w-3.5 text-sky-400" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
