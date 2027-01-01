"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/client";
import type { PlaceDishItem } from "@/lib/dishes";
import {
  addPlaceDishAction,
  togglePlaceDishVoteAction,
  deletePlaceDishAction,
} from "@/lib/actions/dishes";

interface PlaceDishesSectionProps {
  placeId: string;
  dishes: PlaceDishItem[];
  loading: boolean;
  currentUserId: string;
  isAdmin: boolean;
  canManagePlace?: boolean;
  onDishesChange: (dishes: PlaceDishItem[]) => void;
}

export function PlaceDishesSection({
  placeId,
  dishes,
  loading,
  currentUserId,
  isAdmin,
  canManagePlace = false,
  onDishesChange,
}: PlaceDishesSectionProps) {
  const { t } = useT();
  const [newDish, setNewDish] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  async function handleAddDish(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newDish.trim();
    if (!trimmed || submitting) return;

    setSubmitting(true);
    setErrorMsg(null);
    setInfoMsg(null);

    try {
      const res = await addPlaceDishAction(placeId, trimmed);
      if (res.error) {
        setErrorMsg(res.error);
      } else if (res.dishes) {
        onDishesChange(res.dishes);
        setNewDish("");
        if (res.alreadyExisted) {
          setInfoMsg(t("dishes.already_exists_upvoted"));
        }
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleVote(dishId: string) {
    if (togglingId) return;
    setTogglingId(dishId);
    setErrorMsg(null);
    try {
      const res = await togglePlaceDishVoteAction(dishId);
      if (res.error) {
        setErrorMsg(res.error);
      } else if (res.dishes) {
        onDishesChange(res.dishes);
      }
    } finally {
      setTogglingId(null);
    }
  }

  async function handleDeleteDish(dishId: string) {
    if (togglingId) return;
    setTogglingId(dishId);
    setErrorMsg(null);
    try {
      const res = await deletePlaceDishAction(dishId);
      if (res.error) {
        setErrorMsg(res.error);
      } else if (res.dishes) {
        onDishesChange(res.dishes);
      }
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/70 dark:border-slate-800 p-3.5 sm:p-4 shadow-sm space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-7 h-7 rounded-xl bg-orange-50 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-base leading-none">restaurant_menu</span>
          </span>
          <div className="min-w-0">
            <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-slate-100 leading-tight truncate">
              {t("dishes.title")}
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {t("dishes.subtitle")}
            </p>
          </div>
        </div>
        {dishes.length > 0 && (
          <span className="px-2 py-0.5 rounded-full bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 text-[11px] font-extrabold shrink-0">
            {dishes.length}
          </span>
        )}
      </div>

      {loading ? (
        <p className="text-xs text-slate-400 dark:text-slate-500">{t("dishes.loading")}</p>
      ) : dishes.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400 italic">
          {t("dishes.empty")}
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {dishes.map((dish) => {
            const canDelete = isAdmin || canManagePlace || dish.createdById === currentUserId;
            return (
              <div
                key={dish.id}
                className={`inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full border text-xs transition ${
                  dish.votedByMe
                    ? "bg-orange-50/90 dark:bg-orange-950/40 border-orange-300 dark:border-orange-700/70 text-slate-900 dark:text-slate-100"
                    : "bg-[#f8f9ff] dark:bg-slate-800/70 border-slate-200/80 dark:border-slate-700 text-slate-800 dark:text-slate-200"
                }`}
                title={t("dishes.suggested_by", { name: dish.authorName })}
              >
                <span className="font-bold truncate max-w-[180px] sm:max-w-[240px]">
                  {dish.name}
                </span>

                <button
                  type="button"
                  onClick={() => handleToggleVote(dish.id)}
                  disabled={togglingId === dish.id}
                  aria-label={t("dishes.upvote_aria", { name: dish.name })}
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold transition cursor-pointer active:scale-95 disabled:opacity-50 ${
                    dish.votedByMe
                      ? "bg-orange-600 text-white shadow-sm"
                      : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-orange-600 dark:hover:text-orange-400 border border-slate-200/80 dark:border-slate-700"
                  }`}
                >
                  <span
                    className="material-symbols-outlined leading-none"
                    style={
                      dish.votedByMe
                        ? { fontSize: "12px", fontVariationSettings: "'FILL' 1" }
                        : { fontSize: "12px" }
                    }
                  >
                    thumb_up
                  </span>
                  <span>{dish.votesCount}</span>
                </button>

                {canDelete && (
                  <button
                    type="button"
                    onClick={() => handleDeleteDish(dish.id)}
                    disabled={togglingId === dish.id}
                    title={t("dishes.delete_title")}
                    aria-label={t("dishes.delete_title")}
                    className="w-5 h-5 rounded-full text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 flex items-center justify-center transition cursor-pointer disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-[13px] leading-none">close</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <form onSubmit={handleAddDish} className="flex items-center gap-2 pt-0.5">
        <input
          type="text"
          value={newDish}
          onChange={(e) => {
            setNewDish(e.target.value);
            if (errorMsg) setErrorMsg(null);
            if (infoMsg) setInfoMsg(null);
          }}
          maxLength={120}
          placeholder={t("dishes.input_placeholder")}
          className="flex-1 min-w-0 px-3 py-1.5 rounded-xl bg-[#f8f9ff] dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
        />
        <button
          type="submit"
          disabled={submitting || newDish.trim().length < 2}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-bold text-xs transition cursor-pointer shrink-0"
        >
          <span className="material-symbols-outlined text-sm leading-none">add</span>
          <span>{t("dishes.add_btn")}</span>
        </button>
      </form>

      {errorMsg && (
        <p className="text-[11px] font-semibold text-red-600 dark:text-red-400">{errorMsg}</p>
      )}
      {infoMsg && (
        <p className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">{infoMsg}</p>
      )}
    </div>
  );
}
