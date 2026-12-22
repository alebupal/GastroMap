import React from "react";

interface LinkProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string;
  children?: React.ReactNode;
}

export function navigateAndroidRoute(href: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent("gastromap:android-navigate", { detail: { href } })
  );
}

export default function Link({ href, onClick, children, ...rest }: LinkProps) {
  const isInternal = typeof href === "string" && href.startsWith("/");
  return (
    <a
      href={href}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented && isInternal && !rest.target) {
          e.preventDefault();
          navigateAndroidRoute(href);
        }
      }}
      {...rest}
    >
      {children}
    </a>
  );
}
