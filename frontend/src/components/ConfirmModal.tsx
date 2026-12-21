import React from "react";
import { AlertTriangle } from "lucide-react";
import { useI18n } from "../i18n/I18nContext";

interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  message,
  confirmLabel,
  danger = true,
  onConfirm,
  onCancel,
}) => {
  const { t } = useI18n();
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div className="panel-card w-full max-w-md space-y-4 p-6 text-xs">
        <div className="flex items-start gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              danger
                ? "bg-rose-500/15 text-rose-400 ring-1 ring-rose-500/30"
                : "bg-sky-500/15 text-sky-400 ring-1 ring-sky-500/30"
            }`}
          >
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">{title}</h3>
            <p className="mt-1.5 leading-relaxed text-slate-300">{message}</p>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            onClick={onCancel}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            {t("common.cancel")}
          </button>
          <button
            onClick={onConfirm}
            className={`rounded-lg px-4 py-2 font-semibold text-white transition ${
              danger
                ? "bg-rose-600 hover:bg-rose-500 shadow-lg shadow-rose-600/20"
                : "bg-sky-600 hover:bg-sky-500 shadow-lg shadow-sky-600/20"
            }`}
          >
            {confirmLabel || t("common.confirm")}
          </button>
        </div>
      </div>
    </div>
  );
};
