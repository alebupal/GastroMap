"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { createPortal } from "react-dom";
import {
  getPlaceCommentsAction,
  addCommentAction,
  updateCommentAction,
  deleteCommentAction,
  savePrivateNotesAction,
  type CommentWithAuthor,
} from "@/lib/actions/interactions";
import { getPlaceDishesAction } from "@/lib/actions/dishes";
import type { PlaceDishItem } from "@/lib/dishes";
import { PlaceDishesSection } from "./PlaceDishesSection";
import { getAssignableAuthorsAction, type AssignableAuthorOption } from "@/lib/actions/users";
import { CommentSkeleton } from "@/components/ui/Skeleton";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { useT } from "@/lib/i18n/client";
import { LinkifiedText } from "@/components/ui/LinkifiedText";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { useSwipeToClose, SheetHandle } from "@/components/ui/BottomSheet";
import {
  getAiStatusAction,
  summarizePlaceCommentsWithAiAction,
  type AiCommentsSummary,
} from "@/lib/actions/ai";

interface PlaceCommentsThreadProps {
  placeId: string;
  placeName?: string;
  placeCity?: string | null;
  placeAddress?: string | null;
  privateNotes?: string | null;
  personalRating?: number | null;
  currentUserId: string;
  isAdmin: boolean;
  groupId?: string | null;
  isOpen: boolean;
  onClose: () => void;
  onCommentsCountChange?: (count: number) => void;
  onPrivateNotesSaved?: (notes: string | null) => void;
  onOpenPrivateNotesModal?: () => void;
}

/**
 * Renderizador de texto enriquecido ligero (soporta negrita, cursiva, tachado, citas, viñetas y enlaces).
 */
function FormattedCommentContent({ content }: { content: string }) {
  const lines = content.split("\n");

  return (
    <div className="text-slate-700 dark:text-slate-300 text-xs sm:text-[13px] space-y-1 leading-relaxed">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={idx} className="h-1.5" />;
        }

        // Citas tipo "> Cita"
        if (line.startsWith(">")) {
          const quoteText = line.replace(/^>[ ]?/, "");
          return (
            <blockquote
              key={idx}
              className="border-l-2 border-orange-500/80 pl-2.5 py-0.5 text-slate-600 dark:text-slate-400 italic bg-orange-50/50 dark:bg-orange-950/20 rounded-r-md text-xs"
            >
              <InlineFormatted text={quoteText} />
            </blockquote>
          );
        }

        // Viñetas tipo "- " o "* "
        if (/^[-*]\s+/.test(line)) {
          const bulletText = line.replace(/^[-*]\s+/, "");
          return (
            <div key={idx} className="flex items-start gap-1.5 pl-1.5">
              <span className="text-orange-600 dark:text-orange-400 font-bold leading-tight select-none">
                •
              </span>
              <div className="flex-1">
                <InlineFormatted text={bulletText} />
              </div>
            </div>
          );
        }

        return (
          <p key={idx}>
            <InlineFormatted text={line} />
          </p>
        );
      })}
    </div>
  );
}

/**
 * Parsea negrita (**texto**), cursiva (*texto*), tachado (~~texto~~) y enlaces ([texto](url))
 */
function InlineFormatted({ text }: { text: string }) {
  const tokenRegex =
    /(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|\*[^*]+\*|~~[^~]+~~)/g;
  const parts = text.split(tokenRegex);

  return (
    <>
      {parts.map((part, i) => {
        if (!part) return null;

        const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        if (linkMatch) {
          const [, label, url] = linkMatch;
          const isSafeUrl = /^(https?:\/\/|\/)/i.test(url);
          return isSafeUrl ? (
            <a
              key={i}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-orange-600 dark:text-orange-400 font-semibold underline hover:text-orange-700"
            >
              {label}
            </a>
          ) : (
            <span key={i}>{label}</span>
          );
        }

        if (part.startsWith("**") && part.endsWith("**") && part.length >= 4) {
          return (
            <strong key={i} className="font-bold text-slate-900 dark:text-slate-100">
              {part.slice(2, -2)}
            </strong>
          );
        }

        if (part.startsWith("*") && part.endsWith("*") && part.length >= 2) {
          return (
            <em key={i} className="italic">
              {part.slice(1, -1)}
            </em>
          );
        }

        if (part.startsWith("~~") && part.endsWith("~~") && part.length >= 4) {
          return (
            <span key={i} className="line-through opacity-75">
              {part.slice(2, -2)}
            </span>
          );
        }

        return <LinkifiedText key={i} text={part} />;
      })}
    </>
  );
}

/**
 * Editor enriquecido WYSIWYG ligero para comentarios y notas.
 */
function RichTextarea({
  value,
  onChange,
  placeholder,
  rows = 3,
  onSubmit,
  isSubmitting,
  submitLabel = "Publicar comentario",
  onCancel,
  leftFooterSlot,
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder: string;
  rows?: number;
  onSubmit: () => void;
  isSubmitting: boolean;
  submitLabel?: string;
  onCancel?: () => void;
  leftFooterSlot?: React.ReactNode;
}) {
  const { t } = useT();
  const [tab, setTab] = useState<"write" | "preview">("write");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  function wrapSelection(prefix: string, suffix: string = prefix, defaultPlaceholder = "texto") {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selectedText = value.substring(start, end) || defaultPlaceholder;
    const replacement = `${prefix}${selectedText}${suffix}`;
    const nextVal = value.substring(0, start) + replacement + value.substring(end);
    onChange(nextVal);

    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + prefix.length, start + prefix.length + selectedText.length);
    }, 10);
  }

  function insertPrefixAtLine(prefix: string) {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const before = value.substring(0, start);
    const lastNewline = before.lastIndexOf("\n");
    const insertPos = lastNewline === -1 ? 0 : lastNewline + 1;
    const nextVal = value.substring(0, insertPos) + prefix + value.substring(insertPos);
    onChange(nextVal);

    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + prefix.length, start + prefix.length);
    }, 10);
  }

  return (
    <div className="border border-slate-200/80 dark:border-slate-700/80 rounded-2xl bg-[#f8f9ff] dark:bg-slate-950/70 overflow-hidden focus-within:ring-2 focus-within:ring-orange-500/35 focus-within:border-orange-500 transition">
      {/* Barra de herramientas WYSIWYG */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-white/80 dark:bg-slate-900/80 border-b border-slate-200/70 dark:border-slate-800 text-xs">
        <div className="flex items-center gap-1 flex-wrap">
          <button
            type="button"
            title="Negrita (**texto**)"
            onClick={() => wrapSelection("**", "**", "texto en negrita")}
            className="w-6 h-6 flex items-center justify-center font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800 rounded cursor-pointer"
          >
            B
          </button>
          <button
            type="button"
            title="Cursiva (*texto*)"
            onClick={() => wrapSelection("*", "*", "texto en cursiva")}
            className="w-6 h-6 flex items-center justify-center italic text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800 rounded cursor-pointer"
          >
            I
          </button>
          <button
            type="button"
            title="Lista con viñetas"
            onClick={() => insertPrefixAtLine("- ")}
            className="px-1.5 h-6 flex items-center justify-center text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800 rounded cursor-pointer text-[11px]"
          >
            • Lista
          </button>
          <button
            type="button"
            title="Cita o consejo destacado"
            onClick={() => insertPrefixAtLine("> ")}
            className="px-1.5 h-6 flex items-center justify-center text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800 rounded cursor-pointer text-[11px]"
          >
            ❝ Consejo
          </button>
          <button
            type="button"
            title="Añadir plato recomendado"
            onClick={() => {
              const el = textareaRef.current;
              const cursor = el ? el.selectionStart : value.length;
              const snippet = "✨ Plato recomendado: ";
              onChange(value.substring(0, cursor) + snippet + value.substring(cursor));
            }}
            className="px-1.5 h-6 flex items-center justify-center text-orange-600 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-slate-800 rounded cursor-pointer text-[11px] font-semibold"
          >
            ✨ Plato
          </button>
        </div>

        {/* Toggle escribir / previsualizar */}
        <SegmentedTabs
          value={tab}
          onChange={setTab}
          variant="neutral"
          size="sm"
          items={[
            { id: "write", label: t("comments.write") },
            { id: "preview", label: t("comments.preview") },
          ]}
        />
      </div>

      {/* Área de texto / Vista previa */}
      <div key={tab} className="gm-tab-in">
      {tab === "write" ? (
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          rows={rows}
          className="w-full px-3.5 py-2.5 text-xs sm:text-[13px] bg-transparent text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none resize-y min-h-[78px]"
        />
      ) : (
        <div className="p-3.5 min-h-[78px] bg-white/50 dark:bg-slate-950/40 text-left">
          {value.trim() ? (
            <FormattedCommentContent content={value} />
          ) : (
            <p className="text-slate-400 italic text-xs">{t("comments.preview_empty")}</p>
          )}
        </div>
      )}
      </div>

      {/* Pie del editor */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 bg-white dark:bg-slate-900/90 border-t border-slate-200/70 dark:border-slate-800">
        <div className="flex items-center gap-2 flex-wrap">
          {leftFooterSlot || (
            <span className="text-[10px] text-slate-400">{t("comments.markdown_hint")}</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-3 py-1.5 rounded-full text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition"
            >
              {t("comments.cancel")}
            </button>
          )}
          <button
            type="button"
            onClick={onSubmit}
            disabled={isSubmitting || !value.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold bg-orange-600 hover:bg-orange-700 text-white shadow-xs transition cursor-pointer disabled:opacity-40"
          >
            <span className="material-symbols-outlined text-sm leading-none">send</span>
            <span>{isSubmitting ? t("comments.saving") : submitLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function PlaceCommentsThread({
  placeId,
  placeName = "Establecimiento",
  placeCity,
  placeAddress,
  privateNotes,
  personalRating = null,
  currentUserId,
  isAdmin,
  groupId = null,
  isOpen,
  onClose,
  onCommentsCountChange,
  onPrivateNotesSaved,
  onOpenPrivateNotesModal,
}: PlaceCommentsThreadProps) {
  const { t } = useT();
  const sheet = useSwipeToClose(onClose, { disabled: !isOpen });
  const [mounted, setMounted] = useState(false);
  const [comments, setComments] = useState<CommentWithAuthor[]>([]);
  const [loading, setLoading] = useState(false);
  const [dishes, setDishes] = useState<PlaceDishItem[]>([]);
  const [loadingDishes, setLoadingDishes] = useState(false);
  const [newContent, setNewContent] = useState("");
  const [composeMode, setComposeMode] = useState<"public" | "private">("public");
  const [filterTab, setFilterTab] = useState<"all" | "private" | "community">("all");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");
  const [submitting, setSubmitting] = useState(false);
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [isEditingPrivateNote, setIsEditingPrivateNote] = useState(false);
  const [editingPrivateNoteContent, setEditingPrivateNoteContent] = useState("");
  const [savingPrivateNote, setSavingPrivateNote] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setIsComposerOpen(false);
      setIsEditingPrivateNote(false);
      setLoading(true);
      setLoadingDishes(true);
      getPlaceCommentsAction(placeId)
        .then((data) => {
          setComments(data);
          onCommentsCountChange?.(data.length);
        })
        .finally(() => setLoading(false));
      getPlaceDishesAction(placeId)
        .then((data) => setDishes(data))
        .finally(() => setLoadingDishes(false));
    }
  }, [isOpen, placeId, onCommentsCountChange]);

  useEffect(() => {
    if (!isOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const sortedComments = useMemo(() => {
    const copy = [...comments];
    copy.sort((a, b) => {
      const da = new Date(a.createdAt).getTime();
      const db = new Date(b.createdAt).getTime();
      return sortOrder === "newest" ? db - da : da - db;
    });
    return copy;
  }, [comments, sortOrder]);

  const hasPrivateNote = Boolean(privateNotes && privateNotes.trim().length > 0);
  const totalNotesCount = comments.length + (hasPrivateNote ? 1 : 0);

  const initials = placeName
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  async function handlePublish() {
    if (!newContent.trim() || submitting) return;
    setSubmitting(true);

    if (composeMode === "private") {
      const combined = privateNotes?.trim()
        ? `${privateNotes.trim()}\n\n${newContent.trim()}`
        : newContent.trim();
      const res = await savePrivateNotesAction(placeId, combined);
      if (!res?.error) {
        onPrivateNotesSaved?.(combined);
        setNewContent("");
        setIsComposerOpen(false);
      }
      setSubmitting(false);
      return;
    }

    const res = await addCommentAction(placeId, newContent);
    if (res.success && res.comment) {
      const updated = [res.comment as CommentWithAuthor, ...comments];
      setComments(updated);
      setNewContent("");
      setIsComposerOpen(false);
      onCommentsCountChange?.(updated.length);
    }
    setSubmitting(false);
  }

  async function handleSavePrivateNoteEdit() {
    if (savingPrivateNote) return;
    setSavingPrivateNote(true);
    const trimmed = editingPrivateNoteContent.trim();
    const res = await savePrivateNotesAction(placeId, trimmed);
    if (!res?.error) {
      onPrivateNotesSaved?.(trimmed || null);
      setIsEditingPrivateNote(false);
    }
    setSavingPrivateNote(false);
  }

  async function handleDeletePrivateNote() {
    if (!confirm(t("comments.delete_private_note_confirm"))) return;
    setSavingPrivateNote(true);
    const res = await savePrivateNotesAction(placeId, "");
    if (!res?.error) {
      onPrivateNotesSaved?.(null);
      setIsEditingPrivateNote(false);
    }
    setSavingPrivateNote(false);
  }

  async function handleDeleteComment(commentId: string) {
    if (!confirm(t("comments.delete_confirm"))) return;
    const res = await deleteCommentAction(commentId);
    if (res.success) {
      const updated = comments.filter((c) => c.id !== commentId);
      setComments(updated);
      onCommentsCountChange?.(updated.length);
    }
  }

  const [editingAuthorId, setEditingAuthorId] = useState<string>("");
  const [assignableAuthors, setAssignableAuthors] = useState<AssignableAuthorOption[]>([]);
  const [aiEnabled, setAiEnabled] = useState(false);
  const [aiSummary, setAiSummary] = useState<AiCommentsSummary | null>(null);
  const [summarizingAi, setSummarizingAi] = useState(false);
  const [aiSummaryError, setAiSummaryError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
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
  }, [isOpen]);

  async function handleSummarizeWithAi() {
    if (summarizingAi || comments.length === 0) return;
    setSummarizingAi(true);
    setAiSummaryError(null);
    const res = await summarizePlaceCommentsWithAiAction({
      placeName: placeName || "",
      comments: comments.map((c) => c.content),
    });
    setSummarizingAi(false);
    if (res.error || !res.summary) {
      setAiSummaryError(res.error || t("ai.summarize_error"));
      return;
    }
    setAiSummary(res.summary);
  }

  useEffect(() => {
    if (isOpen && isAdmin) {
      getAssignableAuthorsAction(groupId).then(setAssignableAuthors);
    }
  }, [isOpen, isAdmin, groupId]);

  async function handleSaveEdit(commentId: string) {
    if (!editingContent.trim() || savingEdit) return;
    setSavingEdit(true);
    const res = await updateCommentAction(
      commentId,
      editingContent,
      isAdmin && editingAuthorId ? editingAuthorId : undefined
    );
    if (res.success && res.content) {
      setComments((prev) =>
        prev.map((c) =>
          c.id === commentId
            ? {
                ...c,
                content: res.content!,
                userId: res.userId ?? c.userId,
                authorName: res.authorName ?? c.authorName,
              }
            : c
        )
      );
      setEditingCommentId(null);
      setEditingContent("");
      setEditingAuthorId("");
    }
    setSavingEdit(false);
  }

  if (!isOpen || !mounted) return null;

  const modalContent = (
    <div
      style={sheet.backdropStyle}
      className="fixed inset-0 z-[1100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/70 backdrop-blur-sm gm-backdrop-in text-left"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={sheet.sheetRef}
        style={sheet.sheetStyle}
        {...sheet.sheetHandlers}
        className="w-full max-h-[95dvh] sm:max-h-[90dvh] sm:max-w-2xl bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border-t sm:border border-slate-200/80 dark:border-slate-800 flex flex-col overflow-hidden gm-modal-in"
      >
        <SheetHandle {...sheet.handleHandlers} />
        {/* Cabecera estilo Stitch */}
        <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-orange-100/90 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 font-black text-sm sm:text-base flex items-center justify-center shrink-0 border border-orange-200/60 dark:border-orange-900/50">
              {initials}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-extrabold text-sm sm:text-lg text-slate-900 dark:text-slate-100 tracking-tight truncate">
                  {t("ui.comments_and_notes", { name: placeName })}
                </h3>
                {placeCity && (
                  <span className="hidden sm:inline-flex px-2.5 py-0.5 rounded-full bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 text-[10px] font-bold shrink-0">
                    {placeCity}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap mt-0.5">
                {placeAddress && (
                  <span className="hidden sm:inline-flex items-center gap-0.5 truncate max-w-[260px]">
                    <span className="material-symbols-outlined text-xs text-orange-600">location_on</span>
                    <span className="truncate">{placeAddress}</span>
                  </span>
                )}
                {placeAddress && <span className="hidden sm:inline text-slate-300 dark:text-slate-700">•</span>}
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  {totalNotesCount} {totalNotesCount === 1 ? "nota registrada" : "notas registradas"}
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-[#f2f3ff] dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 flex items-center justify-center transition cursor-pointer shrink-0"
            aria-label="Cerrar comentarios"
          >
            <span className="material-symbols-outlined text-lg leading-none">close</span>
          </button>
        </div>

        {/* Barra de filtros estilo segmented control con píldora deslizante */}
        <div className="px-4 sm:px-6 py-2.5 bg-[#f8f9ff] dark:bg-slate-900/80 border-b border-slate-200/60 dark:border-slate-800 flex items-center justify-between gap-2.5 shrink-0">
          <div className="relative grid grid-cols-3 flex-1 sm:flex-initial sm:min-w-[380px] p-1 rounded-2xl sm:rounded-full bg-[#f2f3ff] dark:bg-slate-800/80 border border-slate-200/60 dark:border-slate-700/60">
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/3)] rounded-xl sm:rounded-full bg-orange-600 shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                filterTab === "all"
                  ? "translate-x-0"
                  : filterTab === "private"
                  ? "translate-x-full"
                  : "translate-x-[200%]"
              }`}
            />
            <button
              type="button"
              onClick={() => setFilterTab("all")}
              className={`relative z-10 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 px-1.5 sm:px-3 py-1.5 rounded-xl sm:rounded-full text-[11px] sm:text-xs font-bold transition-colors duration-200 cursor-pointer min-w-0 ${
                filterTab === "all"
                  ? "text-white"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <span className="inline-flex items-center gap-1 leading-none">
                <span className="material-symbols-outlined text-[15px] leading-none shrink-0">forum</span>
                <span
                  className={`sm:hidden px-1.5 py-0.2 rounded-full text-[10px] font-extrabold leading-tight shrink-0 transition-colors duration-200 ${
                    filterTab === "all"
                      ? "bg-white/20 text-white"
                      : "bg-white/80 dark:bg-slate-900/80 text-slate-500 dark:text-slate-400"
                  }`}
                >
                  {totalNotesCount}
                </span>
              </span>
              <span className="leading-tight whitespace-nowrap">{t("places.all")}</span>
              <span
                className={`hidden sm:inline-flex px-1.5 py-0.2 rounded-full text-[10px] font-extrabold leading-tight shrink-0 transition-colors duration-200 ${
                  filterTab === "all"
                    ? "bg-white/20 text-white"
                    : "bg-white/80 dark:bg-slate-900/80 text-slate-500 dark:text-slate-400"
                }`}
              >
                {totalNotesCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setFilterTab("private")}
              className={`relative z-10 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 px-1.5 sm:px-3 py-1.5 rounded-xl sm:rounded-full text-[11px] sm:text-xs font-bold transition-colors duration-200 cursor-pointer min-w-0 ${
                filterTab === "private"
                  ? "text-white"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <span className="inline-flex items-center gap-1 leading-none">
                <span className="material-symbols-outlined text-[15px] leading-none shrink-0">lock</span>
                <span
                  className={`sm:hidden px-1.5 py-0.2 rounded-full text-[10px] font-extrabold leading-tight shrink-0 transition-colors duration-200 ${
                    filterTab === "private"
                      ? "bg-white/20 text-white"
                      : "bg-white/80 dark:bg-slate-900/80 text-slate-500 dark:text-slate-400"
                  }`}
                >
                  {hasPrivateNote ? 1 : 0}
                </span>
              </span>
              <span className="leading-tight whitespace-nowrap sm:hidden">{t("ui.private_short")}</span>
              <span className="leading-tight truncate hidden sm:inline">{t("ui.my_private_notes")}</span>
              <span
                className={`hidden sm:inline-flex px-1.5 py-0.2 rounded-full text-[10px] font-extrabold leading-tight shrink-0 transition-colors duration-200 ${
                  filterTab === "private"
                    ? "bg-white/20 text-white"
                    : "bg-white/80 dark:bg-slate-900/80 text-slate-500 dark:text-slate-400"
                }`}
              >
                {hasPrivateNote ? 1 : 0}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setFilterTab("community")}
              className={`relative z-10 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 px-1.5 sm:px-3 py-1.5 rounded-xl sm:rounded-full text-[11px] sm:text-xs font-bold transition-colors duration-200 cursor-pointer min-w-0 ${
                filterTab === "community"
                  ? "text-white"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <span className="inline-flex items-center gap-1 leading-none">
                <span className="material-symbols-outlined text-[15px] leading-none shrink-0">public</span>
                <span
                  className={`sm:hidden px-1.5 py-0.2 rounded-full text-[10px] font-extrabold leading-tight shrink-0 transition-colors duration-200 ${
                    filterTab === "community"
                      ? "bg-white/20 text-white"
                      : "bg-white/80 dark:bg-slate-900/80 text-slate-500 dark:text-slate-400"
                  }`}
                >
                  {comments.length}
                </span>
              </span>
              <span className="leading-tight whitespace-nowrap">{t("ui.community")}</span>
              <span
                className={`hidden sm:inline-flex px-1.5 py-0.2 rounded-full text-[10px] font-extrabold leading-tight shrink-0 transition-colors duration-200 ${
                  filterTab === "community"
                    ? "bg-white/20 text-white"
                    : "bg-white/80 dark:bg-slate-900/80 text-slate-500 dark:text-slate-400"
                }`}
              >
                {comments.length}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {aiEnabled && comments.length >= 2 && (
              <button
                type="button"
                disabled={summarizingAi}
                onClick={handleSummarizeWithAi}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200/80 dark:border-indigo-800/60 text-indigo-700 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 font-bold text-xs cursor-pointer transition disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[15px] leading-none">
                  {summarizingAi ? "progress_activity" : "auto_awesome"}
                </span>
                <span className="hidden sm:inline">{t("ai.summarize_btn")}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSortOrder((prev) => (prev === "newest" ? "oldest" : "newest"))}
              title={t("ui.sort_label")}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-orange-300 dark:hover:border-orange-700 font-bold text-xs cursor-pointer transition shrink-0"
            >
              <span className="material-symbols-outlined text-sm text-orange-600 dark:text-orange-400 leading-none">
                swap_vert
              </span>
              <span>{sortOrder === "newest" ? t("ui.sort_newest") : t("ui.sort_oldest")}</span>
            </button>
          </div>
        </div>

        {(aiSummary || aiSummaryError) && (
          <div className="mx-4 mt-2 p-3 rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/35 border border-indigo-200/70 dark:border-indigo-800/60 space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-indigo-800 dark:text-indigo-200 inline-flex items-center gap-1">
                <span className="material-symbols-outlined text-[14px] leading-none">auto_awesome</span>
                <span>{t("ai.summary_title")}</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setAiSummary(null);
                  setAiSummaryError(null);
                }}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[15px] leading-none">close</span>
              </button>
            </div>
            {aiSummaryError ? (
              <p className="text-rose-600 dark:text-rose-400">{aiSummaryError}</p>
            ) : (
              aiSummary && (
                <>
                  <p className="text-slate-700 dark:text-slate-200 leading-relaxed">{aiSummary.summary}</p>
                  {aiSummary.dishesToTry.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {aiSummary.dishesToTry.map((dish) => (
                        <span
                          key={dish}
                          className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-indigo-200/70 dark:border-indigo-800 text-[10px] font-bold text-indigo-700 dark:text-indigo-300"
                        >
                          {dish}
                        </span>
                      ))}
                    </div>
                  )}
                </>
              )
            )}
          </div>
        )}

        {/* Cuerpo scrollable: QUÉ PEDIR + COMENTARIOS Y NOTAS ARRIBA */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4 bg-[#faf8ff] dark:bg-[#0b1120]/40">
          <PlaceDishesSection
            placeId={placeId}
            dishes={dishes}
            loading={loadingDishes}
            currentUserId={currentUserId}
            isAdmin={isAdmin}
            onDishesChange={setDishes}
          />

          {/* Cabecera del feed */}
          <div className="flex items-center justify-between gap-2 text-[11px] px-0.5">
            <span className="font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
              Feed de experiencias ({totalNotesCount})
            </span>
            <button
              type="button"
              onClick={() => setSortOrder((prev) => (prev === "newest" ? "oldest" : "newest"))}
              className="sm:hidden inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold text-[11px] cursor-pointer shrink-0 active:scale-95 transition"
            >
              <span className="material-symbols-outlined text-sm text-orange-600 dark:text-orange-400 leading-none">
                swap_vert
              </span>
              <span>{sortOrder === "newest" ? t("ui.sort_newest") : t("ui.sort_oldest")}</span>
            </button>
          </div>

          <div key={filterTab} className="space-y-4 animate-in fade-in duration-200">

          {/* Tarjeta de nota privada (si existe y el filtro la incluye) */}
          {(filterTab === "all" || filterTab === "private") && hasPrivateNote && (
            <div className="rounded-2xl border border-amber-200/80 dark:border-amber-900/50 border-l-4 border-l-amber-500 bg-amber-50/70 dark:bg-amber-950/20 p-3.5 sm:p-4 space-y-2.5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-amber-500 text-white flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-base leading-none">lock</span>
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                        Tu apunte personal
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-amber-200/80 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 text-[10px] font-bold">
                        🔒 Nota privada solo para ti
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      Confidencial {personalRating ? `• Valoración: ${personalRating}/10` : ""}
                    </div>
                  </div>
                </div>

                {!isEditingPrivateNote && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPrivateNoteContent(privateNotes || "");
                        setIsEditingPrivateNote(true);
                      }}
                      className="p-1.5 rounded-lg text-amber-700 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-950/50 transition cursor-pointer"
                      title={t("comments.edit_private_note")}
                    >
                      <span className="material-symbols-outlined text-base leading-none">edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDeletePrivateNote}
                      disabled={savingPrivateNote}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-slate-800 transition cursor-pointer disabled:opacity-50"
                      title={t("common.delete")}
                    >
                      <span className="material-symbols-outlined text-base leading-none">delete</span>
                    </button>
                  </div>
                )}
              </div>

              {isEditingPrivateNote ? (
                <RichTextarea
                  value={editingPrivateNoteContent}
                  onChange={setEditingPrivateNoteContent}
                  placeholder={t("notes_visits.personal_notes_placeholder")}
                  rows={3}
                  onSubmit={handleSavePrivateNoteEdit}
                  isSubmitting={savingPrivateNote}
                  submitLabel={t("comments.save_btn")}
                  onCancel={() => setIsEditingPrivateNote(false)}
                />
              ) : (
                <div className="p-3 rounded-xl bg-white/85 dark:bg-slate-900/70 text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                  <FormattedCommentContent content={privateNotes || ""} />
                </div>
              )}
            </div>
          )}

          {/* Lista de comentarios de la comunidad */}
          {(filterTab === "all" || filterTab === "community") && (
            <>
              {loading ? (
                <div className="space-y-3">
                  <CommentSkeleton />
                  <CommentSkeleton />
                </div>
              ) : sortedComments.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 p-8 text-center">
                  <span className="material-symbols-outlined text-3xl text-slate-300 dark:text-slate-600">
                    chat_bubble_outline
                  </span>
                  <p className="text-xs text-slate-400 italic mt-2">{t("comments.empty")}</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {sortedComments.map((c) => {
                    const isOwn = c.userId === currentUserId;
                    const canEdit = isOwn || isAdmin;
                    const canDelete = isOwn || isAdmin;
                    const isEditing = editingCommentId === c.id;
                    const isGhostAuthor =
                      c.authorName === "@usuario_eliminado" ||
                      c.authorName === "Usuario eliminado";
                    const authorInitials = isGhostAuthor
                      ? "👻"
                      : (c.authorName || "U")
                          .split(/\s+/)
                          .map((w) => w[0])
                          .join("")
                          .slice(0, 2)
                          .toUpperCase();

                    return (
                      <div
                        key={c.id}
                        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`w-8 h-8 rounded-full font-bold text-xs flex items-center justify-center shrink-0 ${
                                isGhostAuthor
                                  ? "bg-slate-100 dark:bg-slate-800 text-sm"
                                  : isOwn
                                    ? "bg-orange-100 dark:bg-orange-950/70 text-orange-800 dark:text-orange-200"
                                    : "bg-[#f2f3ff] dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                              }`}
                            >
                              {authorInitials}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={`text-xs truncate ${
                                    isGhostAuthor
                                      ? "font-semibold italic text-slate-400 dark:text-slate-500"
                                      : "font-extrabold text-slate-900 dark:text-slate-100"
                                  }`}
                                >
                                  {c.authorName}
                                </span>
                                {isOwn && (
                                  <span className="px-1.5 py-0.5 rounded-full bg-orange-600 text-white text-[9px] font-black uppercase">
                                    {t("comments.you_badge")}
                                  </span>
                                )}
                                <span className="px-2 py-0.5 rounded-full bg-emerald-100/80 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                                  {t("comments.public_note")}
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-400 mt-0.5">
                                {new Date(c.createdAt).toLocaleDateString("es-ES", {
                                  day: "numeric",
                                  month: "short",
                                  year: "numeric",
                                })}
                              </div>
                            </div>
                          </div>

                          {(canEdit || canDelete) && !isEditing && (
                            <div className="flex items-center gap-1 shrink-0">
                              {canEdit && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCommentId(c.id);
                                    setEditingContent(c.content);
                                    setEditingAuthorId(c.userId);
                                  }}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-orange-600 hover:bg-orange-50 dark:hover:bg-slate-800 transition cursor-pointer"
                                  title={t("comments.edit_tooltip")}
                                >
                                  <span className="material-symbols-outlined text-base leading-none">edit</span>
                                </button>
                              )}
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteComment(c.id)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-slate-800 transition cursor-pointer"
                                  title={t("comments.delete_tooltip")}
                                >
                                  <span className="material-symbols-outlined text-base leading-none">delete</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {isEditing ? (
                          <div className="space-y-2">
                            {isAdmin && assignableAuthors.length > 0 && (
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl bg-[#f8f9ff] dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700 text-xs">
                                <span className="font-semibold text-slate-600 dark:text-slate-300">
                                  {t("form.author_label")}
                                </span>
                                <SearchableSelect
                                  value={editingAuthorId}
                                  onChange={setEditingAuthorId}
                                  options={assignableAuthors.map((u) => ({
                                    value: u.id,
                                    label: u.username ? `@${u.username}` : u.name,
                                    subtitle: u.username ? u.name : undefined,
                                    icon: <span>{u.isGhost ? "👻" : "👤"}</span>,
                                  }))}
                                  searchPlaceholder={t("friends_filter.search_placeholder")}
                                  ariaLabel={t("form.author_label")}
                                  className="w-full sm:w-56"
                                  buttonClassName="w-full justify-between !py-1 !px-2.5 !text-xs bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700"
                                />
                              </div>
                            )}
                            <RichTextarea
                              value={editingContent}
                              onChange={setEditingContent}
                              placeholder={t("comments.edit_placeholder")}
                              rows={2}
                              onSubmit={() => handleSaveEdit(c.id)}
                              isSubmitting={savingEdit}
                              submitLabel={t("comments.save_btn")}
                              onCancel={() => {
                                setEditingCommentId(null);
                                setEditingContent("");
                                setEditingAuthorId("");
                              }}
                            />
                          </div>
                        ) : (
                          <FormattedCommentContent content={c.content} />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {filterTab === "private" && !hasPrivateNote && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 p-8 text-center">
              <span className="material-symbols-outlined text-3xl text-amber-400">lock</span>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                {t("comments.empty_private_notes")}
              </p>
            </div>
          )}
          </div>
        </div>

        {/* Zona inferior: formulario desplegable + acciones */}
        <div className="px-4 sm:px-6 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:py-3.5 bg-white dark:bg-slate-900 border-t border-slate-200/70 dark:border-slate-800 shrink-0 space-y-3">
          {isComposerOpen ? (
            <div className="space-y-2.5 max-h-[60dvh] overflow-y-auto pr-0.5 animate-in fade-in duration-150">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-extrabold text-slate-800 dark:text-slate-100">
                  {t("comments.add_review_title")}
                </span>
                <button
                  type="button"
                  onClick={() => setIsComposerOpen(false)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm leading-none">expand_more</span>
                  <span>{t("comments.hide_form_btn")}</span>
                </button>
              </div>

              <RichTextarea
                value={newContent}
                onChange={setNewContent}
                rows={3}
                placeholder={
                  composeMode === "private"
                    ? t("notes_visits.personal_notes_placeholder")
                    : t("comments.placeholder")
                }
                onSubmit={handlePublish}
                onCancel={() => setIsComposerOpen(false)}
                isSubmitting={submitting}
                submitLabel={
                  composeMode === "private" ? t("ui.save_private_note") : t("ui.publish_comment")
                }
                leftFooterSlot={
                  <div className="flex items-center gap-1 bg-[#f2f3ff] dark:bg-slate-800 p-0.5 rounded-full text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setComposeMode("public")}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full transition cursor-pointer ${
                        composeMode === "public"
                          ? "bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs"
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      <span className="material-symbols-outlined text-xs leading-none">public</span>
                      <span>{t("ui.public_mode")}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setComposeMode("private")}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full transition cursor-pointer ${
                        composeMode === "private"
                          ? "bg-white dark:bg-slate-900 text-amber-700 dark:text-amber-400 shadow-xs"
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      <span className="material-symbols-outlined text-xs leading-none">lock</span>
                      <span>{t("ui.private_note_mode")}</span>
                    </button>
                  </div>
                }
              />
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => {
                  if (filterTab === "private") setComposeMode("private");
                  else if (filterTab === "community") setComposeMode("public");
                  setIsComposerOpen(true);
                }}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs shadow-xs transition active:scale-[0.98] cursor-pointer"
              >
                <span className="material-symbols-outlined text-base leading-none">add_comment</span>
                <span>{t("comments.add_comment_btn")}</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-full bg-[#f2f3ff] hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs transition cursor-pointer shrink-0"
              >
                {t("common.close")}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
