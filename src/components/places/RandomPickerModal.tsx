"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import type { PlaceWithDetails } from "@/lib/actions/places";
import { useT } from "@/lib/i18n/client";
import { useSwipeToClose, SheetHandle } from "@/components/ui/BottomSheet";
import { LinkifiedText } from "@/components/ui/LinkifiedText";
import { AddToCalendarModal } from "@/components/places/AddToCalendarModal";
import { OccasionIcon } from "@/components/ui/OccasionIcon";
import {
  buildChainedPlan,
  buildGoogleMapsRouteUrl,
  getTravelTimeEstimates,
} from "@/lib/route-order";
import { randomInt } from "@/lib/random";
import { shareOrCopy } from "@/lib/clipboard";
import { getMapsHref } from "@/lib/maps";
import {
  downloadPlaceShareCardPng,
  downloadPlanShareCardPng,
} from "@/lib/share-card-image";

interface RandomPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  places: PlaceWithDetails[];
  occasionsList?: Array<{ id: string; name: string; icon: string }>;
  onSelectOnMap?: (placeId: string) => void;
  onSelectInList?: (placeId: string) => void;
  canSendToPoll?: boolean;
  onSendToPoll?: (placeIds: string[]) => void;
}

function formatPriceLabel(priceRange: string | null | undefined, fallback: string) {
  switch (priceRange) {
    case "€":
      return "< 20 €";
    case "€€":
      return "20-30 €";
    case "€€€":
      return "30-40 €";
    case "€€€€":
      return "> 40 €";
    default:
      return fallback;
  }
}

export function RandomPickerModal({
  isOpen,
  onClose,
  places,
  occasionsList = [],
  onSelectOnMap,
  onSelectInList,
  canSendToPoll = false,
  onSendToPoll,
}: RandomPickerModalProps) {
  const { t } = useT();
  const sheet = useSwipeToClose(onClose, { disabled: !isOpen });
  const [selectedPlace, setSelectedPlace] = useState<PlaceWithDetails | null>(null);
  const [isSpinning, setIsSpinning] = useState(false);
  const [excludeVisited, setExcludeVisited] = useState(false);
  const [excludeLowRated, setExcludeLowRated] = useState(true);
  const [onlyHighRated, setOnlyHighRated] = useState(false);
  const [seenIds, setSeenIds] = useState<string[]>([]);
  const [mode, setMode] = useState<"roulette" | "tournament" | "chain">("roulette");
  const [bracketRound, setBracketRound] = useState<PlaceWithDetails[]>([]);
  const [nextRound, setNextRound] = useState<PlaceWithDetails[]>([]);
  const [pairIndex, setPairIndex] = useState(0);
  const [roundNumber, setRoundNumber] = useState(1);
  const [tournamentWinner, setTournamentWinner] = useState<PlaceWithDetails | null>(null);
  const [tournamentFinalists, setTournamentFinalists] = useState<string[]>([]);
  const [showCalendarModal, setShowCalendarModal] = useState(false);
  const [chainSteps, setChainSteps] = useState<string[]>([]);
  const [chainSeed, setChainSeed] = useState(0);

  const eligiblePlaces = useMemo(() => {
    return places.filter((p) => {
      if (excludeVisited && p.personalStatus === "visited") return false;
      if (excludeLowRated && p.rating !== null && p.rating !== undefined && p.rating < 5) {
        return false;
      }
      if (onlyHighRated) {
        const isGood =
          Boolean(p.isFavorite) ||
          (p.rating != null && p.rating >= 8) ||
          (p.groupRatingAvg != null && p.groupRatingAvg >= 8);
        if (!isGood) return false;
      }
      return true;
    });
  }, [places, excludeVisited, excludeLowRated, onlyHighRated]);

  const pollCandidateIds = useMemo(() => {
    const targetGroupId =
      selectedPlace?.groupId || eligiblePlaces.find((p) => Boolean(p.groupId) && !p.isClosed)?.groupId;
    if (!targetGroupId) return [];
    const sameGroup = eligiblePlaces.filter(
      (p) => p.groupId === targetGroupId && !p.isClosed
    );
    if (sameGroup.length < 2) return [];
    const orderedIds: string[] = [];
    if (mode === "tournament") {
      for (const id of tournamentFinalists) {
        if (!orderedIds.includes(id) && sameGroup.some((p) => p.id === id)) {
          orderedIds.push(id);
        }
      }
    }
    if (selectedPlace && selectedPlace.groupId === targetGroupId && !selectedPlace.isClosed) {
      if (!orderedIds.includes(selectedPlace.id)) {
        orderedIds.push(selectedPlace.id);
      }
    }
    for (const id of seenIds) {
      if (!orderedIds.includes(id) && sameGroup.some((p) => p.id === id)) {
        orderedIds.push(id);
      }
    }
    for (const p of sameGroup) {
      if (!orderedIds.includes(p.id)) {
        orderedIds.push(p.id);
      }
      if (orderedIds.length >= 5) break;
    }
    return orderedIds.slice(0, 5);
  }, [eligiblePlaces, selectedPlace, seenIds, mode, tournamentFinalists]);

  function startTournament(pool: PlaceWithDetails[] = eligiblePlaces) {
    if (pool.length < 2) {
      setBracketRound([]);
      setNextRound([]);
      setPairIndex(0);
      setRoundNumber(1);
      setTournamentWinner(null);
      setTournamentFinalists([]);
      return;
    }
    const shuffled = [...pool];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const bracketSize = Math.min(8, shuffled.length);
    setBracketRound(shuffled.slice(0, bracketSize));
    setNextRound([]);
    setPairIndex(0);
    setRoundNumber(1);
    setTournamentWinner(null);
    setTournamentFinalists([]);
  }

  function pickTournamentOption(winner: PlaceWithDetails, loser: PlaceWithDetails) {
    const updatedNext = [...nextRound, winner];
    if (bracketRound.length === 2 && pairIndex === 0) {
      setTournamentFinalists([winner.id, loser.id]);
    }
    const nextPair = pairIndex + 2;
    if (nextPair + 1 < bracketRound.length) {
      setNextRound(updatedNext);
      setPairIndex(nextPair);
      return;
    }
    if (nextPair < bracketRound.length) {
      updatedNext.push(bracketRound[nextPair]);
    }
    if (updatedNext.length <= 1) {
      const champion = updatedNext[0] || winner;
      setTournamentWinner(champion);
      setSelectedPlace(champion);
      setNextRound([]);
      setPairIndex(0);
      return;
    }
    setBracketRound(updatedNext);
    setNextRound([]);
    setPairIndex(0);
    setRoundNumber((r) => r + 1);
  }

  const spinIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (spinIntervalRef.current) {
        clearInterval(spinIntervalRef.current);
        spinIntervalRef.current = null;
      }
    };
  }, [isOpen, mode, excludeVisited, excludeLowRated]);

  function spin(pool: PlaceWithDetails[] = eligiblePlaces, currentSeen: string[] = seenIds) {
    if (spinIntervalRef.current) {
      clearInterval(spinIntervalRef.current);
      spinIntervalRef.current = null;
    }
    if (pool.length === 0) {
      setIsSpinning(false);
      setSelectedPlace(null);
      return;
    }
    // Evitar repetir los ya descartados en esta sesión hasta agotar candidatos
    const unseen = pool.filter((p) => !currentSeen.includes(p.id));
    const effectivePool = unseen.length > 0 ? unseen : pool;
    const resetRound = unseen.length === 0;

    setIsSpinning(true);

    let counter = 0;
    const totalFlips = 12;
    const interval = setInterval(() => {
      const animSource = pool.length > 1 ? pool : effectivePool;
      const randomIndex = randomInt(animSource.length);
      const candidate =
        counter >= totalFlips - 1
          ? effectivePool[randomInt(effectivePool.length)]
          : animSource[randomIndex];
      setSelectedPlace(candidate);
      counter++;

      if (counter >= totalFlips) {
        clearInterval(interval);
        if (spinIntervalRef.current === interval) {
          spinIntervalRef.current = null;
        }
        setIsSpinning(false);
        setSeenIds(resetRound ? [candidate.id] : [...currentSeen, candidate.id]);
      }
    }, 85);
    spinIntervalRef.current = interval;
  }

  const occasionMap = useMemo(() => {
    const map = new Map<string, { id: string; name: string; icon: string }>();
    for (const o of occasionsList) map.set(o.id, o);
    return map;
  }, [occasionsList]);

  const availableChainOccasions = useMemo(() => {
    return occasionsList.filter((o) =>
      eligiblePlaces.some((p) => !p.isClosed && p.occasions.includes(o.id))
    );
  }, [occasionsList, eligiblePlaces]);

  const defaultChainSteps = useMemo(() => {
    const availIds = new Set(availableChainOccasions.map((o) => o.id));
    const preferred = ["tapear", "comer", "copas"].filter((id) => availIds.has(id));
    if (preferred.length >= 2) return preferred;
    return availableChainOccasions.slice(0, 3).map((o) => o.id);
  }, [availableChainOccasions]);

  const activeChainSteps =
    chainSteps.length >= 2 ? chainSteps : defaultChainSteps;

  const chainResult = useMemo(
    () => buildChainedPlan(eligiblePlaces, activeChainSteps, chainSeed),
    [eligiblePlaces, activeChainSteps, chainSeed]
  );

  const chainRouteUrl = useMemo(
    () =>
      chainResult
        ? buildGoogleMapsRouteUrl(chainResult.stops.map((s) => s.place))
        : null,
    [chainResult]
  );

  useEffect(() => {
    if (isOpen) {
      setSeenIds([]);
      setMode("roulette");
      setTournamentWinner(null);
      setChainSeed(0);
      setChainSteps([]);
      spin(eligiblePlaces, []);
      startTournament(eligiblePlaces);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, excludeVisited, excludeLowRated, onlyHighRated]);

  useEffect(() => {
    if (!isOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const initials = selectedPlace
    ? selectedPlace.name
      .split(/\s+/)
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase()
    : "GM";

  return (
    <div
      style={sheet.backdropStyle}
      className="fixed inset-0 !mt-0 z-[1100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/70 backdrop-blur-sm gm-backdrop-in text-left"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={sheet.sheetRef}
        style={sheet.sheetStyle}
        {...sheet.sheetHandlers}
        className="relative w-full max-w-lg max-h-[94dvh] sm:max-h-[92dvh] bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border-t sm:border border-slate-200/80 dark:border-slate-800 flex flex-col overflow-hidden gm-modal-in"
      >
        <SheetHandle {...sheet.handleHandlers} />
        {/* Brillo cálido decorativo superior derecho */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -right-16 w-48 h-48 rounded-full bg-orange-200/40 dark:bg-orange-900/20 blur-3xl"
        />

        {/* Cabecera fija fuera del scroll */}
        <div className="relative shrink-0 px-4 sm:px-6 pt-3 pb-3 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-orange-100/90 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 text-[10px] font-black uppercase tracking-wider">
              <span
                className={`material-symbols-outlined text-xs leading-none ${isSpinning ? "animate-spin" : ""}`}
              >
                {mode === "tournament"
                  ? "swords"
                  : mode === "chain"
                    ? "route"
                    : "casino"}
              </span>
              <span>{t("ui.indecision_mode")}</span>
            </span>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-slate-100 tracking-tight mt-2">
              {t("random.title")}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t("random.subtitle", { count: eligiblePlaces.length })}
            </p>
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

        <div className="relative overflow-y-auto flex-1 p-4 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-6 space-y-4 sm:space-y-5">

        {/* Selector Ruleta vs Torneo 1 vs 1 vs Plan Encadenado */}
        <div className="grid grid-cols-3 p-1 rounded-full bg-[#f2f3ff] dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70 gap-1">
          <button
            type="button"
            onClick={() => {
              setMode("roulette");
              if (!selectedPlace && eligiblePlaces.length > 0) {
                spin(eligiblePlaces, seenIds);
              }
            }}
            className={`py-1.5 px-2 rounded-full text-[11px] sm:text-xs font-extrabold transition cursor-pointer flex items-center justify-center gap-1 min-w-0 ${
              mode === "roulette"
                ? "bg-white dark:bg-slate-900 text-orange-600 dark:text-orange-400 shadow-xs"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <span>🎰</span>
            <span className="truncate">{t("random.mode_roulette")}</span>
          </button>
          <button
            type="button"
            disabled={eligiblePlaces.length < 2}
            onClick={() => {
              setMode("tournament");
              startTournament(eligiblePlaces);
            }}
            className={`py-1.5 px-2 rounded-full text-[11px] sm:text-xs font-extrabold transition cursor-pointer disabled:opacity-40 flex items-center justify-center gap-1 min-w-0 ${
              mode === "tournament"
                ? "bg-orange-600 text-white shadow-xs"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <span>🥊</span>
            <span className="truncate">{t("random.mode_tournament")}</span>
          </button>
          <button
            type="button"
            disabled={availableChainOccasions.length < 2 || eligiblePlaces.length < 2}
            onClick={() => {
              setMode("chain");
              if (chainSteps.length < 2) setChainSteps(defaultChainSteps);
            }}
            className={`py-1.5 px-2 rounded-full text-[11px] sm:text-xs font-extrabold transition cursor-pointer disabled:opacity-40 flex items-center justify-center gap-1 min-w-0 ${
              mode === "chain"
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <span>🌙</span>
            <span className="truncate">{t("random.mode_chain")}</span>
          </button>
        </div>

        {/* Resumen compacto de filtros */}
        <div className="relative flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#f2f3ff] dark:bg-slate-800 text-slate-700 dark:text-slate-200">
              <span className="material-symbols-outlined text-xs text-orange-600">location_on</span>
              <span>{t("random.available_places", { count: eligiblePlaces.length })}</span>
            </span>
            {excludeVisited && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-100/90 dark:bg-orange-950/60 text-orange-800 dark:text-orange-300">
                <span className="material-symbols-outlined text-xs leading-none">auto_awesome</span>
                <span>{t("random.only_unexplored")}</span>
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="font-bold text-orange-600 dark:text-orange-400 hover:underline cursor-pointer text-[11px] shrink-0"
          >
            {t("ui.modify_filters")}
          </button>
        </div>

        {/* Modo Plan Encadenado, Torneo 1 vs 1 o Ruleta */}
        {mode === "chain" ? (
          <div className="space-y-3">
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              {t("random.chain_subtitle")}
            </p>

            {/* Selectores de etapas */}
            <div className="space-y-2 p-3 rounded-2xl bg-[#f8f9ff] dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800">
              {activeChainSteps.map((occId, stepIdx) => (
                <div key={`${stepIdx}-${occId}`} className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-indigo-600 text-white text-[11px] font-black flex items-center justify-center shrink-0">
                    {stepIdx + 1}
                  </span>
                  <select
                    value={occId}
                    onChange={(e) => {
                      const next = [...activeChainSteps];
                      next[stepIdx] = e.target.value;
                      setChainSteps(next);
                      setChainSeed(0);
                    }}
                    className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100"
                  >
                    {availableChainOccasions.map((occ) => (
                      <option key={occ.id} value={occ.id}>
                        {occ.name}
                      </option>
                    ))}
                  </select>
                  {activeChainSteps.length > 2 && stepIdx === activeChainSteps.length - 1 && (
                    <button
                      type="button"
                      onClick={() => setChainSteps(activeChainSteps.slice(0, 2))}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                      aria-label={t("random.chain_remove_step")}
                      title={t("random.chain_remove_step")}
                    >
                      <span className="material-symbols-outlined text-sm leading-none">close</span>
                    </button>
                  )}
                </div>
              ))}
              {activeChainSteps.length < 3 && availableChainOccasions.length >= 3 && (
                <button
                  type="button"
                  onClick={() => {
                    const unused =
                      availableChainOccasions.find((o) => !activeChainSteps.includes(o.id)) ||
                      availableChainOccasions[0];
                    if (unused) {
                      setChainSteps([...activeChainSteps, unused.id]);
                      setChainSeed(0);
                    }
                  }}
                  className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer pl-8"
                >
                  + {t("random.chain_add_step")}
                </button>
              )}
            </div>

            {chainResult ? (
              <div className="space-y-2.5">
                {chainResult.stops.map((stop, idx) => {
                  const occInfo = occasionMap.get(stop.occasionId);
                  const eta =
                    stop.legMetersFromPrev !== null
                      ? getTravelTimeEstimates(stop.legMetersFromPrev)
                      : null;
                  return (
                    <div key={`${stop.place.id}-${idx}`} className="space-y-1.5">
                      {stop.legMetersFromPrev !== null && eta && (
                        <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                          <span>↓</span>
                          <span>
                            {stop.legMetersFromPrev < 1000
                              ? `${stop.legMetersFromPrev} m`
                              : `${(stop.legMetersFromPrev / 1000).toFixed(1)} km`}
                          </span>
                          <span>·</span>
                          <span>{t("cards.eta_walk", { time: eta.walkText })}</span>
                          <span>·</span>
                          <span>{t("cards.eta_drive", { time: eta.driveText })}</span>
                        </div>
                      )}
                      <div className="p-3 rounded-2xl bg-[#f8f9ff] dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 flex items-center justify-between gap-2.5">
                        <div className="min-w-0 flex-1">
                          <div className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                            {occInfo && (
                              <OccasionIcon icon={occInfo.icon} msClassName="text-[12px]" />
                            )}
                            <span>
                              {idx + 1}. {occInfo?.name || stop.occasionId}
                            </span>
                          </div>
                          <h4 className="font-extrabold text-sm text-slate-900 dark:text-slate-100 truncate">
                            {stop.place.name}
                          </h4>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {[stop.place.city || stop.place.address, formatPriceLabel(stop.place.priceRange, t("random.free_price"))]
                              .filter(Boolean)
                              .join(" • ")}
                          </p>
                        </div>
                        {onSelectOnMap && (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectOnMap(stop.place.id);
                              onClose();
                            }}
                            className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-orange-600 hover:bg-orange-50 cursor-pointer shrink-0"
                            title={t("random.view_on_map")}
                          >
                            <span className="material-symbols-outlined text-base leading-none">
                              map
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}

                {chainResult.totalMeters > 0 && (
                  <div className="text-center text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    {t("random.chain_total_distance", {
                      distance:
                        chainResult.totalMeters < 1000
                          ? `${chainResult.totalMeters} m`
                          : `${(chainResult.totalMeters / 1000).toFixed(1)} km`,
                    })}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setChainSeed((s) => s + 1)}
                    className="py-2.5 px-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs transition cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <span>🔄</span>
                    <span>{t("random.chain_reroll")}</span>
                  </button>
                  {chainRouteUrl && (
                    <a
                      href={chainRouteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-2.5 px-3 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-xs transition flex items-center justify-center gap-1.5"
                    >
                      <span className="material-symbols-outlined text-sm leading-none">
                        directions
                      </span>
                      <span className="truncate">{t("random.chain_open_route")}</span>
                    </a>
                  )}
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      [
                        `🌙 *${t("random.chain_whatsapp_header")}*`,
                        "",
                        ...chainResult.stops.map((st, idx) => {
                          const occLabel = occasionMap.get(st.occasionId)?.name || st.occasionId;
                          return `${idx + 1}. *${occLabel}*: ${st.place.name}${
                            st.place.city ? ` (${st.place.city})` : ""
                          }`;
                        }),
                        chainRouteUrl ? `\n🗺️ ${chainRouteUrl}` : "",
                      ]
                        .filter(Boolean)
                        .join("\n")
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-2.5 px-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs transition flex items-center justify-center gap-1.5"
                  >
                    <span>💬</span>
                    <span>{t("random.chain_share_whatsapp")}</span>
                  </a>
                  <button
                    type="button"
                    onClick={async () => {
                      const msg = [
                        `🌙 ${t("random.chain_whatsapp_header")}`,
                        "",
                        ...chainResult.stops.map((st, idx) => {
                          const occLabel = occasionMap.get(st.occasionId)?.name || st.occasionId;
                          return `${idx + 1}. ${occLabel}: ${st.place.name}${
                            st.place.city ? ` (${st.place.city})` : ""
                          }`;
                        }),
                        chainRouteUrl ? `\n🗺️ ${chainRouteUrl}` : "",
                      ]
                        .filter(Boolean)
                        .join("\n");
                      await shareOrCopy({
                        title: t("random.chain_whatsapp_header"),
                        text: msg,
                      });
                    }}
                    className="py-2.5 px-3 rounded-2xl bg-[#f2f3ff] hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold text-xs transition cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <span className="material-symbols-outlined text-sm text-orange-600 leading-none">
                      share
                    </span>
                    <span>{t("common.share")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadPlanShareCardPng(
                        chainResult.stops.map((st) => ({
                          occasionLabel: occasionMap.get(st.occasionId)?.name || st.occasionId,
                          name: st.place.name,
                          city: st.place.city,
                          priceRange: st.place.priceRange,
                        })),
                        t("random.chain_whatsapp_header")
                      )
                    }
                    className="sm:col-span-2 py-2.5 px-3 rounded-2xl bg-[#f2f3ff] hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold text-xs transition cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <span className="material-symbols-outlined text-sm text-amber-600 leading-none">
                      download
                    </span>
                    <span>{t("cards.share_image_png")}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-[#f8f9ff] dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 p-6 text-center text-xs text-slate-500">
                {t("random.chain_no_match")}
              </div>
            )}
          </div>
        ) : mode === "tournament" && !tournamentWinner ? (
          bracketRound.length >= 2 && pairIndex + 1 < bracketRound.length ? (() => {
            const left = bracketRound[pairIndex];
            const right = bracketRound[pairIndex + 1];
            const totalMatches = Math.floor(bracketRound.length / 2);
            const currentMatch = Math.floor(pairIndex / 2) + 1;
            const isFinal = bracketRound.length === 2;
            const contenders: Array<{ candidate: PlaceWithDetails; opponent: PlaceWithDetails }> = [
              { candidate: left, opponent: right },
              { candidate: right, opponent: left },
            ];
            return (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-[11px] font-extrabold">
                    <span>{isFinal ? "🏆" : "🥊"}</span>
                    <span>
                      {isFinal
                        ? t("random.tournament_final")
                        : t("random.tournament_round", {
                            round: roundNumber,
                            match: currentMatch,
                            total: totalMatches,
                          })}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => startTournament(eligiblePlaces)}
                    className="text-[11px] font-bold text-slate-500 hover:text-orange-600 cursor-pointer"
                  >
                    🔄 {t("random.tournament_restart")}
                  </button>
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium text-center">
                  {t("random.tournament_pick_prompt")}
                </p>

                <div className="relative grid grid-cols-1 sm:grid-cols-2 gap-3 items-stretch">
                  {contenders.map(({ candidate, opponent }, idx) => (
                    <button
                      key={candidate.id}
                      type="button"
                      onClick={() => pickTournamentOption(candidate, opponent)}
                      className="group text-left rounded-2xl bg-[#f8f9ff] dark:bg-slate-800/70 hover:bg-orange-50/70 dark:hover:bg-orange-950/30 border-2 border-slate-200/80 dark:border-slate-700/80 hover:border-orange-500 p-4 flex flex-col justify-between gap-2.5 transition active:scale-[0.98] cursor-pointer"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <span className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-black text-orange-600">
                            {idx === 0 ? "A" : "B"}
                          </span>
                          {candidate.rating != null && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-black">
                              ★ {candidate.rating}/10
                            </span>
                          )}
                        </div>
                        <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-slate-100 leading-tight line-clamp-2 group-hover:text-orange-600 dark:group-hover:text-orange-400 transition-colors">
                          {candidate.name}
                        </h3>
                        {(candidate.city || candidate.address) && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            📍 {candidate.city || candidate.address}
                          </p>
                        )}
                      </div>

                      <div className="space-y-2">
                        {candidate.notes && (
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 italic">
                            {candidate.notes}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-1 text-[10px] font-bold">
                          <span className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
                            {formatPriceLabel(candidate.priceRange, t("random.free_price"))}
                          </span>
                          {candidate.occasions.slice(0, 2).map((occ) => (
                            <span
                              key={occ}
                              className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                            >
                              {occasionMap.get(occ)?.name || occ}
                            </span>
                          ))}
                        </div>
                      </div>
                    </button>
                  ))}
                  <div
                    aria-hidden="true"
                    className="hidden sm:flex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-orange-600 text-white text-[10px] font-black items-center justify-center shadow-md pointer-events-none"
                  >
                    VS
                  </div>
                </div>
              </div>
            );
          })() : (
            <div className="rounded-2xl bg-[#f8f9ff] dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 p-8 text-center">
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                {t("random.no_places")}
              </p>
            </div>
          )
        ) : (mode === "tournament" ? tournamentWinner : selectedPlace) ? (() => {
          const displayedPlace = (mode === "tournament" ? tournamentWinner : selectedPlace)!;
          const displayedInitials = displayedPlace.name
            .split(/\s+/)
            .map((w) => w[0])
            .join("")
            .slice(0, 2)
            .toUpperCase();
          return (
          <div className="relative">
            {mode === "tournament" && tournamentWinner && (
              <div className="mb-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[11px] font-black">
                <span>🏆</span>
                <span>{t("random.tournament_winner_badge")}</span>
              </div>
            )}
            <div
              key={isSpinning ? "spinning" : `winner-${displayedPlace.id}`}
              className={`rounded-2xl bg-[#f8f9ff] dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 p-4 sm:p-5 space-y-3.5 transition-all duration-150 ${isSpinning ? "scale-[0.98] opacity-75 blur-[0.5px]" : "gm-winner-reveal"
                }`}
            >
              <div className="flex items-start gap-3">
                {/* Avatar de iniciales naranja oficial con insignia de cubiertos */}
                <div className="relative w-12 h-12 sm:w-16 sm:h-16 rounded-2xl bg-orange-600 text-white font-black text-lg sm:text-2xl flex items-center justify-center shrink-0 shadow-md shadow-orange-600/20">
                  {displayedInitials || initials}
                  <span className="absolute -bottom-1.5 -right-1.5 w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-orange-600 flex items-center justify-center shadow-xs">
                    <span className="material-symbols-outlined text-[11px] sm:text-xs leading-none">restaurant</span>
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100 leading-tight line-clamp-2">
                      {displayedPlace.name}
                    </h3>
                    {displayedPlace.rating !== null && displayedPlace.rating !== undefined && (
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-black shrink-0">
                        ★ {displayedPlace.rating}/10
                      </span>
                    )}
                  </div>

                  {(displayedPlace.city || displayedPlace.address) && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1 truncate">
                      <span className="material-symbols-outlined text-xs text-slate-400 shrink-0">near_me</span>
                      <span className="truncate">
                        {displayedPlace.address || displayedPlace.city}
                        {displayedPlace.address && displayedPlace.city && !displayedPlace.address.includes(displayedPlace.city)
                          ? `, ${displayedPlace.city}`
                          : ""}
                      </span>
                    </p>
                  )}

                  {/* Chips de precio, ocasiones y comunidad */}
                  <div className="flex flex-wrap items-center gap-1.5 mt-2.5 text-[10px] font-bold">
                    <span className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200">
                      {formatPriceLabel(displayedPlace.priceRange, t("random.free_price"))}
                    </span>
                    {displayedPlace.occasions.slice(0, 2).map((occ) => (
                      <span
                        key={occ}
                        className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                      >
                        {occ}
                      </span>
                    ))}
                    {displayedPlace.isFavorite ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                        <span className="material-symbols-outlined text-xs leading-none">star</span>
                        <span>{t("ui.in_favorites")}</span>
                      </span>
                    ) : displayedPlace.personalStatus === "visited" ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300">
                        <span className="material-symbols-outlined text-xs leading-none">check_circle</span>
                        <span>{t("ui.already_tried")}</span>
                      </span>
                    ) : displayedPlace.personalStatus === "pending" ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                        <span className="material-symbols-outlined text-xs leading-none">schedule</span>
                        <span>{t("ui.in_wishlist")}</span>
                      </span>
                    ) : !displayedPlace.communityPublished ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                        <span className="material-symbols-outlined text-xs leading-none">lock</span>
                        <span>{t("ui.private_card")}</span>
                      </span>
                    ) : (displayedPlace.commentsCount || 0) > 0 ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300">
                        <span className="material-symbols-outlined text-xs leading-none">chat_bubble</span>
                        <span>
                          {displayedPlace.commentsCount} {t("compare.comments").toLowerCase()}
                        </span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/60 text-orange-800 dark:text-orange-300">
                        <span className="material-symbols-outlined text-xs leading-none">auto_awesome</span>
                        <span>{t("places.unexplored")}</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Notas / recomendaciones del sitio */}
              {displayedPlace.notes && (
                <div className="rounded-xl bg-white dark:bg-slate-900/90 border border-slate-200/70 dark:border-slate-700/70 p-3 flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0 mt-0.5">
                    <span className="material-symbols-outlined text-sm leading-none">restaurant_menu</span>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                      {t("random.notes_heading")}
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5 leading-relaxed line-clamp-3">
                      <LinkifiedText text={displayedPlace.notes} />
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
          );
        })() : (
          <div className="rounded-2xl bg-[#f8f9ff] dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 p-8 text-center">
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              {t("random.no_places")}
            </p>
          </div>
        )}

        {/* Botón principal ¡Girar de nuevo! o Nuevo torneo */}
        {mode !== "chain" && (
        <div className="space-y-2.5">
          {mode === "tournament" ? (
            tournamentWinner && (
              <button
                type="button"
                onClick={() => startTournament(eligiblePlaces)}
                disabled={eligiblePlaces.length < 2}
                className="w-full py-3.5 px-5 rounded-full font-extrabold text-sm bg-orange-600 hover:bg-orange-700 text-white shadow-md shadow-orange-600/25 transition active:scale-[0.99] cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <span>🥊</span>
                <span>{t("random.tournament_restart")}</span>
              </button>
            )
          ) : (
            <button
              type="button"
              onClick={() => spin()}
              disabled={isSpinning || eligiblePlaces.length === 0}
              className="w-full py-3.5 px-5 rounded-full font-extrabold text-sm bg-orange-600 hover:bg-orange-700 text-white shadow-md shadow-orange-600/25 transition active:scale-[0.99] cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <span className={`material-symbols-outlined text-lg leading-none ${isSpinning ? "animate-spin" : ""}`}>
                casino
              </span>
              <span>{isSpinning ? t("random.spinning") : t("random.spin_button")}</span>
            </button>
          )}

          {/* Botones secundarios cuando hay un local ganador/seleccionado */}
          {(mode === "roulette" ? selectedPlace : tournamentWinner) && (() => {
            const actionPlace = (mode === "roulette" ? selectedPlace : tournamentWinner)!;
            return (
            <div className="grid grid-cols-2 gap-2">
              {onSelectOnMap && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectOnMap(actionPlace.id);
                    onClose();
                  }}
                  className="py-2.5 px-3 rounded-2xl font-bold text-xs bg-[#f2f3ff] hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-sm text-orange-600 leading-none shrink-0">map</span>
                  <span>{t("random.view_on_map")}</span>
                </button>
              )}

              {onSelectInList && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectInList(actionPlace.id);
                    onClose();
                  }}
                  className="py-2.5 px-3 rounded-2xl font-bold text-xs bg-[#f2f3ff] hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-sm text-slate-600 dark:text-slate-300 leading-none shrink-0">list_alt</span>
                  <span>{t("random.view_in_list")}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowCalendarModal(true)}
                className="py-2.5 px-3 rounded-2xl font-bold text-xs bg-[#f2f3ff] hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span className="material-symbols-outlined text-sm text-indigo-600 leading-none shrink-0">calendar_add_on</span>
                <span>{t("calendar.short_btn")}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  downloadPlaceShareCardPng(
                    {
                      name: actionPlace.name,
                      city: actionPlace.city,
                      country: actionPlace.country,
                      address: actionPlace.address,
                      priceRange: actionPlace.priceRange,
                      rating: actionPlace.rating,
                      notes: actionPlace.notes,
                      tags: actionPlace.tags,
                    },
                    actionPlace.occasions[0]
                      ? occasionMap.get(actionPlace.occasions[0])?.name
                      : undefined
                  )
                }
                className="py-2.5 px-3 rounded-2xl font-bold text-xs bg-[#f2f3ff] hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span className="material-symbols-outlined text-sm text-amber-600 leading-none shrink-0">download</span>
                <span>{t("cards.share_image_png")}</span>
              </button>

              {(() => {
                const mapsHref = getMapsHref(actionPlace);
                return mapsHref ? (
                  <a
                    href={mapsHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-2.5 px-3 rounded-2xl font-bold text-xs bg-[#f2f3ff] hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition flex items-center justify-center gap-1.5"
                  >
                    <span className="material-symbols-outlined text-sm text-emerald-600 leading-none shrink-0">open_in_new</span>
                    <span>Maps</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={onClose}
                    className="py-2.5 px-3 rounded-2xl font-bold text-xs bg-[#f2f3ff] hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <span>{t("common.close")}</span>
                  </button>
                );
              })()}
            </div>
            );
          })()}

          {canSendToPoll && onSendToPoll && pollCandidateIds.length >= 2 && (
            <button
              type="button"
              onClick={() => onSendToPoll(pollCandidateIds)}
              className="w-full py-2 px-3 rounded-2xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:hover:bg-indigo-900/60 border border-indigo-200/80 dark:border-indigo-800/60 text-indigo-700 dark:text-indigo-300 font-bold text-xs transition cursor-pointer flex items-center justify-center gap-1.5"
            >
              <span>🗳️</span>
              <span>{t("random.send_to_poll")} ({pollCandidateIds.length})</span>
            </button>
          )}
        </div>
        )}

        {/* Interruptores inferiores de preferencia */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 font-medium">
              <span className="material-symbols-outlined text-base text-slate-400 leading-none">history</span>
              <span>{t("ui.exclude_visited")}</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={excludeVisited}
              onClick={() => setExcludeVisited((prev) => !prev)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${excludeVisited ? "bg-orange-600" : "bg-slate-300 dark:bg-slate-700"
                }`}
              aria-label={t("ui.exclude_visited")}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition duration-200 ${excludeVisited ? "translate-x-5" : "translate-x-0"
                  }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 font-medium">
              <span className="material-symbols-outlined text-base text-slate-400 leading-none">thumb_down</span>
              <span>{t("random.exclude_low_rated")}</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={excludeLowRated}
              onClick={() => setExcludeLowRated((prev) => !prev)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${excludeLowRated ? "bg-orange-600" : "bg-slate-300 dark:bg-slate-700"
                }`}
              aria-label={t("random.exclude_low_rated")}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition duration-200 ${excludeLowRated ? "translate-x-5" : "translate-x-0"
                  }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 font-medium">
              <span className="material-symbols-outlined text-base text-amber-500 leading-none">star</span>
              <span>{t("random.only_high_rated")}</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={onlyHighRated}
              onClick={() => setOnlyHighRated((prev) => !prev)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${onlyHighRated ? "bg-orange-600" : "bg-slate-300 dark:bg-slate-700"
                }`}
              aria-label={t("random.only_high_rated")}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition duration-200 ${onlyHighRated ? "translate-x-5" : "translate-x-0"
                  }`}
              />
            </button>
          </div>
        </div>
        </div>
      </div>
      {showCalendarModal && (mode === "roulette" ? selectedPlace : tournamentWinner) && (() => {
        const calendarTarget = (mode === "roulette" ? selectedPlace : tournamentWinner)!;
        return (
          <AddToCalendarModal
            isOpen={showCalendarModal}
            onClose={() => setShowCalendarModal(false)}
            place={{
              name: calendarTarget.name,
              city: calendarTarget.city,
              address: calendarTarget.address,
              googleMapsUrl: calendarTarget.googleMapsUrl,
              latitude: calendarTarget.latitude,
              longitude: calendarTarget.longitude,
              notes: calendarTarget.notes,
            }}
          />
        );
      })()}
    </div>
  );
}
