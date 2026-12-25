import React from "react";

interface GastroMapIconProps {
  className?: string;
  seasonal?: boolean;
}

/**
 * Devuelve true durante la temporada navideña (15 de diciembre al 7 de enero inclusive).
 */
export function isChristmasSeason(date: Date = new Date()): boolean {
  const month = date.getMonth(); // 0 = enero, 11 = diciembre
  const day = date.getDate();
  return (month === 11 && day >= 15) || (month === 0 && day <= 7);
}

/**
 * Isotipo oficial de GastroMap: Radar y Plato (cuadrado redondeado naranja con aros concéntricos y punto central).
 * Con `seasonal` activo y en fechas navideñas, añade gorrito de Papá Noel y destellos dorados.
 */
export function GastroMapIcon({ className = "w-8 h-8", seasonal = false }: GastroMapIconProps) {
  const showXmas = seasonal && isChristmasSeason();

  const iconSvg = (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {showXmas && (
        <defs>
          <clipPath id="gm-logo-xmas-clip">
            <rect width="64" height="64" rx="18" />
          </clipPath>
        </defs>
      )}
      <rect width="64" height="64" rx="18" fill="#ea580c" />
      <circle cx="32" cy="32" r="22.5" stroke="#ffffff" strokeWidth="2.6" strokeOpacity="0.45" />
      <circle cx="32" cy="32" r="14" stroke="#ffffff" strokeWidth="4.2" />
      <circle cx="32" cy="32" r="5.5" fill="#ffffff" />
      {showXmas && (
        <g clipPath="url(#gm-logo-xmas-clip)" aria-hidden="true">
          {/* Copitos blancos nevando dentro del logo */}
          <circle className="gm-xmas-icon-flake" cx="16" cy="-4" r="1.9" fill="#ffffff" style={{ animationDuration: "3.4s", animationDelay: "-0.4s" }} />
          <circle className="gm-xmas-icon-flake" cx="28" cy="-4" r="1.3" fill="#ffffff" fillOpacity="0.9" style={{ animationDuration: "4.1s", animationDelay: "-2.1s" }} />
          <circle className="gm-xmas-icon-flake" cx="42" cy="-4" r="2.1" fill="#ffffff" style={{ animationDuration: "3.8s", animationDelay: "-1.3s" }} />
          <circle className="gm-xmas-icon-flake" cx="52" cy="-4" r="1.4" fill="#ffffff" fillOpacity="0.88" style={{ animationDuration: "4.5s", animationDelay: "-3.0s" }} />
          <circle className="gm-xmas-icon-flake" cx="22" cy="-4" r="1.1" fill="#f0f9ff" fillOpacity="0.85" style={{ animationDuration: "3.2s", animationDelay: "-1.9s" }} />
          <circle className="gm-xmas-icon-flake" cx="35" cy="-4" r="1.6" fill="#ffffff" fillOpacity="0.92" style={{ animationDuration: "4.7s", animationDelay: "-0.9s" }} />

          {/* Nieve acumulada en el fondo que se va quedando y se limpia al sacudirse */}
          <path
            className="gm-xmas-icon-pile"
            d="M0 57 C8 54, 14 58, 22 56 C30 53.5, 38 57.5, 46 55.5 C53 53.8, 59 56.5, 64 55 L64 64 L0 64 Z"
            fill="#ffffff"
            fillOpacity="0.95"
          />
          <path
            className="gm-xmas-icon-pile"
            d="M0 60 C11 58, 20 61, 32 59.5 C44 58, 54 60.5, 64 59 L64 64 L0 64 Z"
            fill="#e0f2fe"
            fillOpacity="0.85"
          />

          {/* Copo posado en la esquina superior derecha */}
          <path
            className="gm-xmas-icon-cap"
            d="M36 0 L64 0 L64 14 C60 12.5, 57 9.5, 53 10.5 C49 11.5, 45 7, 41 6.5 C38 6, 36.5 3, 36 0 Z"
            fill="#ffffff"
            fillOpacity="0.92"
          />

          {/* Destellos dorados */}
          <circle cx="51" cy="49" r="2.1" fill="#fde047" />
          <circle cx="13" cy="49" r="1.6" fill="#fef9c3" fillOpacity="0.95" />
        </g>
      )}
    </svg>
  );

  if (!showXmas) return iconSvg;

  return (
    <span className="gm-xmas-logo-shake relative inline-flex shrink-0">
      {iconSvg}
      {/* Gorrito de Papá Noel integrado y apoyado sobre la esquina superior izquierda del icono */}
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 46 34"
        fill="none"
        className="pointer-events-none absolute -top-[8px] -left-[6px] w-[28px] h-[21px] sm:w-[30px] sm:h-[22px] -rotate-[16deg]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="gm-hat-red" x1="6" y1="22" x2="36" y2="8" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ef4444" />
            <stop offset="55%" stopColor="#dc2626" />
            <stop offset="100%" stopColor="#991b1b" />
          </linearGradient>
          <linearGradient id="gm-hat-fur" x1="4" y1="20" x2="4" y2="29" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="70%" stopColor="#f1f5f9" />
            <stop offset="100%" stopColor="#cbd5e1" />
          </linearGradient>
          <radialGradient id="gm-hat-pom" cx="35%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="75%" stopColor="#f1f5f9" />
            <stop offset="100%" stopColor="#cbd5e1" />
          </radialGradient>
        </defs>
        {/* Sombra de contacto proyectada sobre la esquina del icono */}
        <path
          d="M5 26 C11 23, 21 22.5, 31 24 C30 27.5, 22 29.5, 13 29.5 C8.5 29.5, 5.5 28, 5 26 Z"
          fill="#7c2d12"
          fillOpacity="0.28"
        />
        {/* Cuerpo principal del gorrito */}
        <path
          d="M6.5 22 C8 10.5, 17.5 3.5, 29.5 5 C34.5 5.6, 38.5 8.5, 39.5 13.5 L34.5 15 C33.5 11.5, 31 9.5, 28.5 9.2 C27 13, 27.5 17.5, 29 22 Z"
          fill="url(#gm-hat-red)"
        />
        {/* Pliegue suave / brillo lateral izquierdo */}
        <path
          d="M9.5 20 C10.8 12.2, 16.5 7, 23 6.3 C19.5 8.5, 15.8 13.5, 14.5 20 Z"
          fill="#ffffff"
          fillOpacity="0.16"
        />
        {/* Sombra del pliegue derecho */}
        <path
          d="M25.5 5.3 C28 5.2, 29.5 5.2, 31 5.6 C27.8 9.8, 27.5 15.8, 29 22 L23.8 22 C23.2 15.5, 23.8 9.6, 25.5 5.3 Z"
          fill="#7f1d1d"
          fillOpacity="0.32"
        />
        {/* Ribete de borreguito mullido con borde suave para destacar en fondo claro */}
        <path
          d="M4.5 23.8 C4.5 21.2, 7.2 19.6, 10.4 19.8 C13.5 18.8, 17.5 18.6, 21.5 19.3 C25.8 18.8, 30.8 20, 30.8 23 C30.8 26, 28 27.2, 24.5 27 C20.5 27.8, 15.5 28, 11 27.3 C7.2 27.5, 4.5 26.2, 4.5 23.8 Z"
          fill="url(#gm-hat-fur)"
          stroke="#cbd5e1"
          strokeWidth="0.8"
        />
        {/* Pompón redondo con sombreado suave */}
        <circle cx="38.2" cy="15.8" r="4.3" fill="url(#gm-hat-pom)" stroke="#cbd5e1" strokeWidth="0.7" />
      </svg>
    </span>
  );
}

interface GastroMapLogoProps {
  iconClassName?: string;
  textClassName?: string;
  showWordmark?: boolean;
  seasonal?: boolean;
}

/**
 * Logotipo completo de GastroMap (Isotipo Radar y Plato + tipografía GastroMap).
 */
export function GastroMapLogo({
  iconClassName = "w-8 h-8",
  textClassName = "text-lg sm:text-xl",
  showWordmark = true,
  seasonal = false,
}: GastroMapLogoProps) {
  return (
    <span className="inline-flex items-center gap-2 select-none">
      <GastroMapIcon
        className={`${iconClassName} shrink-0 shadow-xs rounded-[28%]`}
        seasonal={seasonal}
      />
      {showWordmark && (
        <span className={`font-extrabold tracking-tight leading-none text-[#0f172a] dark:text-slate-100 ${textClassName}`}>
          Gastro<span className="text-[#ea580c]">Map</span>
        </span>
      )}
    </span>
  );
}

const XMAS_FLAKES: Array<{
  left: string;
  size: string;
  duration: string;
  delay: string;
  drift: string;
  opacity: string;
  char: string;
}> = [
  { left: "4%", size: "11px", duration: "6.5s", delay: "-1.2s", drift: "10px", opacity: "0.55", char: "❄" },
  { left: "11%", size: "8px", duration: "7.8s", delay: "-3.8s", drift: "-8px", opacity: "0.45", char: "•" },
  { left: "19%", size: "10px", duration: "8.2s", delay: "-2.1s", drift: "12px", opacity: "0.5", char: "❄" },
  { left: "28%", size: "7px", duration: "6.8s", delay: "-5.0s", drift: "-6px", opacity: "0.4", char: "✦" },
  { left: "37%", size: "11px", duration: "7.4s", delay: "-0.6s", drift: "14px", opacity: "0.48", char: "❄" },
  { left: "46%", size: "7px", duration: "9.0s", delay: "-4.2s", drift: "-10px", opacity: "0.4", char: "•" },
  { left: "55%", size: "10px", duration: "7.1s", delay: "-2.7s", drift: "9px", opacity: "0.48", char: "❄" },
  { left: "64%", size: "8px", duration: "8.5s", delay: "-6.1s", drift: "-12px", opacity: "0.42", char: "✦" },
  { left: "73%", size: "11px", duration: "6.9s", delay: "-1.8s", drift: "11px", opacity: "0.5", char: "❄" },
  { left: "82%", size: "7px", duration: "7.6s", delay: "-3.4s", drift: "-7px", opacity: "0.42", char: "•" },
  { left: "90%", size: "10px", duration: "8.1s", delay: "-5.3s", drift: "10px", opacity: "0.52", char: "❄" },
  { left: "96%", size: "8px", duration: "6.7s", delay: "-0.9s", drift: "-8px", opacity: "0.45", char: "✦" },
];

const XMAS_LIGHTS = [
  "bg-red-500/80 shadow-[0_0_6px_rgba(239,68,68,0.55)]",
  "bg-amber-400/85 shadow-[0_0_6px_rgba(251,191,36,0.55)]",
  "bg-emerald-500/80 shadow-[0_0_6px_rgba(16,185,129,0.55)]",
  "bg-orange-500/85 shadow-[0_0_6px_rgba(249,115,22,0.55)]",
];

/**
 * Decoración navideña sutil para el header (copos de nieve cayendo y mini luces en el borde inferior).
 * Se activa y desactiva automáticamente según `isChristmasSeason()` (15 dic – 7 ene).
 */
export function ChristmasHeaderDecor() {
  if (!isChristmasSeason()) return null;

  return (
    <>
      {/* Copos de nieve muy suaves cayendo dentro del área del header */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-0 overflow-hidden z-0"
      >
        {XMAS_FLAKES.map((flake, idx) => (
          <span
            key={idx}
            className="gm-xmas-flake absolute top-0 text-sky-400/70 dark:text-slate-200/70 leading-none"
            style={
              {
                left: flake.left,
                fontSize: flake.size,
                animationDuration: flake.duration,
                animationDelay: flake.delay,
                "--gm-flake-drift": flake.drift,
                "--gm-flake-opacity": flake.opacity,
              } as React.CSSProperties
            }
          >
            {flake.char}
          </span>
        ))}

        {/* Nieve suave acumulada en la base del header que se va quedando */}
        <svg
          viewBox="0 0 1200 20"
          preserveAspectRatio="none"
          className="gm-xmas-snow-pile-soft absolute bottom-0 inset-x-0 w-full h-3.5 text-sky-100/80 dark:text-slate-200/35"
          aria-hidden="true"
        >
          <path
            d="M0 15 C70 9, 130 16, 210 11 C290 6, 360 15, 450 10 C540 5, 620 15, 710 11 C800 7, 880 15, 970 10 C1050 6, 1130 14, 1200 11 L1200 20 L0 20 Z"
            fill="currentColor"
          />
        </svg>
        <svg
          viewBox="0 0 1200 16"
          preserveAspectRatio="none"
          className="gm-xmas-snow-pile absolute bottom-0 inset-x-0 w-full h-2.5 text-white/95 dark:text-slate-100/55"
          aria-hidden="true"
        >
          <path
            d="M0 12 C90 7, 170 13, 260 9 C350 5, 430 12, 520 8 C610 4, 700 12, 790 8 C880 4, 960 12, 1050 9 C1120 6, 1165 11, 1200 9 L1200 16 L0 16 Z"
            fill="currentColor"
          />
        </svg>
      </div>

      {/* Guirnalda minimalista de mini luces sobre el borde inferior del header */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute bottom-0 inset-x-0 z-0 flex items-center justify-around px-3 translate-y-[2.5px]"
      >
        {Array.from({ length: 16 }).map((_, idx) => (
          <span
            key={idx}
            className={`gm-xmas-light h-[5px] w-[5px] rounded-full ${XMAS_LIGHTS[idx % XMAS_LIGHTS.length]} ${
              idx % 2 === 1 ? "hidden sm:inline-block" : "inline-block"
            }`}
            style={{
              animationDuration: `${2.2 + (idx % 4) * 0.55}s`,
              animationDelay: `${(idx % 5) * -0.45}s`,
            }}
          />
        ))}
      </div>
    </>
  );
}
