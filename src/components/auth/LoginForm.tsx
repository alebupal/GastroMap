"use client";

import { useState } from "react";
import Link from "next/link";
import { loginAction } from "@/lib/actions/auth";
import { useT } from "@/lib/i18n/client";

interface LoginFormProps {
  callbackUrl?: string;
  publicRegistrationEnabled?: boolean;
  demoEnabled?: boolean;
}

export function LoginForm({
  callbackUrl,
  publicRegistrationEnabled = true,
  demoEnabled = false,
}: LoginFormProps) {
  const { t } = useT();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const formData = new FormData(e.currentTarget);
    const result = await loginAction(formData);

    if (result?.error) {
      setError(result.error);
      setLoading(false);
    }
  }

  function fillDemoCredentials(user: string, pass: string) {
    setIdentifier(user);
    setPassword(pass);
    setError(null);
  }

  const registerHref = callbackUrl
    ? `/register?callbackUrl=${encodeURIComponent(callbackUrl)}`
    : "/register";

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {callbackUrl && <input type="hidden" name="callbackUrl" value={callbackUrl} />}
      {error && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 text-xs">
          {error}
        </div>
      )}

      {demoEnabled && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => fillDemoCredentials("admin", "admin")}
            className="flex-1 min-w-[130px] px-2.5 py-1.5 rounded-xl border border-amber-300/80 dark:border-amber-700/60 bg-amber-50/80 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-[11px] font-bold text-amber-900 dark:text-amber-200 transition cursor-pointer"
          >
            {t("admin_demo.login_fill_admin")} (admin/admin)
          </button>
          <button
            type="button"
            onClick={() => fillDemoCredentials("demo", "demo")}
            className="flex-1 min-w-[130px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 transition cursor-pointer"
          >
            {t("admin_demo.login_fill_user")} (demo/demo)
          </button>
        </div>
      )}

      <div>
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
          {t("auth.email")}
        </label>
        <input
          type="text"
          name="identifier"
          required
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          placeholder={t("auth.identifier_placeholder")}
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
          {t("auth.password")}
        </label>
        <input
          type="password"
          name="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••••"
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
        />
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full mt-2 py-3 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-semibold text-sm shadow-sm transition active:scale-[0.98] disabled:opacity-50 cursor-pointer"
      >
        {loading ? t("auth.loading") : t("auth.enter")}
      </button>

      {publicRegistrationEnabled && (
        <div className="pt-2 text-center">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t("auth.no_account_prompt")}{" "}
            <Link
              href={registerHref}
              className="font-bold text-orange-600 dark:text-orange-400 hover:underline"
            >
              {t("auth.create_account_link")}
            </Link>
          </p>
        </div>
      )}
    </form>
  );
}
