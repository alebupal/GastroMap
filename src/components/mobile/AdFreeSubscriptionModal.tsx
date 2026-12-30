"use client";

import { useEffect, useState } from "react";
import { AD_FREE_PLANS, type AdFreePlanId } from "@/lib/monetization";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/ui/Toast";
import { useSwipeToClose, SheetHandle } from "@/components/ui/BottomSheet";

interface PurchaseResult {
  ok: boolean;
  reason?: string;
  message?: string;
}

interface AdFreeSubscriptionModalProps {
  isOpen: boolean;
  onClose: () => void;
  isAdFree: boolean;
  onLoadPlanPrices?: () => Promise<Partial<Record<AdFreePlanId, string>>>;
  onPurchasePlan?: (planId: AdFreePlanId) => Promise<boolean | PurchaseResult>;
  onRestorePurchases?: () => Promise<boolean>;
}

const FALLBACK_PLAN_PRICES: Record<AdFreePlanId, string> = {
  monthly: "0,99 €",
  yearly: "6,99 €",
  lifetime: "14,99 €",
};

export function AdFreeSubscriptionModal({
  isOpen,
  onClose,
  isAdFree,
  onLoadPlanPrices,
  onPurchasePlan,
  onRestorePurchases,
}: AdFreeSubscriptionModalProps) {
  const { t } = useT();
  const { toast } = useToast();
  const sheet = useSwipeToClose(onClose, { disabled: !isOpen });
  const [busyPlan, setBusyPlan] = useState<AdFreePlanId | "restore" | null>(null);
  const [livePrices, setLivePrices] = useState<Partial<Record<AdFreePlanId, string>>>({});

  useEffect(() => {
    if (!isOpen || !onLoadPlanPrices) return;
    let active = true;
    onLoadPlanPrices()
      .then((prices) => {
        if (active && prices) setLivePrices(prices);
      })
      .catch(() => {
        /* Mantener precios de referencia si no responde la tienda */
      });
    return () => {
      active = false;
    };
  }, [isOpen, onLoadPlanPrices]);

  if (!isOpen) return null;

  async function handleSelectPlan(planId: AdFreePlanId) {
    if (!onPurchasePlan) {
      toast(t("monetization.play_store_only"), { kind: "info" });
      return;
    }
    setBusyPlan(planId);
    try {
      const result = await onPurchasePlan(planId);
      const normalized: PurchaseResult =
        typeof result === "boolean" ? { ok: result } : result;
      if (normalized.ok) {
        toast(t("monetization.activated_toast"), { kind: "success" });
        onClose();
      } else if (normalized.reason === "play_store_only") {
        toast(t("monetization.play_store_only"), { kind: "info" });
      } else if (normalized.reason === "cancelled") {
        // Usuario canceló la hoja de Google Play: no mostrar error
      } else {
        toast(
          normalized.message || t("monetization.play_store_only"),
          { kind: "error" }
        );
      }
    } catch {
      toast(t("monetization.play_store_only"), { kind: "error" });
    } finally {
      setBusyPlan(null);
    }
  }

  async function handleRestore() {
    if (!onRestorePurchases) {
      toast(t("monetization.play_store_only"), { kind: "info" });
      return;
    }
    setBusyPlan("restore");
    try {
      const restored = await onRestorePurchases();
      toast(
        restored ? t("monetization.restored_toast") : t("monetization.nothing_to_restore"),
        { kind: restored ? "success" : "info" }
      );
      if (restored) onClose();
    } finally {
      setBusyPlan(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[1250] flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t("monetization.title")}
    >
      <div
        ref={sheet.sheetRef}
        style={sheet.sheetStyle}
        {...sheet.sheetHandlers}
        className="w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xl overflow-hidden"
      >
        <SheetHandle {...sheet.handleHandlers} />
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              {t("monetization.title")}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t("monetization.subtitle")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <span className="material-symbols-outlined text-lg leading-none">close</span>
          </button>
        </div>

        <div className="p-5 space-y-3">
          {isAdFree ? (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 text-xs font-bold text-emerald-800 dark:text-emerald-200">
              {t("monetization.active_badge")}
            </div>
          ) : (
            <div className="space-y-2.5">
              {AD_FREE_PLANS.map((plan) => (
                <button
                  key={plan.id}
                  type="button"
                  disabled={busyPlan !== null}
                  onClick={() => handleSelectPlan(plan.id)}
                  className="w-full text-left p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-orange-500 transition flex items-center justify-between gap-3 cursor-pointer disabled:opacity-60"
                >
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      {t(`monetization.plan_${plan.id}_title`)}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {t(`monetization.plan_${plan.id}_desc`)}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-black text-slate-900 dark:text-white leading-tight">
                      {livePrices[plan.id] || FALLBACK_PLAN_PRICES[plan.id]}
                    </div>
                    <div className="text-[11px] font-extrabold text-orange-600">
                      {busyPlan === plan.id ? "..." : t(`monetization.plan_${plan.id}_cta`)}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            disabled={busyPlan !== null}
            onClick={handleRestore}
            className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            {t("monetization.restore_btn")}
          </button>
        </div>
      </div>
    </div>
  );
}
