"use client";

import { useEffect, useMemo, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/ui/Toast";
import { useSwipeToClose, SheetHandle } from "@/components/ui/BottomSheet";
import { getRelativeQuickNoteDate, parseQuickNoteForForm } from "@/lib/quick-notes-utils";
import {
  getAiStatusAction,
  parseQuickNoteWithAiAction,
  type ParsedQuickNoteAiSuggestion,
} from "@/lib/actions/ai";
import {
  createQuickNoteAction,
  deleteQuickNoteAction,
  updateQuickNoteAction,
  type QuickPlaceNoteItem,
} from "@/lib/actions/quick-notes";

interface QuickNotesModalProps {
  notes: QuickPlaceNoteItem[];
  groupId?: string | null;
  onClose: () => void;
  onNotesChange: (next: QuickPlaceNoteItem[]) => void;
  onCompleteNote: (note: QuickPlaceNoteItem, aiSuggestion?: ParsedQuickNoteAiSuggestion) => void;
}

function normalizeForSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function parseBulkQuickNoteLines(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").trim())
    .filter((line) => line.length > 0)
    .map((line) => line.slice(0, 500));
}

export function QuickNotesModal({
  notes,
  groupId,
  onClose,
  onNotesChange,
  onCompleteNote,
}: QuickNotesModalProps) {
  const { t } = useT();
  const { toast } = useToast();
  const [newText, setNewText] = useState("");
  const [bulkMode, setBulkMode] = useState(false);
  const [savingNew, setSavingNew] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [onlyStale, setOnlyStale] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [aiEnabled, setAiEnabled] = useState(false);
  const [aiBusyId, setAiBusyId] = useState<string | null>(null);
  const sheet = useSwipeToClose(onClose);

  useEffect(() => {
    let active = true;
    getAiStatusAction()
      .then((status) => {
        if (active) setAiEnabled(status.enabled);
      })
      .catch(() => {
        if (active) setAiEnabled(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleCompleteWithAi(note: QuickPlaceNoteItem) {
    if (aiBusyId) return;
    setAiBusyId(note.id);
    const res = await parseQuickNoteWithAiAction(note.text);
    setAiBusyId(null);
    if (res.error || !res.suggestion) {
      toast(res.error || t("quick_notes.ai_error"), { kind: "error" });
      return;
    }
    onCompleteNote(note, res.suggestion);
  }

  const notesWithMeta = useMemo(
    () =>
      notes.map((note) => {
        const rel = getRelativeQuickNoteDate(note.createdAt);
        const isStale = rel.kind === "days" && (rel.days ?? 0) >= 7;
        return { note, rel, isStale };
      }),
    [notes]
  );

  const staleCount = useMemo(
    () => notesWithMeta.filter((item) => item.isStale).length,
    [notesWithMeta]
  );

  const filteredNotes = useMemo(() => {
    const q = normalizeForSearch(searchQuery.trim());
    return notesWithMeta.filter(({ note, isStale }) => {
      if (onlyStale && !isStale) return false;
      if (!q) return true;
      return normalizeForSearch(note.text).includes(q);
    });
  }, [notesWithMeta, onlyStale, searchQuery]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (savingNew) return;

    if (bulkMode) {
      const lines = parseBulkQuickNoteLines(newText);
      if (lines.length === 0) return;
      setSavingNew(true);
      const created: QuickPlaceNoteItem[] = [];
      let failed = 0;
      for (const line of lines) {
        const res = await createQuickNoteAction(line, groupId);
        if (res.note) {
          created.push(res.note);
        } else {
          failed += 1;
        }
      }
      setSavingNew(false);
      if (created.length > 0) {
        onNotesChange([...created.reverse(), ...notes]);
        setNewText("");
        setBulkMode(false);
        toast(t("quick_notes.bulk_saved_toast", { count: created.length }), { kind: "success" });
      }
      if (failed > 0) {
        toast(t("quick_notes.error_save"), { kind: "error" });
      }
      return;
    }

    const clean = newText.trim();
    if (!clean) return;
    setSavingNew(true);
    const res = await createQuickNoteAction(clean, groupId);
    setSavingNew(false);
    if (res.error || !res.note) {
      toast(res.error || t("quick_notes.error_save"), { kind: "error" });
      return;
    }
    onNotesChange([res.note, ...notes]);
    setNewText("");
    toast(t("quick_notes.saved_toast"), { kind: "success" });
  }

  async function handleSaveEdit(id: string) {
    const clean = editingText.trim();
    if (!clean || busyId) return;
    setBusyId(id);
    const res = await updateQuickNoteAction(id, clean);
    setBusyId(null);
    if (res.error || !res.note) {
      toast(res.error || t("quick_notes.error_save"), { kind: "error" });
      return;
    }
    onNotesChange(notes.map((n) => (n.id === id ? res.note! : n)));
    setEditingId(null);
    setEditingText("");
  }

  async function handleDelete(id: string) {
    if (busyId) return;
    setBusyId(id);
    const res = await deleteQuickNoteAction(id);
    setBusyId(null);
    if (res.error) {
      toast(res.error, { kind: "error" });
      return;
    }
    onNotesChange(notes.filter((n) => n.id !== id));
    toast(t("quick_notes.deleted_toast"), { kind: "success" });
  }

  const bulkLineCount = bulkMode ? parseBulkQuickNoteLines(newText).length : 0;

  return (
    <div
      style={sheet.backdropStyle}
      className="fixed inset-0 z-[1200] flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs p-0 sm:p-4 gm-backdrop-in"
      onClick={onClose}
    >
      <div
        ref={sheet.sheetRef}
        style={sheet.sheetStyle}
        {...sheet.sheetHandlers}
        role="dialog"
        aria-modal="true"
        aria-label={t("quick_notes.title")}
        className="w-full sm:max-w-lg max-h-[85dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden gm-slide-up sm:gm-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        <SheetHandle {...sheet.handleHandlers} />
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-300 shrink-0">
              <span className="material-symbols-outlined text-[20px] leading-none">sticky_note_2</span>
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                {t("quick_notes.title")}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {t("quick_notes.subtitle")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer inline-flex items-center justify-center"
          >
            <span className="material-symbols-outlined text-[20px] leading-none">close</span>
          </button>
        </div>

        <form onSubmit={handleAdd} className="p-4 border-b border-slate-100 dark:border-slate-800 space-y-2.5">
          {bulkMode ? (
            <textarea
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              rows={4}
              placeholder={t("quick_notes.bulk_placeholder")}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/40 focus:border-amber-500 resize-none"
            />
          ) : (
            <div className="flex gap-2">
              <input
                type="text"
                value={newText}
                onChange={(e) => setNewText(e.target.value)}
                maxLength={500}
                placeholder={t("quick_notes.placeholder")}
                className="flex-1 min-w-0 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/40 focus:border-amber-500"
              />
              <button
                type="submit"
                disabled={savingNew || !newText.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 px-3.5 py-2.5 text-xs font-bold text-white transition cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[18px] leading-none">add</span>
                <span className="hidden sm:inline">{t("quick_notes.add_btn")}</span>
              </button>
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setBulkMode((prev) => !prev)}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 transition cursor-pointer"
            >
              <span className="material-symbols-outlined text-[14px] leading-none">
                {bulkMode ? "short_text" : "playlist_add"}
              </span>
              <span>
                {bulkMode ? t("quick_notes.single_mode_btn") : t("quick_notes.bulk_mode_btn")}
              </span>
            </button>

            {bulkMode && (
              <button
                type="submit"
                disabled={savingNew || bulkLineCount === 0}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 px-3.5 py-1.5 text-xs font-bold text-white transition cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px] leading-none">add</span>
                <span>{t("quick_notes.bulk_add_btn", { count: bulkLineCount })}</span>
              </button>
            )}
          </div>
        </form>

        {(notes.length > 2 || staleCount > 0) && (
          <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 flex flex-wrap items-center gap-2">
            {notes.length > 2 && (
              <div className="relative flex-1 min-w-[160px] flex items-center">
                <span className="material-symbols-outlined text-[16px] text-slate-400 absolute left-2.5 pointer-events-none leading-none">
                  search
                </span>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t("quick_notes.search_placeholder")}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                />
              </div>
            )}
            {staleCount > 0 && (
              <button
                type="button"
                onClick={() => setOnlyStale((prev) => !prev)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer shrink-0 ${
                  onlyStale
                    ? "bg-amber-500 border-amber-500 text-white"
                    : "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/70 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50"
                }`}
              >
                <span className="material-symbols-outlined text-[14px] leading-none">schedule</span>
                <span>{t("quick_notes.stale_filter", { count: staleCount })}</span>
              </button>
            )}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {notes.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <span className="material-symbols-outlined text-[32px] leading-none text-slate-300 dark:text-slate-600 block">
                sticky_note_2
              </span>
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                {t("quick_notes.empty_title")}
              </p>
              <p className="text-xs text-slate-400 dark:text-slate-500 max-w-xs mx-auto">
                {t("quick_notes.empty_desc")}
              </p>
            </div>
          ) : filteredNotes.length === 0 ? (
            <div className="py-8 text-center space-y-2">
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                {t("quick_notes.no_results")}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setOnlyStale(false);
                }}
                className="text-xs font-bold text-orange-600 dark:text-orange-400 hover:underline cursor-pointer"
              >
                {t("quick_notes.clear_search")}
              </button>
            </div>
          ) : (
            filteredNotes.map(({ note, rel, isStale }) => {
              const isEditing = editingId === note.id;
              const dateLabel =
                rel.kind === "today"
                  ? t("quick_notes.date_today")
                  : rel.kind === "yesterday"
                  ? t("quick_notes.date_yesterday")
                  : t("quick_notes.date_days_ago", { count: rel.days ?? 2 });
              return (
                <div
                  key={note.id}
                  className={`rounded-2xl border p-3.5 space-y-2.5 ${
                    isStale
                      ? "border-amber-300/90 dark:border-amber-700/70 bg-amber-50/40 dark:bg-amber-950/20"
                      : "border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/40"
                  }`}
                >
                  {isEditing ? (
                    <div className="space-y-2">
                      <textarea
                        value={editingText}
                        onChange={(e) => setEditingText(e.target.value)}
                        rows={2}
                        maxLength={500}
                        className="w-full rounded-xl border border-amber-400 dark:border-amber-600 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40 resize-none"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(null);
                            setEditingText("");
                          }}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer"
                        >
                          {t("common.cancel")}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === note.id || !editingText.trim()}
                          onClick={() => handleSaveEdit(note.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[15px] leading-none">check</span>
                          {t("common.save")}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="space-y-1">
                        <p
                          onClick={() => onCompleteNote(note)}
                          title={t("quick_notes.complete_btn")}
                          className="text-sm font-medium text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words leading-relaxed cursor-pointer hover:text-orange-600 dark:hover:text-orange-400 transition"
                        >
                          {note.text}
                        </p>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                            {dateLabel}
                          </span>
                          {isStale && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                              <span className="material-symbols-outlined text-[12px] leading-none">schedule</span>
                              {t("quick_notes.stale_badge")}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-0.5 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => onCompleteNote(note)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition cursor-pointer"
                          >
                            <span>{t("quick_notes.complete_btn")}</span>
                            <span className="material-symbols-outlined text-[15px] leading-none">arrow_forward</span>
                          </button>
                          {aiEnabled && (
                            <button
                              type="button"
                              disabled={aiBusyId === note.id}
                              onClick={() => handleCompleteWithAi(note)}
                              className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 px-2.5 py-1.5 text-xs font-bold text-white shadow-xs transition cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[14px] leading-none">
                                {aiBusyId === note.id ? "progress_activity" : "auto_awesome"}
                              </span>
                              <span>{t("quick_notes.ai_complete_btn")}</span>
                            </button>
                          )}
                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(parseQuickNoteForForm(note.text).title)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 transition"
                          >
                            <span className="material-symbols-outlined text-[15px] leading-none text-orange-500">location_on</span>
                            <span>{t("quick_notes.search_maps_btn")}</span>
                          </a>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(note.id);
                              setEditingText(note.text);
                            }}
                            aria-label={t("quick_notes.edit_btn")}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition cursor-pointer inline-flex items-center justify-center"
                          >
                            <span className="material-symbols-outlined text-[16px] leading-none">edit</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyId === note.id}
                            onClick={() => handleDelete(note.id)}
                            aria-label={t("quick_notes.delete_btn")}
                            className="p-1.5 rounded-lg text-rose-500 hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-50 transition cursor-pointer inline-flex items-center justify-center"
                          >
                            <span className="material-symbols-outlined text-[16px] leading-none">delete</span>
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
