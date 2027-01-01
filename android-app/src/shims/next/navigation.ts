import { useEffect, useMemo, useState } from "react";
import { navigateAndroidRoute } from "./link";

function getCurrentPath(): string {
  if (typeof window === "undefined") return "/";
  const route = (window as unknown as { __gastromapAndroidRoute?: string })
    .__gastromapAndroidRoute;
  return route || "/";
}

export function usePathname(): string {
  const [pathname, setPathname] = useState<string>(() => getCurrentPath().split("?")[0]);

  useEffect(() => {
    const onNav = (e: Event) => {
      const href = (e as CustomEvent<{ href?: string }>).detail?.href || "/";
      setPathname(href.split("?")[0]);
    };
    window.addEventListener("gastromap:android-navigate", onNav);
    return () => window.removeEventListener("gastromap:android-navigate", onNav);
  }, []);

  return pathname;
}

export function useRouter() {
  return {
    push: (href: string) => navigateAndroidRoute(href),
    replace: (href: string) => navigateAndroidRoute(href),
    refresh: () => {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("gastromap:local-updated"));
      }
    },
    back: () => navigateAndroidRoute("/"),
    prefetch: async () => {},
  };
}

export function redirect(url: string): never {
  navigateAndroidRoute(url);
  throw new Error(`NEXT_REDIRECT:${url}`);
}

export function useSearchParams() {
  const [query, setQuery] = useState<string>(() => {
    const route = getCurrentPath();
    return route.includes("?") ? route.slice(route.indexOf("?") + 1) : "";
  });

  useEffect(() => {
    const onNav = (e: Event) => {
      const href = (e as CustomEvent<{ href?: string }>).detail?.href || "/";
      setQuery(href.includes("?") ? href.slice(href.indexOf("?") + 1) : "");
    };
    window.addEventListener("gastromap:android-navigate", onNav);
    return () => window.removeEventListener("gastromap:android-navigate", onNav);
  }, []);

  return useMemo(() => new URLSearchParams(query), [query]);
}
