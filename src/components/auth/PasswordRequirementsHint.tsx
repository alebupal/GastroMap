"use client";

import {
  PASSWORD_MIN_LENGTH,
  evaluatePasswordChecklist,
} from "@/lib/registration-validation";
import { useT } from "@/lib/i18n/client";

interface PasswordRequirementsHintProps {
  password: string;
  confirmPassword: string;
}

export function PasswordRequirementsHint({
  password,
  confirmPassword,
}: PasswordRequirementsHintProps) {
  const { t } = useT();
  const status = evaluatePasswordChecklist(password, confirmPassword);

  return (
    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 px-3 py-2 text-[11px] space-y-1 text-left">
      <div
        className={`flex items-center gap-1.5 font-semibold ${
          status.minLengthOk
            ? "text-emerald-600 dark:text-emerald-400"
            : status.length > 0
              ? "text-amber-600 dark:text-amber-400"
              : "text-slate-500 dark:text-slate-400"
        }`}
      >
        <span>{status.minLengthOk ? "✓" : "•"}</span>
        <span>
          {t("auth.password_min_hint", {
            min: PASSWORD_MIN_LENGTH,
            current: status.length,
          })}
        </span>
      </div>
      {status.hasConfirmValue && (
        <div
          className={`flex items-center gap-1.5 font-semibold ${
            status.matchesConfirm
              ? "text-emerald-600 dark:text-emerald-400"
              : "text-rose-600 dark:text-rose-400"
          }`}
        >
          <span>{status.matchesConfirm ? "✓" : "✕"}</span>
          <span>
            {status.matchesConfirm
              ? t("auth.passwords_match")
              : t("auth.passwords_mismatch")}
          </span>
        </div>
      )}
    </div>
  );
}
