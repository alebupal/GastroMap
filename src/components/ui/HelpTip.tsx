"use client";

import { useState, useRef, useEffect } from "react";

interface HelpTipProps {
  text: string;
  align?: "left" | "right" | "center";
  position?: "top" | "bottom";
  className?: string;
}

/**
 * Icono de interrogación discreto (?) que abre un popover explicativo
 * tanto al hacer clic/tap en móvil como con teclado (Esc para cerrar).
 */
export function HelpTip({
  text,
  align = "center",
  position = "bottom",
  className = "",
}: HelpTipProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent | TouchEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const posClass =
    position === "top" ? "bottom-full mb-2" : "top-full mt-2";
  const alignClass =
    align === "left"
      ? "left-0"
      : align === "right"
        ? "right-0"
        : "left-1/2 -translate-x-1/2";

  return (
    <span ref={rootRef} className={`relative inline-flex items-center ${className}`}>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-label={text}
        aria-expanded={open}
        title={text}
        className={`w-4 h-4 rounded-full inline-flex items-center justify-center transition cursor-pointer ${
          open
            ? "bg-orange-600 text-white"
            : "bg-slate-200/80 dark:bg-slate-700/80 text-slate-500 dark:text-slate-300 hover:bg-orange-100 hover:text-orange-700 dark:hover:bg-orange-950/60 dark:hover:text-orange-300"
        }`}
      >
        <span className="material-symbols-outlined text-[12px] leading-none">help</span>
      </button>

      {open && (
        <span
          role="tooltip"
          onClick={(e) => e.stopPropagation()}
          className={`absolute ${posClass} ${alignClass} z-[1200] w-60 sm:w-64 p-2.5 rounded-2xl bg-slate-900 dark:bg-slate-800 text-white text-[11px] font-medium leading-relaxed shadow-xl border border-slate-700/80 pointer-events-auto gm-popover-in text-left whitespace-normal`}
        >
          {text}
        </span>
      )}
    </span>
  );
}
