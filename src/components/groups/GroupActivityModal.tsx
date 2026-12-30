"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/ui/Toast";
import { useSwipeToClose, SheetHandle } from "@/components/ui/BottomSheet";
import {
  getGroupActivityAction,
  type GroupActivityItem,
  type GroupActivityType,
} from "@/lib/actions/activity";

interface GroupActivityModalProps {
  isOpen: boolean;
  onClose: () => void;
  onFocusPlace?: (placeId: string) => void;
  onOpenPoll?: (pollId: string) => void;
}

function formatRelativeTime(iso: string, locale: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60000));
  if (mins < 1) return locale === "en" ? "just now" : "ahora";
  if (mins < 60) return locale === "en" ? `${mins}m ago` : `hace ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return locale === "en" ? `${hours}h ago` : `hace ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 14) return locale === "en" ? `${days}d ago` : `hace ${days} d`;
  return new Date(iso).toLocaleDateString(locale === "en" ? "en-US" : "es-ES", {
    day: "numeric",
    month: "short",
  });
}

export function GroupActivityModal({
  isOpen,
  onClose,
  onFocusPlace,
  onOpenPoll,
}: GroupActivityModalProps) {
  const { t, locale } = useT();
  const { toast } = useToast();
  const sheet = useSwipeToClose(onClose, { disabled: !isOpen });

  const [items, setItems] = useState<GroupActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState<"all" | GroupActivityType>("all");

  const loadActivity = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getGroupActivityAction(40);
      if (res.error) {
        toast(res.error, { kind: "error" });
      } else {
        setItems(res.items);
      }
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (!isOpen) return;
    loadActivity();
  }, [isOpen, loadActivity]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const filteredItems = useMemo(
    () =>
      filterType === "all"
        ? items
        : items.filter((item) => item.type === filterType),
    [items, filterType]
  );

  if (!isOpen || typeof document === "undefined") return null;

  const modalContent = (
    <div
      style={sheet.backdropStyle}
      className="fixed inset-0 !mt-0 z-[1200] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-sm gm-backdrop-in text-left"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={sheet.sheetRef}
        style={sheet.sheetStyle}
        {...sheet.sheetHandlers}
        className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border-t sm:border border-slate-200/80 dark:border-slate-800 flex flex-col max-h-[95dvh] sm:max-h-[88dvh] overflow-hidden gm-modal-in"
      >
        <SheetHandle {...sheet.handleHandlers} />

        {/* Cabecera */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200/70 dark:border-amber-800/60 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-xl">notifications_active</span>
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-slate-100 tracking-tight truncate">
                {t("activity.title")}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {t("activity.subtitle")}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-[#f2f3ff] dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 flex items-center justify-center transition cursor-pointer shrink-0"
            aria-label={t("common.close")}
          >
            <span className="material-symbols-outlined text-lg leading-none">close</span>
          </button>
        </div>

        {/* Filtros de tipo */}
        <div className="px-5 sm:px-6 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto bg-[#f8f9ff]/70 dark:bg-slate-900/50 shrink-0">
          {(
            [
              { id: "all", label: t("activity.tab_all") },
              { id: "place", label: t("activity.tab_places") },
              { id: "comment", label: t("activity.tab_comments") },
              { id: "poll", label: t("activity.tab_polls") },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterType(tab.id)}
              className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition cursor-pointer ${
                filterType === tab.id
                  ? "bg-orange-600 text-white shadow-xs"
                  : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Timeline */}
        <div className="p-4 sm:p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-5 overflow-y-auto flex-1 space-y-2.5">
          {loading ? (
            <div className="py-12 text-center text-xs font-semibold text-slate-500">
              {t("common.loading")}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <div className="text-3xl">🫧</div>
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                {t("activity.empty_title")}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t("activity.empty_desc")}
              </p>
            </div>
          ) : (
            filteredItems.map((item) => {
              const icon =
                item.type === "place"
                  ? "add_location_alt"
                  : item.type === "comment"
                    ? "chat_bubble"
                    : "how_to_vote";
              const iconTone =
                item.type === "place"
                  ? "bg-orange-100 dark:bg-orange-950/60 text-orange-600 dark:text-orange-300"
                  : item.type === "comment"
                    ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                    : "bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300";

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    if (item.type === "poll" && item.pollId) {
                      onOpenPoll?.(item.pollId);
                    } else if (item.placeId) {
                      onFocusPlace?.(item.placeId);
                    }
                  }}
                  className="w-full text-left flex items-start gap-3 p-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-[#f8f9ff]/60 dark:bg-slate-900/60 hover:border-orange-300 dark:hover:border-orange-700 transition cursor-pointer"
                >
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${iconTone}`}
                  >
                    <span className="material-symbols-outlined text-base leading-none">
                      {icon}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-bold text-slate-700 dark:text-slate-200 truncate">
                        {item.actorName}
                        {item.actorUsername ? ` (@${item.actorUsername})` : ""}
                      </span>
                      <span className="shrink-0">
                        {formatRelativeTime(item.createdAt, locale)}
                      </span>
                    </div>

                    <p className="text-xs text-slate-700 dark:text-slate-200 leading-snug">
                      {item.type === "place" && (
                        <>
                          {t("activity.added_place")}{" "}
                          <strong className="text-slate-900 dark:text-white">
                            {item.placeName}
                          </strong>
                          {item.placeCity ? ` (${item.placeCity})` : ""}
                        </>
                      )}
                      {item.type === "comment" && (
                        <>
                          {t("activity.commented_on")}{" "}
                          <strong className="text-slate-900 dark:text-white">
                            {item.placeName}
                          </strong>
                        </>
                      )}
                      {item.type === "poll" && (
                        <>
                          {t("activity.created_poll")}{" "}
                          <strong className="text-indigo-700 dark:text-indigo-300">
                            «{item.pollTitle}»
                          </strong>
                        </>
                      )}
                    </p>

                    {item.preview && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 italic">
                        “{item.preview}”
                      </p>
                    )}

                    {item.groupName && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                        <span>{item.groupIcon || "🍻"}</span>
                        <span>{item.groupName}</span>
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
