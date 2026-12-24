import { redirect } from "next/navigation";
import { countUsers, getCurrentUser } from "@/lib/auth";
import { isPublicRegistrationEnabled } from "@/lib/actions/settings";
import { LoginForm } from "@/components/auth/LoginForm";
import { AndroidBackToLocalBanner } from "@/components/auth/AndroidBackToLocalBanner";
import { GastroMapIcon, GastroMapLogo } from "@/components/ui/GastroMapLogo";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { LanguageSelector } from "@/components/ui/LanguageSelector";
import { APP_VERSION } from "@/lib/version";
import { getT } from "@/lib/i18n/server";
import { ensureDemoAutoResetIfDue, getDemoAutoResetConfig } from "@/lib/demo-auto-reset";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams?: Promise<{ callbackUrl?: string }>;
}) {
  const userCount = await countUsers();
  if (userCount === 0) {
    redirect("/setup");
  }

  await ensureDemoAutoResetIfDue();

  const currentUser = await getCurrentUser();
  if (currentUser) {
    redirect("/");
  }

  const [t, publicRegistrationEnabled, resolvedParams, demoConfig] = await Promise.all([
    getT(),
    isPublicRegistrationEnabled(),
    searchParams ? searchParams : Promise.resolve(undefined),
    getDemoAutoResetConfig(),
  ]);
  const callbackUrl = resolvedParams?.callbackUrl;
  const isDemoActive = demoConfig.enabled;
  const isPublicSandbox = demoConfig.enabled && demoConfig.scope === "full_instance";
  const sandboxIntervalLabel =
    demoConfig.intervalMinutes % 60 === 0
      ? `${demoConfig.intervalMinutes / 60} h`
      : `${demoConfig.intervalMinutes} min`;

  return (
    <div className="min-h-screen bg-[#faf8ff] dark:bg-[#0b1120] text-slate-900 dark:text-slate-100 flex items-center justify-center p-4 sm:p-6 relative overflow-hidden transition-colors duration-200">
      {/* Resplandores ambientales de fondo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 -left-32 w-96 h-96 rounded-full bg-orange-400/20 dark:bg-orange-600/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 -right-32 w-96 h-96 rounded-full bg-amber-400/20 dark:bg-amber-600/10 blur-3xl"
      />

      {/* Selector de tema e idioma flotante arriba a la derecha */}
      <div className="fixed top-4 right-4 z-20 flex items-center gap-2">
        <ThemeToggle />
        <LanguageSelector />
      </div>

      {/* Tarjeta principal dividida (Split-Screen en escritorio) */}
      <div className="gm-animate-fade-up relative z-10 w-full max-w-4xl rounded-[2rem] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* Panel izquierdo visual animado (Radar Gastronómico) */}
        <div className="hidden lg:flex lg:col-span-6 relative overflow-hidden bg-gradient-to-br from-[#ea580c] via-[#c2410c] to-[#7c2d12] text-white p-8 flex-col justify-between">
          {/* Cuadrícula sutil de mapa */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-15"
            style={{
              backgroundImage:
                "radial-gradient(circle at 1px 1px, rgba(255,255,255,0.65) 1px, transparent 0)",
              backgroundSize: "24px 24px",
            }}
          />

          {/* Cabecera marca blanca */}
          <div className="relative z-10 flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 flex items-center justify-center shadow-sm">
              <GastroMapIcon className="w-7 h-7 rounded-[28%]" />
            </div>
            <span className="font-extrabold text-xl tracking-tight">
              Gastro<span className="text-amber-200">Map</span>
            </span>
          </div>

          {/* Radar animado central + tarjetas flotantes */}
          <div className="relative z-10 flex-1 flex items-center justify-center min-h-[300px]">
            {/* Ondas del radar */}
            <div className="absolute w-28 h-28 rounded-full border-2 border-white/40 gm-animate-radar" />
            <div className="absolute w-28 h-28 rounded-full border-2 border-white/30 gm-animate-radar-delayed" />
            <div className="absolute w-48 h-48 rounded-full border border-white/15" />
            <div className="absolute w-72 h-72 rounded-full border border-white/10" />

            {/* Núcleo Radar y Plato */}
            <div className="relative z-10 w-20 h-20 rounded-3xl bg-white/20 backdrop-blur-md border border-white/35 flex items-center justify-center shadow-xl">
              <GastroMapIcon className="w-14 h-14 rounded-[28%] shadow-md" />
            </div>

            {/* Tarjeta flotante 1 */}
            <div className="gm-animate-float absolute top-6 left-0 px-3 py-2 rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 shadow-lg flex items-center gap-2 text-xs">
              <span className="w-7 h-7 rounded-xl bg-white text-orange-600 font-black text-[11px] flex items-center justify-center shrink-0">
                AJ
              </span>
              <div>
                <div className="font-extrabold leading-tight">Tapear</div>
                <div className="text-[10px] text-white/80">20-30 € • ★</div>
              </div>
            </div>

            {/* Tarjeta flotante 2 */}
            <div className="gm-animate-float-delayed absolute bottom-6 right-0 px-3 py-2 rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 shadow-lg flex items-center gap-2 text-xs">
              <span className="material-symbols-outlined text-lg leading-none">casino</span>
              <div>
                <div className="font-extrabold leading-tight">{t("random.title")}</div>
                <div className="text-[10px] text-white/80">GastroMap</div>
              </div>
            </div>

            {/* Tarjeta flotante 3 */}
            <div className="gm-animate-float-slow absolute top-16 right-2 px-2.5 py-1.5 rounded-full bg-emerald-400/20 backdrop-blur-md border border-emerald-200/35 text-[11px] font-bold flex items-center gap-1.5 shadow-md">
              <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
              <span>{t("places.view_map")}</span>
            </div>
          </div>
        </div>

        {/* Panel derecho: Formulario de acceso */}
        <div className="lg:col-span-6 p-7 sm:p-10 flex flex-col justify-between gap-6">
          <div className="space-y-6">
            {/* Logo visible en móvil y encabezado */}
            <div className="text-center lg:text-left space-y-3">
              <div className="flex justify-center lg:justify-start">
                <GastroMapLogo iconClassName="w-11 h-11" textClassName="text-2xl" />
              </div>
              <div>
                <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-slate-100">
                  {t("auth.login_title")}
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                  {t("auth.login_subtitle")}
                </p>
              </div>
            </div>

            {isDemoActive && (
              <div className="p-3.5 rounded-2xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-800/50 text-left space-y-2">
                <p className="text-xs font-extrabold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-sm leading-none">science</span>
                  <span>
                    {isPublicSandbox
                      ? t("admin_demo.login_sandbox_title")
                      : t("admin_demo.login_demo_title")}
                  </span>
                </p>
                <p className="text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
                  {isPublicSandbox
                    ? t("admin_demo.login_sandbox_desc", { interval: sandboxIntervalLabel })
                    : t("admin_demo.login_demo_desc", { interval: sandboxIntervalLabel })}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-0.5 text-[11px]">
                  <div className="px-2.5 py-1.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-amber-200/70 dark:border-amber-800/50">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                      {t("admin_demo.login_role_admin")}
                    </span>
                    <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                      admin / admin
                    </span>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-amber-200/70 dark:border-amber-800/50">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {t("admin_demo.login_role_user")}
                    </span>
                    <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                      demo / demo
                    </span>
                  </div>
                </div>
              </div>
            )}

            <AndroidBackToLocalBanner />

            <LoginForm
              callbackUrl={callbackUrl}
              publicRegistrationEnabled={publicRegistrationEnabled}
              demoEnabled={isDemoActive}
            />
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5 text-[11px] text-slate-400">
            <div className="flex items-center justify-between gap-3">
              <span>
                {publicRegistrationEnabled
                  ? t("auth.open_groups_notice")
                  : t("auth.private_invite_notice")}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#f2f3ff] dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-bold shrink-0">
                v{APP_VERSION}
              </span>
            </div>

            <a
              href={
                process.env.LANDING_URL ||
                process.env.NEXT_PUBLIC_LANDING_URL ||
                "https://gastromap.duckdns.org/"
              }
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#f8f9ff] dark:bg-slate-800/70 hover:bg-orange-50 dark:hover:bg-orange-950/35 border border-slate-200/70 dark:border-slate-700/70 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-orange-600 dark:hover:text-orange-400 transition whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-sm leading-none">language</span>
              <span>{t("auth.view_landing")}</span>
              <span className="material-symbols-outlined text-xs leading-none opacity-75">
                open_in_new
              </span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
