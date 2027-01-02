"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  icon?: string;
  tone?: "danger" | "warning";
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  isOpen,
  title,
  message,
  confirmLabel,
  cancelLabel,
  icon = "delete_forever",
  tone = "danger",
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onCancel]);

  if (!isOpen || typeof document === "undefined") return null;

  const isWarning = tone === "warning";

  return createPortal(
    <div
      className="fixed inset-0 z-[1400] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs gm-backdrop-in"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4 gm-modal-in text-left">
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 ${
              isWarning
                ? "bg-amber-50 dark:bg-amber-950/50 border-amber-200/70 dark:border-amber-900/50 text-amber-600 dark:text-amber-400"
                : "bg-rose-50 dark:bg-rose-950/50 border-rose-200/70 dark:border-rose-900/50 text-rose-600 dark:text-rose-400"
            }`}
          >
            <span className="material-symbols-outlined text-xl leading-none">{icon}</span>
          </div>
          <div className="space-y-1 min-w-0">
            <h4 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">{title}</h4>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{message}</p>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 rounded-full text-white text-xs font-bold transition cursor-pointer ${
              isWarning
                ? "bg-amber-600 hover:bg-amber-700"
                : "bg-rose-600 hover:bg-rose-700"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
