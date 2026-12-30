"use client";

import { useEffect, useMemo } from "react";
import { generateQrMatrix } from "@/lib/qr";
import { useT } from "@/lib/i18n/client";
import { copyText } from "@/lib/clipboard";
import { useToast } from "@/components/ui/Toast";
import { useSwipeToClose, SheetHandle } from "@/components/ui/BottomSheet";

interface InviteQrModalProps {
  isOpen: boolean;
  onClose: () => void;
  url: string;
  title?: string;
}

export function InviteQrModal({ isOpen, onClose, url, title }: InviteQrModalProps) {
  const { t } = useT();
  const { toast } = useToast();
  const sheet = useSwipeToClose(onClose, { disabled: !isOpen });

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const matrix = useMemo(() => (isOpen && url ? generateQrMatrix(url) : null), [isOpen, url]);

  if (!isOpen) return null;

  const size = matrix ? matrix.length : 0;
  const quiet = 4;
  const total = size + quiet * 2;

  return (
    <div
      style={sheet.backdropStyle}
      className="fixed inset-0 !mt-0 z-[1200] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/70 backdrop-blur-sm gm-backdrop-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={sheet.sheetRef}
        style={sheet.sheetStyle}
        {...sheet.sheetHandlers}
        className="w-full sm:max-w-xs rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 shadow-2xl p-5 pt-2 sm:pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-5 space-y-4 text-center gm-slide-up sm:gm-modal-in"
      >
        <SheetHandle {...sheet.handleHandlers} />
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 truncate">
            {title || t("groups.qr_title")}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
            className="w-8 h-8 rounded-full bg-[#f2f3ff] dark:bg-slate-800 text-slate-500 flex items-center justify-center cursor-pointer"
          >
            <span className="material-symbols-outlined text-base leading-none">close</span>
          </button>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 leading-snug">
          {t("groups.qr_hint")}
        </p>

        {matrix ? (
          <div className="mx-auto w-52 h-52 p-2.5 rounded-2xl bg-white border border-slate-200 shadow-xs flex items-center justify-center">
            <svg
              viewBox={`0 0 ${total} ${total}`}
              className="w-full h-full"
              shapeRendering="crispEdges"
              role="img"
              aria-label={t("groups.qr_title")}
            >
              <rect width={total} height={total} fill="#ffffff" />
              {matrix.map((row, r) =>
                row.map((dark, c) =>
                  dark ? (
                    <rect
                      key={`${r}-${c}`}
                      x={c + quiet}
                      y={r + quiet}
                      width={1}
                      height={1}
                      fill="#0f172a"
                    />
                  ) : null
                )
              )}
            </svg>
          </div>
        ) : (
          <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-600 dark:text-rose-300 font-semibold">
            {t("groups.qr_too_long")}
          </div>
        )}

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={async () => {
              const ok = await copyText(url);
              if (ok) toast(t("groups.copied_btn"), { kind: "success" });
            }}
            className="flex-1 py-2.5 px-3 rounded-full bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold transition cursor-pointer inline-flex items-center justify-center gap-1.5"
          >
            <span className="material-symbols-outlined text-sm leading-none">content_copy</span>
            <span>{t("groups.copy_btn")}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
