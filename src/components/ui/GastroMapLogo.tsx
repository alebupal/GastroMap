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
      {/* Gorrito de Papá Noel con altura y volumen natural sobre el icono */}
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 74 44"
        fill="none"
        className="pointer-events-none absolute -top-[15px] sm:-top-[16px] -left-[3px] w-[calc(100%+10px)] h-auto overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="gm-hat-red" x1="10" y1="32" x2="60" y2="6" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ef4444" />
            <stop offset="52%" stopColor="#dc2626" />
            <stop offset="100%" stopColor="#991b1b" />
          </linearGradient>
          <linearGradient id="gm-hat-fur" x1="0" y1="28" x2="0" y2="39" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="68%" stopColor="#f1f5f9" />
            <stop offset="100%" stopColor="#cbd5e1" />
          </linearGradient>
          <radialGradient id="gm-hat-pom" cx="35%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="72%" stopColor="#f1f5f9" />
            <stop offset="100%" stopColor="#cbd5e1" />
          </radialGradient>
        </defs>
        {/* Sombra de contacto proyectada sobre el borde superior del cuadrado naranja */}
        <path
          d="M5 35.5 C16 34.2, 46 34.2, 59 35.5 C59 38.8, 51 40.8, 32 40.8 C13 40.8, 5 38.8, 5 35.5 Z"
          fill="#7c2d12"
          fillOpacity="0.28"
        />
        {/* Cuerpo principal del gorro: copa alta y curva elegante cayendo hacia la derecha */}
        <path
          d="M8 32 C10.5 14, 21.5 3.5, 36.5 3.2 C48.5 3, 59.5 10.5, 65 22.5 L57.5 25 C54.5 17.5, 50.5 13.5, 46.5 13 C50 18.5, 53 25, 55.5 32 Z"
          fill="url(#gm-hat-red)"
        />
        {/* Brillo suave en el lomo izquierdo */}
        <path
          d="M14 30.5 C16 16.5, 24 7.5, 35 6 C27.5 10, 21.5 18.5, 19.5 30.5 Z"
          fill="#ffffff"
          fillOpacity="0.2"
        />
        {/* Sombra de pliegue bajo la caída derecha */}
        <path
          d="M41 5.5 C46 7, 50 10.2, 52.5 13.5 C49.5 18, 53 25, 55.5 32 L44.5 32 C43 22.5, 41.5 13, 41 5.5 Z"
          fill="#7f1d1d"
          fillOpacity="0.28"
        />
        {/* Ribete de borreguito abrazando todo el borde superior */}
        <path
          d="M3 33.8 C3 30.2, 6.4 28.4, 10.8 29 C16.5 27.9, 23.2 27.6, 32 27.8 C40.8 27.6, 47.5 27.9, 53.2 29 C57.6 28.4, 61 30.2, 61 33.8 C61 36.8, 57.5 38.2, 52.5 37.8 C46.5 38.8, 39.5 39.1, 32 39.1 C24.5 39.1, 17.5 38.8, 11.5 37.8 C6.5 38.2, 3 36.8, 3 33.8 Z"
          fill="url(#gm-hat-fur)"
          stroke="#cbd5e1"
          strokeWidth="0.95"
        />
        {/* Pompón blanco colgando a la derecha */}
        <circle cx="64.5" cy="26.5" r="5.5" fill="url(#gm-hat-pom)" stroke="#cbd5e1" strokeWidth="0.9" />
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

const XMAS_LIGHT_COLORS = [
  { fill: "#ef4444", glow: "rgba(239,68,68,0.45)" },
  { fill: "#f59e0b", glow: "rgba(245,158,11,0.45)" },
  { fill: "#10b981", glow: "rgba(16,185,129,0.45)" },
  { fill: "#ea580c", glow: "rgba(234,88,12,0.45)" },
];

/**
 * Decoración navideña sutil para el header (copos de nieve cayendo, nieve acumulada y guirnalda de bombillas).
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
      </div>

      {/* Guirnalda SVG de bombillas navideñas colgando bajo el borde del header */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute -bottom-[11px] inset-x-0 z-0 h-[14px]"
      >
        <svg
          viewBox="0 0 1440 16"
          preserveAspectRatio="xMidYMin slice"
          className="w-full h-full overflow-visible"
          aria-hidden="true"
        >
          {/* Cable oscuro sutil ligeramente ondulado */}
          <path
            d="M0 2 Q45 9 90 2 Q135 9 180 2 Q225 9 270 2 Q315 9 360 2 Q405 9 450 2 Q495 9 540 2 Q585 9 630 2 Q675 9 720 2 Q765 9 810 2 Q855 9 900 2 Q945 9 990 2 Q1035 9 1080 2 Q1125 9 1170 2 Q1215 9 1260 2 Q1305 9 1350 2 Q1395 9 1440 2"
            fill="none"
            className="stroke-slate-400/70 dark:stroke-slate-600/80"
            strokeWidth="1.2"
          />
          {Array.from({ length: 16 }).map((_, idx) => {
            const x = 45 + idx * 90;
            const c = XMAS_LIGHT_COLORS[idx % XMAS_LIGHT_COLORS.length];
            return (
              <g key={idx}>
                {/* Casquillo */}
                <rect
                  x={x - 1.8}
                  y="4.2"
                  width="3.6"
                  height="2.8"
                  rx="0.8"
                  className="fill-slate-500 dark:fill-slate-400"
                />
                {/* Bombilla con brillo suave */}
                <g
                  className="gm-xmas-light"
                  style={{
                    transformOrigin: `${x}px 9px`,
                    animationDuration: `${2.2 + (idx % 4) * 0.6}s`,
                    animationDelay: `${(idx % 5) * -0.45}s`,
                  }}
                >
                  <circle cx={x} cy="9.5" r="5.5" fill={c.glow} />
                  <ellipse cx={x} cy="9.2" rx="2.7" ry="3.4" fill={c.fill} />
                  <circle cx={x - 0.8} cy="8.1" r="0.85" fill="#ffffff" fillOpacity="0.8" />
                </g>
              </g>
            );
          })}
        </svg>
      </div>
    </>
  );
}
