import { eq } from "drizzle-orm";
import Link from "next/link";
import { db } from "@/db";
import { invitations } from "@/db/schema";
import { countUsers, getCurrentUser } from "@/lib/auth";
import { RegisterInviteForm } from "@/components/auth/RegisterInviteForm";
import { GastroMapLogo } from "@/components/ui/GastroMapLogo";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { LanguageSelector } from "@/components/ui/LanguageSelector";
import { getT } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

interface InvitePageProps {
  params: Promise<{ token: string }>;
}

export default async function InvitePage({ params }: InvitePageProps) {
  const { token } = await params;
  const cleanToken = (token || "").trim();

  await countUsers();
  const [t, currentUser, rows] = await Promise.all([
    getT(),
    getCurrentUser(),
    cleanToken
      ? db.select().from(invitations).where(eq(invitations.token, cleanToken)).limit(1)
      : Promise.resolve([]),
  ]);

  const invitation = rows[0];
  const isExpired = invitation ? invitation.expiresAt <= new Date() : false;
  const isUsed = invitation ? invitation.email !== null && invitation.usedAt !== null : false;

  if (!invitation || isExpired || isUsed) {
    const reasonText = isUsed
      ? t("auth.invite_used")
      : isExpired
      ? t("auth.invite_expired")
      : t("auth.invalid_invite");

    return (
      <div className="min-h-screen flex flex-col justify-center items-center p-4 bg-[#faf8ff] dark:bg-[#0b1120] text-center transition-colors duration-200">
        <div className="fixed top-4 right-4 z-20 flex items-center gap-2">
          <ThemeToggle />
          <LanguageSelector />
        </div>
        <div className="gm-animate-fade-up w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200/80 dark:border-slate-800 p-6 sm:p-8">
          <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <span className="material-symbols-outlined text-3xl">error</span>
          </div>
          <h1 className="text-xl font-extrabold text-slate-900 dark:text-slate-100 mb-2">
            {t("auth.invalid_invite")}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mb-6">
            {reasonText}
          </p>
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 py-2.5 px-5 rounded-full bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs transition shadow-sm"
          >
            <span className="material-symbols-outlined text-sm leading-none">login</span>
            <span>{t("auth.login_title")}</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col justify-center items-center p-4 pt-16 sm:pt-4 bg-[#faf8ff] dark:bg-[#0b1120] transition-colors duration-200">
      <div className="fixed top-4 right-4 z-20 flex items-center gap-2">
        <ThemeToggle />
        <LanguageSelector />
      </div>
      <div className="gm-animate-fade-up w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200/80 dark:border-slate-800 p-6 sm:p-8">
        <div className="text-center mb-6 space-y-3">
          <div className="flex justify-center">
            <GastroMapLogo iconClassName="w-11 h-11" textClassName="text-2xl" />
          </div>
          <div>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 text-[10px] font-black uppercase tracking-wider mb-1.5">
              <span className="material-symbols-outlined text-xs leading-none">confirmation_number</span>
              <span>{t("auth.private_invite_badge")}</span>
            </span>
            <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-slate-100">
              {t("auth.invite_title")}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              {t("auth.invite_subtitle")}
            </p>
          </div>
        </div>

        {currentUser && (
          <div className="mb-4 p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 text-xs text-amber-900 dark:text-amber-200 flex flex-col gap-2 text-left">
            <div className="flex items-start gap-2">
              <span className="material-symbols-outlined text-base text-amber-600 dark:text-amber-400 shrink-0 mt-0.5 leading-none">
                info
              </span>
              <span className="leading-snug">
                {t("auth.invite_already_logged_in", {
                  user: currentUser.username ? `@${currentUser.username}` : currentUser.name,
                })}
              </span>
            </div>
            <Link
              href="/"
              className="self-start inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-[11px] font-bold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-slate-800 transition"
            >
              <span className="material-symbols-outlined text-xs leading-none">map</span>
              <span>{t("auth.invite_go_home")}</span>
            </Link>
          </div>
        )}

        <RegisterInviteForm token={cleanToken} defaultEmail={invitation.email} />
      </div>
    </div>
  );
}
