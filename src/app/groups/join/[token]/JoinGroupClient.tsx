"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { joinGroupWithTokenAction } from "@/lib/actions/groups";
import { registerWithGroupInviteAction } from "@/lib/actions/auth";
import { validateRegistrationFields } from "@/lib/registration-validation";
import { PasswordRequirementsHint } from "@/components/auth/PasswordRequirementsHint";
import { useT } from "@/lib/i18n/client";

interface JoinGroupClientProps {
  token: string;
  groupName: string;
  isAlreadyMember: boolean;
  isAuthenticated: boolean;
}

export function JoinGroupClient({
  token,
  groupName,
  isAlreadyMember,
  isAuthenticated,
}: JoinGroupClientProps) {
  const router = useRouter();
  const { t } = useT();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingApproval, setPendingApproval] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  async function handleJoin() {
    setLoading(true);
    setError(null);
    const res = await joinGroupWithTokenAction(token);
    setLoading(false);

    if (res.error) {
      setError(res.error);
    } else if (res.pendingApproval) {
      setPendingApproval(true);
    } else {
      router.push("/");
    }
  }

  async function handleRegisterAndJoin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const clientValidation = validateRegistrationFields({
      name: formData.get("name") as string,
      username: formData.get("username") as string,
      email: formData.get("email") as string,
      password: formData.get("password") as string,
      confirmPassword: formData.get("confirmPassword") as string,
    });
    if (!clientValidation.success) {
      setError(clientValidation.error);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await registerWithGroupInviteAction(token, formData);
      if (res.error) {
        setError(res.error);
        setLoading(false);
      } else if (res.pendingApproval) {
        setPendingApproval(true);
        setLoading(false);
      } else if (res.success) {
        window.location.assign(res.redirectTo || "/");
      } else {
        setError(t("common.error"));
        setLoading(false);
      }
    } catch {
      setError(t("common.error"));
      setLoading(false);
    }
  }

  if (pendingApproval) {
    return (
      <div className="space-y-4">
        <p className="text-xs text-amber-800 dark:text-amber-200 font-semibold bg-amber-50 dark:bg-amber-950/40 p-3.5 rounded-2xl border border-amber-200 dark:border-amber-800">
          ⏳ {t("groups.join_pending_approval", { name: groupName })}
        </p>
        <button
          type="button"
          onClick={() => router.push("/")}
          className="w-full py-3 px-4 rounded-2xl bg-[#f2f3ff] hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs transition cursor-pointer"
        >
          {t("groups.join_go_to_map")}
        </button>
      </div>
    );
  }

  if (!isAuthenticated) {
    const loginHref = `/login?callbackUrl=${encodeURIComponent(`/groups/join/${token}`)}`;

    return (
      <div className="space-y-4 text-left">
        {/* Opción destacada arriba para usuarios que ya tienen cuenta */}
        <div className="p-3.5 rounded-2xl bg-[#f2f3ff] dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            {t("auth.already_have_account")}
          </p>
          <Link
            href={loginHref}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-xs hover:opacity-90 transition shrink-0"
          >
            <span className="material-symbols-outlined text-sm leading-none">login</span>
            <span>{t("auth.sign_in_link")}</span>
          </Link>
        </div>

        <div className="relative flex items-center py-0.5">
          <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
          <span className="mx-3 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
            {t("groups.join_register_title")}
          </span>
          <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
        </div>

        <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
          {t("groups.join_register_subtitle", { name: groupName })}
        </p>

        <form onSubmit={handleRegisterAndJoin} noValidate className="space-y-3">
          {error && (
            <div className="p-3 text-xs bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 rounded-2xl">
              {error}
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
              {t("admin_users.name")}
            </label>
            <input
              type="text"
              name="name"
              required
              placeholder="Ej. Laura"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
              {t("admin_users.username")}
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-2.5 text-slate-400 font-bold text-sm">@</span>
              <input
                type="text"
                name="username"
                required
                pattern="[A-Za-z0-9_-]+"
                placeholder="laura"
                className="w-full pl-8 pr-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
              {t("admin_users.email")}
            </label>
            <input
              type="email"
              name="email"
              required
              placeholder="tu@email.com"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                {t("admin_users.password")}
              </label>
              <input
                type="password"
                name="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                {t("profile.confirm_new_password")}
              </label>
              <input
                type="password"
                name="confirmPassword"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
          </div>

          <PasswordRequirementsHint password={password} confirmPassword={confirmPassword} />

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 px-4 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white font-black text-sm transition cursor-pointer shadow-lg shadow-orange-600/20 active:scale-[0.98] disabled:opacity-50"
          >
            {loading ? t("auth.registering") : t("groups.join_register_btn")}
          </button>
        </form>

        <div className="pt-1 text-center">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t("auth.already_have_account")}{" "}
            <Link
              href={loginHref}
              className="font-bold text-orange-600 dark:text-orange-400 hover:underline"
            >
              {t("auth.sign_in_link")}
            </Link>
          </p>
        </div>
      </div>
    );
  }

  if (isAlreadyMember) {
    return (
      <div className="space-y-4">
        <p className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold bg-emerald-50 dark:bg-emerald-950/40 p-3 rounded-2xl border border-emerald-200 dark:border-emerald-800">
          ✓ {t("groups.join_already_member", { name: groupName })}
        </p>
        <button
          type="button"
          onClick={() => router.push("/")}
          className="w-full py-3 px-4 rounded-2xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs transition cursor-pointer shadow-md"
        >
          {t("groups.join_go_to_map")}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="p-3 text-xs bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 rounded-2xl">
          {error}
        </div>
      )}

      <button
        type="button"
        onClick={handleJoin}
        disabled={loading}
        className="w-full py-3.5 px-4 rounded-2xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-sm transition cursor-pointer shadow-lg shadow-amber-500/20 active:scale-98 disabled:opacity-50"
      >
        {loading ? t("groups.join_joining") : t("groups.join_accept")}
      </button>

      <Link
        href="/"
        className="inline-block text-xs font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
      >
        {t("groups.join_reject")}
      </Link>
    </div>
  );
}
