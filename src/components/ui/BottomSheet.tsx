"use client";

import { useRef, useState, useCallback, useEffect, type TouchEvent, type PointerEvent as ReactPointerEvent, type CSSProperties } from "react";

// Contador global para bloquear el scroll de la página de fondo aunque haya modales anidados
// Sin `position: fixed` en body para no disparar eventos `scroll` sintéticos ni mover el viewport.
let openBottomSheetCount = 0;
let savedBodyOverflow = "";
let savedDocOverflow = "";
let savedBodyOverscroll = "";
let savedDocOverscroll = "";

function lockBackgroundScroll() {
  if (typeof document === "undefined") return;
  if (openBottomSheetCount === 0) {
    savedBodyOverflow = document.body.style.overflow;
    savedDocOverflow = document.documentElement.style.overflow;
    savedBodyOverscroll = document.body.style.overscrollBehavior;
    savedDocOverscroll = document.documentElement.style.overscrollBehavior;

    document.documentElement.style.overflow = "hidden";
    document.documentElement.style.overscrollBehavior = "none";
    document.body.style.overflow = "hidden";
    document.body.style.overscrollBehavior = "none";
  }
  openBottomSheetCount += 1;
}

function unlockBackgroundScroll() {
  if (typeof document === "undefined") return;
  openBottomSheetCount = Math.max(0, openBottomSheetCount - 1);
  if (openBottomSheetCount === 0) {
    document.documentElement.style.overflow = savedDocOverflow;
    document.documentElement.style.overscrollBehavior = savedDocOverscroll;
    document.body.style.overflow = savedBodyOverflow;
    document.body.style.overscrollBehavior = savedBodyOverscroll;
  }
}

interface UseSwipeToCloseOptions {
  /** Píxeles mínimos hacia abajo para cerrar al soltar */
  thresholdPx?: number;
  /** Velocidad mínima (px/ms) para cerrar con un gesto rápido */
  velocityThreshold?: number;
  /** Desactivar temporalmente (p.ej. mientras guarda) */
  disabled?: boolean;
  /** Bloquear scroll del fondo también en escritorio (true por defecto para modales). */
  lockScrollOnDesktop?: boolean;
}

/**
 * Busca si algún ancestro scrollable entre `target` y `root` tiene `scrollTop > 0`.
 * Si lo tiene, dejamos que el usuario haga scroll normal hacia arriba sin activar swipe-to-close.
 */
function hasScrolledParent(target: EventTarget | null, root: HTMLElement | null): boolean {
  let el = target instanceof HTMLElement ? target : null;
  while (el && el !== root) {
    if (el.scrollHeight > el.clientHeight + 1 && el.scrollTop > 0) {
      return true;
    }
    el = el.parentElement;
  }
  if (root && root.scrollHeight > root.clientHeight + 1 && root.scrollTop > 0) {
    return true;
  }
  return false;
}

/**
 * Hook ligero para cerrar bottom-sheets móviles deslizando hacia abajo.
 * Solo actúa en viewports móviles (< 640px) y respeta el scroll interno del modal.
 */
export function useSwipeToClose(
  onClose: () => void,
  options: UseSwipeToCloseOptions = {}
) {
  const { thresholdPx = 95, velocityThreshold = 0.45, disabled = false, lockScrollOnDesktop = true } = options;

  const sheetRef = useRef<HTMLDivElement | null>(null);
  const startYRef = useRef<number | null>(null);
  const startXRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const draggingRef = useRef<boolean>(false);
  const forceHandleRef = useRef<boolean>(false);

  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isClosing, setIsClosing] = useState(false);

  // Bloquear el scroll del body, asignar semántica de diálogo y cerrar con Escape
  useEffect(() => {
    if (disabled) return;
    const node = sheetRef.current;
    if (node) {
      if (!node.getAttribute("role")) node.setAttribute("role", "dialog");
      if (!node.getAttribute("aria-modal")) node.setAttribute("aria-modal", "true");
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    const shouldLock =
      lockScrollOnDesktop || (typeof window !== "undefined" && window.innerWidth < 640);
    if (shouldLock) {
      lockBackgroundScroll();
    }
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (shouldLock) {
        unlockBackgroundScroll();
      }
    };
  }, [disabled, lockScrollOnDesktop, onClose]);

  const isMobileViewport = () =>
    typeof window !== "undefined" && window.innerWidth < 640;

  const onTouchStart = useCallback(
    (e: TouchEvent<HTMLElement>, fromHandle = false) => {
      if (disabled || isClosing || !isMobileViewport()) return;
      if (e.touches.length !== 1) return;

      // No interceptar si el usuario tocó un input/textarea/select/range
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (!fromHandle && (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT")) {
        return;
      }

      if (!fromHandle && hasScrolledParent(e.target, sheetRef.current)) {
        return;
      }

      startYRef.current = e.touches[0].clientY;
      startXRef.current = e.touches[0].clientX;
      startTimeRef.current = Date.now();
      draggingRef.current = false;
      forceHandleRef.current = fromHandle;
    },
    [disabled, isClosing]
  );

  const onTouchMove = useCallback(
    (e: TouchEvent<HTMLElement>) => {
      if (startYRef.current === null || startXRef.current === null || isClosing) return;
      if (e.touches.length !== 1) return;

      const dy = e.touches[0].clientY - startYRef.current;
      const dx = e.touches[0].clientX - startXRef.current;

      // Si aún no entramos en modo arrastre, comprobar dirección del gesto
      if (!draggingRef.current) {
        if (dy < 6) {
          // Moviéndose hacia arriba: cancelar swipe y dejar scroll normal
          if (dy < -8) {
            startYRef.current = null;
            startXRef.current = null;
          }
          return;
        }
        // Si es más horizontal que vertical (ej. carrusel), no interceptar
        if (!forceHandleRef.current && Math.abs(dx) > dy) {
          startYRef.current = null;
          startXRef.current = null;
          return;
        }
        draggingRef.current = true;
        setIsDragging(true);
      }

      if (dy > 0) {
        setDragY(dy);
      } else {
        setDragY(0);
      }
    },
    [isClosing]
  );

  const onTouchEnd = useCallback(() => {
    if (startYRef.current === null) return;

    const wasDragging = draggingRef.current;
    const elapsed = Math.max(1, Date.now() - startTimeRef.current);
    const velocity = dragY / elapsed;

    startYRef.current = null;
    startXRef.current = null;
    draggingRef.current = false;
    forceHandleRef.current = false;
    setIsDragging(false);

    if (!wasDragging) {
      setDragY(0);
      return;
    }

    if (dragY >= thresholdPx || (dragY > 36 && velocity >= velocityThreshold)) {
      const sheetHeight = sheetRef.current?.offsetHeight || (typeof window !== "undefined" ? window.innerHeight : 600);
      setIsClosing(true);
      setDragY(sheetHeight + 24);
      setTimeout(() => {
        setIsClosing(false);
        setDragY(0);
        onClose();
      }, 240);
    } else {
      setDragY(0);
    }
  }, [dragY, thresholdPx, velocityThreshold, onClose]);

  const onPointerDownHandle = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (disabled || isClosing || !isMobileViewport()) return;
      if (e.pointerType === "touch") return; // El flujo touch ya gestiona móvil nativo
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* Ignorar si no soporta capture */
      }
      startYRef.current = e.clientY;
      startXRef.current = e.clientX;
      startTimeRef.current = Date.now();
      draggingRef.current = true;
      forceHandleRef.current = true;
      setIsDragging(true);
    },
    [disabled, isClosing]
  );

  const onPointerMoveHandle = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (!forceHandleRef.current || startYRef.current === null || isClosing) return;
      if (e.pointerType === "touch") return;
      const dy = e.clientY - startYRef.current;
      setDragY(dy > 0 ? dy : 0);
    },
    [isClosing]
  );

  const onPointerUpHandle = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (e.pointerType === "touch") return;
      if (!forceHandleRef.current || startYRef.current === null) return;
      onTouchEnd();
    },
    [onTouchEnd]
  );

  const sheetStyle: CSSProperties | undefined =
    isDragging || isClosing || dragY > 0
      ? {
          // Desactivar la animación `both`/`forwards` (.gm-modal-in/.gm-slide-up) para que no bloquee el transform en vivo
          animation: "none",
          transform: `translate3d(0, ${dragY}px, 0)`,
          transition: isDragging
            ? "none"
            : isClosing
              ? "transform 240ms cubic-bezier(0.32, 0.72, 0, 1)"
              : "transform 220ms cubic-bezier(0.16, 1, 0.3, 1)",
          willChange: "transform",
        }
      : undefined;

  const backdropProgress = (() => {
    if (isClosing) return 0;
    if (dragY <= 0) return undefined;
    const refHeight = sheetRef.current?.offsetHeight || 420;
    return Math.max(0.08, 1 - dragY / Math.max(260, refHeight));
  })();

  const backdropStyle: CSSProperties | undefined =
    backdropProgress !== undefined
      ? {
          animation: "none",
          opacity: backdropProgress,
          transition: isDragging ? "none" : "opacity 220ms ease-out",
        }
      : undefined;

  return {
    sheetRef,
    sheetStyle,
    backdropStyle,
    sheetHandlers: {
      onTouchStart: (e: TouchEvent<HTMLElement>) => onTouchStart(e, false),
      onTouchMove,
      onTouchEnd,
      onTouchCancel: onTouchEnd,
    },
    handleHandlers: {
      onTouchStart: (e: TouchEvent<HTMLElement>) => {
        e.stopPropagation();
        onTouchStart(e, true);
      },
      onTouchMove,
      onTouchEnd,
      onTouchCancel: onTouchEnd,
      onPointerDown: onPointerDownHandle,
      onPointerMove: onPointerMoveHandle,
      onPointerUp: onPointerUpHandle,
      onPointerCancel: onPointerUpHandle,
    },
  };
}

/**
 * Tirador visual superior estilo app nativa para bottom-sheets en móvil (< 640px).
 */
export function SheetHandle({
  onTouchStart,
  onTouchMove,
  onTouchEnd,
  onTouchCancel,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
}: {
  onTouchStart?: (e: TouchEvent<HTMLDivElement>) => void;
  onTouchMove?: (e: TouchEvent<HTMLDivElement>) => void;
  onTouchEnd?: () => void;
  onTouchCancel?: () => void;
  onPointerDown?: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerMove?: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerUp?: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerCancel?: (e: ReactPointerEvent<HTMLDivElement>) => void;
}) {
  return (
    <div
      aria-hidden="true"
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchCancel}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      className="sm:hidden flex items-center justify-center pt-3 pb-2 shrink-0 touch-none select-none cursor-grab active:cursor-grabbing"
    >
      <span className="w-11 h-1.5 rounded-full bg-slate-300 dark:bg-slate-600 transition-colors active:bg-orange-400" />
    </div>
  );
}

/**
 * Envoltorio autocontenido para hojas/menús condicionales que ya se montan solo al abrirse
 * (p. ej. menús ⋯ de PlaceCard/ListsModal, menú del avatar en UserHeader o sheets de MobileFilterBar).
 * Aplica bloqueo de scroll y arrastre fluido desde la barrita gris en móvil (< 640px).
 */
export function DraggableSheet({
  onClose,
  backdropClassName = "fixed inset-0 z-[1190] bg-slate-950/55 backdrop-blur-[2px] sm:hidden gm-backdrop-in",
  panelClassName,
  panelStyle,
  panelRef,
  role,
  ariaModal,
  ariaLabel,
  onClickPanel,
  children,
}: {
  onClose: () => void;
  backdropClassName?: string;
  panelClassName: string;
  panelStyle?: CSSProperties;
  panelRef?: React.Ref<HTMLDivElement>;
  role?: string;
  ariaModal?: boolean;
  ariaLabel?: string;
  onClickPanel?: (e: React.MouseEvent<HTMLDivElement>) => void;
  children: React.ReactNode;
}) {
  const [isClosing, setIsClosing] = useState(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const handleAnimatedClose = useCallback(() => {
    if (isClosing) return;
    setIsClosing(true);
    closeTimerRef.current = setTimeout(() => {
      onClose();
    }, 160);
  }, [isClosing, onClose]);

  const sheet = useSwipeToClose(onClose, { lockScrollOnDesktop: false });

  const mergedRef = (node: HTMLDivElement | null) => {
    sheet.sheetRef.current = node;
    if (typeof panelRef === "function") panelRef(node);
    else if (panelRef && "current" in panelRef) {
      (panelRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
    }
  };

  return (
    <>
      <div
        aria-hidden="true"
        style={sheet.backdropStyle}
        onClick={handleAnimatedClose}
        className={`${backdropClassName}${isClosing ? " gm-backdrop-out" : ""}`}
      />
      <div
        ref={mergedRef}
        role={role}
        aria-modal={ariaModal}
        aria-label={ariaLabel}
        style={{ ...panelStyle, ...sheet.sheetStyle }}
        onClick={onClickPanel}
        {...sheet.sheetHandlers}
        className={`${panelClassName}${isClosing ? " gm-sheet-out" : ""}`}
      >
        <SheetHandle {...sheet.handleHandlers} />
        {children}
      </div>
    </>
  );
}
