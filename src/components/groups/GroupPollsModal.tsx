"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useT } from "@/lib/i18n/client";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/Toast";
import { useSwipeToClose, SheetHandle } from "@/components/ui/BottomSheet";
import { copyText, shareOrCopy } from "@/lib/clipboard";
import { getMapsHref } from "@/lib/maps";
import { normalizeSearchText } from "@/lib/search";
import { randomInt } from "@/lib/random";
import { AddToCalendarModal, type CalendarPlaceTarget } from "@/components/places/AddToCalendarModal";
import type { PlaceWithDetails } from "@/lib/actions/places";
import {
  closeGroupPollAction,
  createGroupPollAction,
  deleteGroupPollAction,
  getGroupPollsAction,
  togglePollVoteAction,
  type GroupPollSummary,
} from "@/lib/actions/polls";

interface GroupPollsModalProps {
  isOpen: boolean;
  onClose: () => void;
  places: PlaceWithDetails[];
  initialPollId?: string | null;
  preselectedPlaceIds?: string[];
  onSelectPlace?: (placeId: string) => void;
  onOpenPollsCountChange?: (count: number) => void;
}

export function GroupPollsModal({
  isOpen,
  onClose,
  places,
  initialPollId = null,
  preselectedPlaceIds = [],
  onSelectPlace,
  onOpenPollsCountChange,
}: GroupPollsModalProps) {
  const { t } = useT();
  const { toast } = useToast();
  const sheet = useSwipeToClose(onClose, { disabled: !isOpen });

  const [polls, setPolls] = useState<GroupPollSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"list" | "create">(
    preselectedPlaceIds.length >= 2 ? "create" : "list"
  );
  const [activePollId, setActivePollId] = useState<string | null>(initialPollId);
  const [votingOptionId, setVotingOptionId] = useState<string | null>(null);
  const [busyPollId, setBusyPollId] = useState<string | null>(null);
  const [pollToDelete, setPollToDelete] = useState<GroupPollSummary | null>(null);
  const [tiebreakWinnerByPoll, setTiebreakWinnerByPoll] = useState<Record<string, string>>({});
  const [justCreatedPollId, setJustCreatedPollId] = useState<string | null>(null);
  const [calendarTarget, setCalendarTarget] = useState<{
    place: CalendarPlaceTarget;
    title: string;
  } | null>(null);

  // Estado formulario crear votación
  const [title, setTitle] = useState("");
  const [allowMultiple, setAllowMultiple] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>(preselectedPlaceIds);
  const [searchQuery, setSearchQuery] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const groupPlaces = useMemo(
    () => places.filter((p) => Boolean(p.groupId) && !p.isClosed),
    [places]
  );

  // Si hay opciones seleccionadas, fijamos su grupo para asegurar homogeneidad en modo "Todos"
  const lockedGroupId = useMemo(() => {
    const first = groupPlaces.find((p) => selectedIds.includes(p.id));
    return first?.groupId || null;
  }, [groupPlaces, selectedIds]);

  const filteredCandidates = useMemo(() => {
    const q = normalizeSearchText(searchQuery);
    return groupPlaces
      .filter((p) => {
        if (lockedGroupId && p.groupId !== lockedGroupId) return false;
        if (!q) return true;
        const hay = normalizeSearchText(`${p.name} ${p.city || ""} ${p.address || ""}`);
        return hay.includes(q);
      })
      .slice(0, 40);
  }, [groupPlaces, lockedGroupId, searchQuery]);

  const loadPolls = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await getGroupPollsAction(null, initialPollId);
      if (res.error) {
        if (!silent) toast(res.error, { kind: "error" });
      } else {
        setPolls(res.polls);
        onOpenPollsCountChange?.(res.polls.filter((p) => p.status === "open").length);
        if (initialPollId && res.polls.some((p) => p.id === initialPollId)) {
          setActivePollId(initialPollId);
        }
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [initialPollId, toast, onOpenPollsCountChange]);

  useEffect(() => {
    if (!isOpen) return;
    if (preselectedPlaceIds.length >= 2) {
      setSelectedIds(preselectedPlaceIds.slice(0, 8));
      setActiveTab("create");
    } else {
      setActiveTab("list");
    }
    loadPolls(false);
    const interval = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        void loadPolls(true);
      }
    }, 10000);
    return () => clearInterval(interval);
  }, [isOpen, preselectedPlaceIds, loadPolls]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  async function handleToggleVote(poll: GroupPollSummary, optionId: string) {
    if (poll.status !== "open" || votingOptionId) return;
    setVotingOptionId(optionId);
    const res = await togglePollVoteAction(poll.id, optionId);
    setVotingOptionId(null);
    if (res.error) {
      toast(res.error, { kind: "error" });
    } else {
      await loadPolls(true);
    }
  }

  async function handleCreatePoll(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    const effectiveTitle = title.trim() || t("polls.default_title");
    if (selectedIds.length < 2) {
      toast(t("polls.min_options_error"), { kind: "error" });
      return;
    }

    setSubmitting(true);
    const res = await createGroupPollAction({
      title: effectiveTitle,
      placeIds: selectedIds,
      allowMultiple,
      groupId: lockedGroupId,
    });
    setSubmitting(false);

    if (res.error) {
      toast(res.error, { kind: "error" });
      return;
    }

    toast(t("polls.created_toast"), { kind: "success" });
    setTitle("");
    setSelectedIds([]);
    setSearchQuery("");
    setActivePollId(res.pollId || null);
    setJustCreatedPollId(res.pollId || null);
    setActiveTab("list");
    await loadPolls(false);
  }

  async function handleToggleClose(poll: GroupPollSummary) {
    setBusyPollId(poll.id);
    const res = await closeGroupPollAction(poll.id, poll.status === "closed");
    setBusyPollId(null);
    if (res.error) {
      toast(res.error, { kind: "error" });
    } else {
      await loadPolls(true);
    }
  }

  function handleDeletePoll(poll: GroupPollSummary) {
    setPollToDelete(poll);
  }

  async function confirmDeletePoll() {
    if (!pollToDelete) return;
    const poll = pollToDelete;
    setPollToDelete(null);
    setBusyPollId(poll.id);
    const res = await deleteGroupPollAction(poll.id);
    setBusyPollId(null);
    if (res.error) {
      toast(res.error, { kind: "error" });
    } else {
      toast(t("polls.deleted_toast"), { kind: "success" });
      await loadPolls(true);
    }
  }

  function buildPollShareText(poll: GroupPollSummary) {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const pollUrl = `${origin}/?poll=${poll.id}`;
    const lines = [
      `🗳️ *${poll.title}*`,
      poll.groupName ? `🍻 ${poll.groupName}` : "",
      "",
      ...poll.options.map(
        (opt, i) =>
          `${i + 1}. *${opt.placeName}*${opt.placeCity ? ` (${opt.placeCity})` : ""} — ${opt.votesCount} ${
            opt.votesCount === 1 ? t("polls.vote_single") : t("polls.vote_plural")
          }`
      ),
      "",
      `👉 ${pollUrl}`,
    ].filter(Boolean);
    return { pollUrl, text: lines.join("\n") };
  }

  if (!isOpen || typeof document === "undefined") return null;

  const sortedPolls = [...polls].sort((a, b) => {
    if (activePollId && a.id === activePollId) return -1;
    if (activePollId && b.id === activePollId) return 1;
    if (a.status !== b.status) return a.status === "open" ? -1 : 1;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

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
        className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border-t sm:border border-slate-200/80 dark:border-slate-800 flex flex-col max-h-[95dvh] sm:max-h-[90dvh] overflow-hidden gm-modal-in"
      >
        <SheetHandle {...sheet.handleHandlers} />

        {/* Cabecera */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/70 dark:border-indigo-800/60 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0 text-xl">
              🗳️
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-slate-100 tracking-tight truncate">
                {t("polls.title")}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {t("polls.subtitle")}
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

        {/* Pestañas */}
        <div className="px-5 sm:px-6 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 bg-[#f8f9ff]/70 dark:bg-slate-900/50 shrink-0">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab("list")}
              className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold transition cursor-pointer ${
                activeTab === "list"
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700"
              }`}
            >
              {t("polls.tab_active")} ({polls.filter((p) => p.status === "open").length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("create")}
              disabled={groupPlaces.length < 2}
              className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold transition cursor-pointer disabled:opacity-40 ${
                activeTab === "create"
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700"
              }`}
            >
              + {t("polls.tab_create")}
            </button>
          </div>
          {activeTab === "list" && (
            <button
              type="button"
              onClick={() => loadPolls(false)}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 hover:text-indigo-600 cursor-pointer"
              title={t("polls.refresh")}
            >
              <span className="material-symbols-outlined text-sm leading-none">refresh</span>
              <span className="hidden sm:inline">{t("polls.refresh")}</span>
            </button>
          )}
        </div>

        {/* Contenido */}
        <div className="p-4 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-6 overflow-y-auto flex-1 space-y-4">
          {activeTab === "create" ? (
            <form onSubmit={handleCreatePoll} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  {t("polls.question_label")}
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={140}
                  placeholder={t("polls.question_placeholder")}
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
              </div>

              <label className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#f8f9ff] dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 cursor-pointer select-none">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {t("polls.allow_multiple")}
                </span>
                <input
                  type="checkbox"
                  checked={allowMultiple}
                  onChange={(e) => setAllowMultiple(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
              </label>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    {t("polls.pick_places")} ({selectedIds.length}/8)
                  </label>
                  {selectedIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedIds([])}
                      className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                    >
                      {t("places.clear_filter")}
                    </button>
                  )}
                </div>

                {selectedIds.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-2.5">
                    {selectedIds.map((id) => {
                      const pl = groupPlaces.find((p) => p.id === id);
                      if (!pl) return null;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() =>
                            setSelectedIds((prev) => prev.filter((item) => item !== id))
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-600 text-white text-[11px] font-bold cursor-pointer"
                        >
                          <span className="truncate max-w-[160px]">{pl.name}</span>
                          <span>✕</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t("polls.search_places_placeholder")}
                  className="w-full px-3.5 py-2 rounded-full border border-slate-200 dark:border-slate-700 bg-[#f8f9ff] dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 mb-2"
                />

                <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                  {filteredCandidates.map((place) => {
                    const checked = selectedIds.includes(place.id);
                    const disabled = !checked && selectedIds.length >= 8;
                    return (
                      <button
                        key={place.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => {
                          setSelectedIds((prev) =>
                            checked
                              ? prev.filter((id) => id !== place.id)
                              : [...prev, place.id]
                          );
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left text-xs transition cursor-pointer disabled:opacity-40 ${
                          checked
                            ? "bg-indigo-50 dark:bg-indigo-950/50 border-indigo-400 dark:border-indigo-700 text-indigo-900 dark:text-indigo-200 font-bold"
                            : "bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-indigo-300"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate font-bold">{place.name}</div>
                          {place.city && (
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                              {place.city} • {place.priceRange}
                            </div>
                          )}
                        </div>
                        <span className="shrink-0 text-sm">
                          {checked ? "☑️" : "⬜"}
                        </span>
                      </button>
                    );
                  })}
                  {filteredCandidates.length === 0 && (
                    <p className="text-xs text-slate-500 text-center py-4">
                      {t("polls.no_group_places")}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveTab("list")}
                  className="px-4 py-2 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {t("common.cancel")}
                </button>
                <button
                  type="submit"
                  disabled={submitting || selectedIds.length < 2}
                  className="px-5 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold shadow-xs transition cursor-pointer disabled:opacity-40"
                >
                  {submitting ? t("common.loading") : t("polls.launch_button")}
                </button>
              </div>
            </form>
          ) : loading ? (
            <div className="py-12 text-center text-xs font-semibold text-slate-500">
              {t("common.loading")}
            </div>
          ) : sortedPolls.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <div className="text-3xl">🗳️</div>
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                {t("polls.empty_title")}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                {groupPlaces.length >= 2
                  ? t("polls.empty_desc")
                  : t("polls.empty_personal_hint")}
              </p>
              {groupPlaces.length >= 2 && (
                <button
                  type="button"
                  onClick={() => setActiveTab("create")}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold cursor-pointer"
                >
                  + {t("polls.tab_create")}
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {sortedPolls.map((poll) => {
                const maxVotes = Math.max(0, ...poll.options.map((o) => o.votesCount));
                const isHighlighted = activePollId === poll.id;
                return (
                  <div
                    key={poll.id}
                    className={`rounded-2xl border p-4 space-y-3 transition ${
                      isHighlighted
                        ? "border-indigo-400 dark:border-indigo-700 bg-indigo-50/40 dark:bg-indigo-950/20"
                        : "border-slate-200/80 dark:border-slate-800 bg-[#f8f9ff]/60 dark:bg-slate-900/60"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap mb-1">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
                              poll.status === "open"
                                ? "bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300"
                                : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                            }`}
                          >
                            {poll.status === "open" ? t("polls.status_open") : t("polls.status_closed")}
                          </span>
                          {poll.groupName && (
                            <span className="px-2 py-0.5 rounded-full bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 text-[10px] font-bold">
                              {poll.groupIcon || "🍻"} {poll.groupName}
                            </span>
                          )}
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
                            • {poll.uniqueVotersCount}{" "}
                            {poll.uniqueVotersCount === 1
                              ? t("polls.voter_single")
                              : t("polls.voter_plural")}
                          </span>
                        </div>
                        <h4 className="font-extrabold text-sm text-slate-900 dark:text-slate-100">
                          {poll.title}
                        </h4>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {t("polls.by_author", { author: poll.createdByName })} •{" "}
                          {poll.allowMultiple ? t("polls.multi_choice") : t("polls.single_choice")}
                        </p>
                      </div>
                    </div>

                    {justCreatedPollId === poll.id && (
                      <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                            {t("polls.just_created_share_hint")}
                          </p>
                          <button
                            type="button"
                            onClick={() => setJustCreatedPollId(null)}
                            className="text-emerald-700 dark:text-emerald-300 text-xs font-bold cursor-pointer"
                            aria-label={t("common.close")}
                          >
                            ✕
                          </button>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <a
                            href={`https://wa.me/?text=${encodeURIComponent(buildPollShareText(poll).text)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold"
                          >
                            <span>💬</span>
                            <span>{t("polls.share_whatsapp_cta")}</span>
                          </a>
                          <button
                            type="button"
                            onClick={async () => {
                              const { text, pollUrl } = buildPollShareText(poll);
                              const result = await shareOrCopy({
                                title: poll.title,
                                text,
                                url: pollUrl,
                              });
                              if (result === "copied") {
                                toast(t("common.share_copied"), { kind: "success" });
                              }
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-xs leading-none text-orange-600">share</span>
                            <span>{t("common.share")}</span>
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const { pollUrl } = buildPollShareText(poll);
                              const ok = await copyText(pollUrl);
                              if (ok) toast(t("polls.link_copied"), { kind: "success" });
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-800 dark:text-emerald-200 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-xs leading-none">link</span>
                            <span>{t("polls.copy_link")}</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Opciones */}
                    <div className="space-y-2">
                      {poll.options.map((opt) => {
                        const pct =
                          poll.totalVotes > 0
                            ? Math.round((opt.votesCount / poll.totalVotes) * 100)
                            : 0;
                        const isWinner = maxVotes > 0 && opt.votesCount === maxVotes;
                        const mapsUrl = getMapsHref({
                          googleMapsUrl: opt.placeGoogleMapsUrl,
                          latitude: opt.placeLatitude,
                          longitude: opt.placeLongitude,
                        });
                        return (
                          <div key={opt.id} className="space-y-1">
                            <button
                              type="button"
                              disabled={poll.status !== "open" || votingOptionId === opt.id}
                              onClick={() => handleToggleVote(poll, opt.id)}
                              className={`w-full relative overflow-hidden rounded-xl border p-2.5 text-left transition ${
                                poll.status === "open" ? "cursor-pointer" : "cursor-default"
                              } ${
                                opt.hasVoted
                                  ? "border-indigo-500 dark:border-indigo-600 bg-white dark:bg-slate-900 shadow-xs"
                                  : "border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 hover:border-indigo-300"
                              }`}
                            >
                              <div
                                className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                                  opt.hasVoted
                                    ? "bg-indigo-100/80 dark:bg-indigo-900/40"
                                    : "bg-slate-100/80 dark:bg-slate-800/60"
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                              <div className="relative flex items-center justify-between gap-2">
                                <div className="min-w-0 flex items-center gap-2">
                                  <span className="text-sm shrink-0">
                                    {opt.hasVoted ? "✅" : isWinner && poll.status === "closed" ? "👑" : "⭕"}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="font-bold text-xs text-slate-900 dark:text-slate-100 truncate flex items-center gap-1">
                                      {isWinner && maxVotes > 0 && <span>🏆</span>}
                                      <span className="truncate">{opt.placeName}</span>
                                    </div>
                                    <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                      {[opt.placeCity, opt.placePriceRange].filter(Boolean).join(" • ")}
                                      {opt.voters.length > 0 && (
                                        <span> · {opt.voters.map((v) => v.name.split(" ")[0]).join(", ")}</span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                                <div className="shrink-0 text-right">
                                  <div className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                                    {opt.votesCount}
                                  </div>
                                  <div className="text-[10px] font-bold text-slate-500">{pct}%</div>
                                </div>
                              </div>
                            </button>
                            <div className="flex items-center gap-3 px-1">
                              {onSelectPlace && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    onSelectPlace(opt.placeId);
                                  }}
                                  className="text-[10px] font-bold text-orange-600 dark:text-orange-400 hover:underline cursor-pointer"
                                >
                                  {t("polls.view_place")}
                                </button>
                              )}
                              {mapsUrl && (
                                <a
                                  href={mapsUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[10px] font-bold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                                >
                                  Maps ↗
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setCalendarTarget({
                                    place: {
                                      name: opt.placeName,
                                      city: opt.placeCity,
                                      address: opt.placeAddress,
                                      googleMapsUrl: opt.placeGoogleMapsUrl,
                                      latitude: opt.placeLatitude,
                                      longitude: opt.placeLongitude,
                                    },
                                    title: `🍽️ ${opt.placeName} (${poll.title})`,
                                  })
                                }
                                className="inline-flex items-center gap-0.5 text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-[12px] leading-none">
                                  calendar_add_on
                                </span>
                                <span>{t("calendar.short_btn")}</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Acciones de votación */}
                    {(() => {
                      const topOptions =
                        maxVotes > 0
                          ? poll.options.filter((o) => o.votesCount === maxVotes)
                          : [];
                      const tiebreakOptionId = tiebreakWinnerByPoll[poll.id];
                      const tiebreakOption = tiebreakOptionId
                        ? poll.options.find((o) => o.id === tiebreakOptionId)
                        : null;

                      return (
                        <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                          {tiebreakOption && topOptions.length >= 2 && (
                            <div className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200/80 dark:border-amber-800/60 text-xs font-bold text-amber-800 dark:text-amber-200 flex items-center gap-1.5">
                              <span>🎉</span>
                              <span>
                                {t("polls.tiebreak_winner", { name: tiebreakOption.placeName })}
                              </span>
                            </div>
                          )}

                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {topOptions.length >= 2 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const pick =
                                      topOptions[randomInt(topOptions.length)];
                                    if (pick) {
                                      setTiebreakWinnerByPoll((prev) => ({
                                        ...prev,
                                        [poll.id]: pick.id,
                                      }));
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 hover:bg-amber-200 dark:bg-amber-950/60 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-200 text-[11px] font-bold cursor-pointer"
                                >
                                  <span>🎲</span>
                                  <span>{t("polls.tiebreak_btn")}</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={async () => {
                                  const { pollUrl } = buildPollShareText(poll);
                                  const ok = await copyText(pollUrl);
                                  if (ok) toast(t("polls.link_copied"), { kind: "success" });
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-indigo-300 cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-xs leading-none">link</span>
                                <span>{t("polls.copy_link")}</span>
                              </button>
                              <a
                                href={`https://wa.me/?text=${encodeURIComponent(buildPollShareText(poll).text)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold"
                              >
                                <span>💬</span>
                                <span>WhatsApp</span>
                              </a>
                              <button
                                type="button"
                                onClick={async () => {
                                  const { text, pollUrl } = buildPollShareText(poll);
                                  const result = await shareOrCopy({
                                    title: poll.title,
                                    text,
                                    url: pollUrl,
                                  });
                                  if (result === "copied") {
                                    toast(t("common.share_copied"), { kind: "success" });
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-orange-300 cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-xs leading-none text-orange-600">share</span>
                                <span>{t("common.share")}</span>
                              </button>
                            </div>

                            {poll.canManage && (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busyPollId === poll.id}
                                  onClick={() => handleToggleClose(poll)}
                                  className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-40"
                                >
                                  {poll.status === "open" ? t("polls.close_poll") : t("polls.reopen_poll")}
                                </button>
                                <button
                                  type="button"
                                  disabled={busyPollId === poll.id}
                                  onClick={() => handleDeletePoll(poll)}
                                  className="px-2.5 py-1 rounded-full bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 text-[11px] font-bold text-rose-600 dark:text-rose-400 cursor-pointer disabled:opacity-40"
                                >
                                  {t("common.delete")}
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      {calendarTarget && (
        <AddToCalendarModal
          isOpen={Boolean(calendarTarget)}
          onClose={() => setCalendarTarget(null)}
          place={calendarTarget.place}
          defaultTitle={calendarTarget.title}
        />
      )}
      <ConfirmDialog
        isOpen={Boolean(pollToDelete)}
        title={t("common.delete")}
        message={t("polls.delete_confirm")}
        confirmLabel={t("common.delete")}
        cancelLabel={t("common.cancel")}
        onConfirm={() => void confirmDeletePoll()}
        onCancel={() => setPollToDelete(null)}
      />
    </div>
  );

  return createPortal(modalContent, document.body);
}
