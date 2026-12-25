"use client";

import React from "react";
import { safeHttpHref } from "@/lib/safe-url";

interface LinkifiedTextProps {
  text: string;
  className?: string;
  linkClassName?: string;
}

// Regex que detecta URLs (https?://, www.) y markdown [label](url)
const URL_REGEX = /((?:https?:\/\/|www\.)[^\s<>"')]+|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\))/gi;

/**
 * Convierte URLs en texto plano o markdown a enlaces interactivos <a>
 * Soporta formateo especial de títulos para enlaces de Instagram o TikTok.
 */
export function LinkifiedText({
  text,
  className = "",
  linkClassName = "",
}: LinkifiedTextProps) {
  if (!text) return null;

  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  const regex = new RegExp(URL_REGEX);

  while ((match = regex.exec(text)) !== null) {
    const matchIndex = match.index;
    if (matchIndex > lastIndex) {
      parts.push(text.slice(lastIndex, matchIndex));
    }

    const fullMatch = match[0];
    const mdLabel = match[2];
    const mdUrl = match[3];

    let href = "";
    let displayText = "";

    if (mdLabel && mdUrl) {
      href = mdUrl;
      displayText = mdLabel;
    } else {
      let cleanUrl = fullMatch;
      let trailingPunct = "";
      while (/[.,;:!?)'"]$/.test(cleanUrl)) {
        trailingPunct = cleanUrl.slice(-1) + trailingPunct;
        cleanUrl = cleanUrl.slice(0, -1);
      }
      href = cleanUrl.startsWith("www.") ? `https://${cleanUrl}` : cleanUrl;
      displayText = cleanUrl;

      if (/instagram\.com\/(?:p|reel|stories)\//i.test(cleanUrl)) {
        displayText = "📸 Instagram ↗";
      } else if (/tiktok\.com\//i.test(cleanUrl)) {
        displayText = "🎵 TikTok ↗";
      }

      const safeLinkHref = safeHttpHref(href);
      if (!safeLinkHref) {
        parts.push(fullMatch);
        lastIndex = regex.lastIndex;
        continue;
      }

      parts.push(
        <a
          key={matchIndex}
          href={safeLinkHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className={`font-semibold underline text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 transition-colors break-all ${linkClassName}`}
          title={safeLinkHref}
        >
          {displayText}
        </a>
      );
      if (trailingPunct) {
        parts.push(trailingPunct);
      }
      lastIndex = regex.lastIndex;
      continue;
    }

    const safeMdHref = safeHttpHref(href);
    if (!safeMdHref) {
      parts.push(fullMatch);
      lastIndex = regex.lastIndex;
      continue;
    }

    parts.push(
      <a
        key={matchIndex}
        href={safeMdHref}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        className={`font-semibold underline text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 transition-colors break-all ${linkClassName}`}
        title={safeMdHref}
      >
        {displayText}
      </a>
    );

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return <span className={className}>{parts}</span>;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Función auxiliar para convertir URLs a enlaces seguros en cadenas HTML (popups de Leaflet).
 * Escapa siempre el texto plano antes de enlazar únicamente URLs http(s):.
 */
export function linkifyHtml(rawText: string): string {
  if (!rawText) return "";
  const urlRe = /(https?:\/\/[^\s<>"')]+)/gi;
  let result = "";
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = urlRe.exec(rawText)) !== null) {
    result += escapeHtml(rawText.slice(lastIndex, match.index));
    let cleanUrl = match[0];
    let trailing = "";
    while (/[.,;:!?)'"]$/.test(cleanUrl)) {
      trailing = cleanUrl.slice(-1) + trailing;
      cleanUrl = cleanUrl.slice(0, -1);
    }
    let safeHref = "";
    try {
      const parsed = new URL(cleanUrl);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        safeHref = escapeHtml(parsed.href);
      }
    } catch {
      safeHref = "";
    }
    if (!safeHref) {
      result += escapeHtml(match[0]);
    } else {
      let label = escapeHtml(cleanUrl);
      if (/instagram\.com\/(?:p|reel|stories)\//i.test(cleanUrl)) {
        label = "📸 Instagram ↗";
      } else if (/tiktok\.com\//i.test(cleanUrl)) {
        label = "🎵 TikTok ↗";
      }
      result += `<a href="${safeHref}" target="_blank" rel="noopener noreferrer" style="color: #2563eb; text-decoration: underline; font-weight: 600;">${label}</a>${escapeHtml(trailing)}`;
    }
    lastIndex = urlRe.lastIndex;
  }

  result += escapeHtml(rawText.slice(lastIndex));
  return result;
}
