import React, { useCallback } from "react";
import DocsViewer, { type DocTab } from "../../../src/components/docs/DocsViewer";

type DocKey = `${DocTab}:${"es" | "en"}`;

const LOCAL_DOC_LOADERS: Record<
  DocKey,
  { filename: string; load: () => Promise<{ default: string }> }
> = {
  "docs:es": { filename: "DOCUMENTACION.md", load: () => import("../../../DOCUMENTACION.md?raw") },
  "docs:en": { filename: "DOCUMENTATION.md", load: () => import("../../../DOCUMENTATION.md?raw") },
  "changelog:es": { filename: "CHANGELOG_ES.md", load: () => import("../../../CHANGELOG_ES.md?raw") },
  "changelog:en": { filename: "CHANGELOG.md", load: () => import("../../../CHANGELOG.md?raw") },
  "readme:es": { filename: "README_ES.md", load: () => import("../../../README_ES.md?raw") },
  "readme:en": { filename: "README.md", load: () => import("../../../README.md?raw") },
  "sponsors:es": { filename: "SPONSORS_ES.md", load: () => import("../../../SPONSORS_ES.md?raw") },
  "sponsors:en": { filename: "SPONSORS.md", load: () => import("../../../SPONSORS.md?raw") },
  "self-hosting:es": {
    filename: "SELF_HOSTING_ES.md",
    load: () => import("../../../SELF_HOSTING_ES.md?raw"),
  },
  "self-hosting:en": {
    filename: "SELF_HOSTING.md",
    load: () => import("../../../SELF_HOSTING.md?raw"),
  },
  "privacy:es": { filename: "PRIVACY_ES.md", load: () => import("../../../PRIVACY_ES.md?raw") },
  "privacy:en": { filename: "PRIVACY.md", load: () => import("../../../PRIVACY.md?raw") },
  "security:es": { filename: "SECURITY_ES.md", load: () => import("../../../SECURITY_ES.md?raw") },
  "security:en": { filename: "SECURITY.md", load: () => import("../../../SECURITY.md?raw") },
  "contributing:es": {
    filename: "CONTRIBUTING_ES.md",
    load: () => import("../../../CONTRIBUTING_ES.md?raw"),
  },
  "contributing:en": {
    filename: "CONTRIBUTING.md",
    load: () => import("../../../CONTRIBUTING.md?raw"),
  },
};

export default function LocalDocsRoute() {
  const loadLocalDoc = useCallback(async (tab: DocTab, lang: "es" | "en") => {
    const entry = LOCAL_DOC_LOADERS[`${tab}:${lang}`];
    if (!entry) return null;
    const mod = await entry.load();
    return { filename: entry.filename, content: mod.default };
  }, []);

  return <DocsViewer hasGlobalHeader loadLocalDoc={loadLocalDoc} />;
}
