"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { urlBase64ToUint8Array } from "@/lib/push-validation";

export function PushNotificationCard() {
  const { t } = useT();
  const [supported, setSupported] = useState<boolean>(false);
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [subscribed, setSubscribed] = useState(false);
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [notifyNewPlace, setNotifyNewPlace] = useState(true);
  const [notifyNewPoll, setNotifyNewPoll] = useState(true);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    async function inspect() {
      const isSupported =
        typeof window !== "undefined" &&
        "serviceWorker" in navigator &&
        "PushManager" in window &&
        "Notification" in window;

      if (!active) return;
      setSupported(isSupported);
      if (!isSupported) {
        setLoading(false);
        return;
      }

      setPermission(Notification.permission);
      try {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (!active) return;

        if (sub) {
          setEndpoint(sub.endpoint);
          const res = await fetch(
            `/api/push/subscribe?endpoint=${encodeURIComponent(sub.endpoint)}`,
            { cache: "no-store" }
          );
          if (res.ok) {
            const data = (await res.json()) as {
              subscribed?: boolean;
              notifyNewPlace?: boolean;
              notifyNewPoll?: boolean;
            };
            if (!active) return;
            setSubscribed(Boolean(data.subscribed));
            if (typeof data.notifyNewPlace === "boolean") setNotifyNewPlace(data.notifyNewPlace);
            if (typeof data.notifyNewPoll === "boolean") setNotifyNewPoll(data.notifyNewPoll);
          }
        }
      } catch {
        /* Ignorar si aún no hay SW activo en desarrollo */
      } finally {
        if (active) setLoading(false);
      }
    }

    inspect();
    return () => {
      active = false;
    };
  }, []);

  async function handleEnable() {
    if (!supported || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const perm = await Notification.requestPermission();
      setPermission(perm);
      if (perm !== "granted") {
        setFeedback({ type: "err", text: t("push.permission_denied") });
        return;
      }

      const keyRes = await fetch("/api/push/vapid-key", { cache: "no-store" });
      if (!keyRes.ok) {
        setFeedback({ type: "err", text: t("push.error_generic") });
        return;
      }
      const { publicKey } = (await keyRes.json()) as { publicKey: string };

      const reg = await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      const sub =
        existing ||
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        }));

      const json = sub.toJSON();
      const saveRes = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: sub.endpoint,
          keys: {
            p256dh: json.keys?.p256dh || "",
            auth: json.keys?.auth || "",
          },
          notifyNewPlace,
          notifyNewPoll,
        }),
      });

      if (!saveRes.ok) {
        setFeedback({ type: "err", text: t("push.error_generic") });
        return;
      }

      setEndpoint(sub.endpoint);
      setSubscribed(true);
      setFeedback({ type: "ok", text: t("push.enabled_ok") });
    } catch {
      setFeedback({ type: "err", text: t("push.error_generic") });
    } finally {
      setBusy(false);
    }
  }

  async function handleDisable() {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      const targetEndpoint = sub?.endpoint || endpoint;
      if (targetEndpoint) {
        await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: targetEndpoint }),
        });
      }
      if (sub) {
        await sub.unsubscribe();
      }
      setSubscribed(false);
      setEndpoint(null);
      setFeedback({ type: "ok", text: t("push.disabled_ok") });
    } catch {
      setFeedback({ type: "err", text: t("push.error_generic") });
    } finally {
      setBusy(false);
    }
  }

  async function handleTogglePref(field: "notifyNewPlace" | "notifyNewPoll", nextValue: boolean) {
    if (!endpoint || busy) return;
    const nextPlace = field === "notifyNewPlace" ? nextValue : notifyNewPlace;
    const nextPoll = field === "notifyNewPoll" ? nextValue : notifyNewPoll;
    setNotifyNewPlace(nextPlace);
    setNotifyNewPoll(nextPoll);

    try {
      await fetch("/api/push/subscribe", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint,
          notifyNewPlace: nextPlace,
          notifyNewPoll: nextPoll,
        }),
      });
    } catch {
      /* Silencioso */
    }
  }

  async function handleSendTest() {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/push/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint }),
      });
      if (res.ok) {
        setFeedback({ type: "ok", text: t("push.test_sent") });
      } else {
        setFeedback({ type: "err", text: t("push.error_generic") });
      }
    } catch {
      setFeedback({ type: "err", text: t("push.error_generic") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-orange-50 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-base leading-none">
              notifications_active
            </span>
          </span>
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
              {t("push.title")}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
              {t("push.subtitle")}
            </p>
          </div>
        </div>

        {supported && !loading && (
          <button
            type="button"
            disabled={busy}
            onClick={subscribed ? handleDisable : handleEnable}
            className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold transition cursor-pointer shrink-0 disabled:opacity-50 ${
              subscribed
                ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100"
                : "bg-orange-600 hover:bg-orange-700 text-white shadow-sm"
            }`}
          >
            {busy ? t("common.loading") : subscribed ? t("push.disable_btn") : t("push.enable_btn")}
          </button>
        )}
      </div>

      {!supported && !loading && (
        <p className="text-[11px] text-slate-500 dark:text-slate-400 bg-[#f8f9ff] dark:bg-slate-800/50 rounded-xl p-2.5">
          {t("push.unsupported")}
        </p>
      )}

      {supported && permission === "denied" && !subscribed && (
        <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 rounded-xl p-2.5">
          {t("push.permission_denied")}
        </p>
      )}

      {supported && subscribed && (
        <div className="p-3 rounded-2xl bg-[#f8f9ff] dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 space-y-2">
          <label className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
            <span className="font-semibold">{t("push.pref_new_place")}</span>
            <input
              type="checkbox"
              checked={notifyNewPlace}
              onChange={(e) => handleTogglePref("notifyNewPlace", e.target.checked)}
              className="accent-orange-600 w-4 h-4 cursor-pointer"
            />
          </label>
          <label className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
            <span className="font-semibold">{t("push.pref_new_poll")}</span>
            <input
              type="checkbox"
              checked={notifyNewPoll}
              onChange={(e) => handleTogglePref("notifyNewPoll", e.target.checked)}
              className="accent-orange-600 w-4 h-4 cursor-pointer"
            />
          </label>
          <div className="pt-1 flex justify-end">
            <button
              type="button"
              onClick={handleSendTest}
              disabled={busy}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-orange-400 transition cursor-pointer disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-xs text-orange-600 leading-none">
                send
              </span>
              <span>{t("push.test_btn")}</span>
            </button>
          </div>
        </div>
      )}

      {feedback && (
        <p
          className={`text-[11px] font-semibold ${
            feedback.type === "ok"
              ? "text-emerald-600 dark:text-emerald-400"
              : "text-red-600 dark:text-red-400"
          }`}
        >
          {feedback.text}
        </p>
      )}
    </div>
  );
}
