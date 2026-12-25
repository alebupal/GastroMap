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
      <rect width="64" height="64" rx="18" fill="#ea580c" />
      <circle cx="32" cy="32" r="22.5" stroke="#ffffff" strokeWidth="2.6" strokeOpacity="0.45" />
      <circle cx="32" cy="32" r="14" stroke="#ffffff" strokeWidth="4.2" />
      <circle cx="32" cy="32" r="5.5" fill="#ffffff" />
      {showXmas && (
        <g aria-hidden="true">
          <circle cx="51" cy="51" r="2.2" fill="#fde047" />
          <circle cx="13" cy="51" r="1.6" fill="#fef9c3" fillOpacity="0.9" />
        </g>
      )}
    </svg>
  );

  if (!showXmas) return iconSvg;

  return (
    <span className="relative inline-flex shrink-0">
      {iconSvg}
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 40 30"
        fill="none"
        className="pointer-events-none absolute -top-2.5 -left-2 w-6 h-5 drop-shadow-xs -rotate-12"
        aria-hidden="true"
      >
        {/* Cuerpo rojo del gorrito */}
        <path
          d="M5 23 C8 10, 19 3, 31 6 C27 11, 27 17, 29 22 Z"
          fill="#dc2626"
        />
        {/* Sombra suave lateral */}
        <path
          d="M21 5 C25 5, 29 6, 31 6 C27 11, 27 17, 29 22 L23 22 C22 15, 22 9, 21 5 Z"
          fill="#b91c1c"
          fillOpacity="0.45"
        />
        {/* Cola caída hacia la derecha */}
        <path
          d="M29 6 C33 6, 35 10, 35 14 L31 15 C31 11, 30 9, 28 8 Z"
          fill="#dc2626"
        />
        {/* Ribete blanco de borreguito */}
        <rect x="3" y="20" width="27" height="6.5" rx="3.25" fill="#ffffff" />
        {/* Pompón blanco */}
        <circle cx="34.5" cy="15.5" r="3.8" fill="#ffffff" />
        {/* Destello dorado */}
        <path d="M12 1.5 L12.8 3.6 L15 4.4 L12.8 5.2 L12 7.3 L11.2 5.2 L9 4.4 L11.2 3.6 Z" fill="#fde047" />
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
