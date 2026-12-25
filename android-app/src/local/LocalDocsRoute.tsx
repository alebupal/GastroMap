import React from "react";
import DocsViewer from "../../../src/components/docs/DocsViewer";
import documentacionEs from "../../../DOCUMENTACION.MD?raw";
import documentationEn from "../../../DOCUMENTATION.MD?raw";
import changelogEs from "../../../CHANGELOG_ES.MD?raw";
import changelogEn from "../../../CHANGELOG.MD?raw";
import readmeEs from "../../../README_ES.MD?raw";
import readmeEn from "../../../README.MD?raw";
import sponsorsEn from "../../../SPONSORS.MD?raw";
import sponsorsEs from "../../../SPONSORS_ES.MD?raw";

const LOCAL_DOCS = {
  "docs:es": { filename: "DOCUMENTACION.MD", content: documentacionEs },
  "docs:en": { filename: "DOCUMENTATION.MD", content: documentationEn },
  "changelog:es": { filename: "CHANGELOG_ES.MD", content: changelogEs },
  "changelog:en": { filename: "CHANGELOG.MD", content: changelogEn },
  "readme:es": { filename: "README_ES.MD", content: readmeEs },
  "readme:en": { filename: "README.MD", content: readmeEn },
  "sponsors:es": { filename: "SPONSORS_ES.MD", content: sponsorsEs },
  "sponsors:en": { filename: "SPONSORS.MD", content: sponsorsEn },
} as const;

export default function LocalDocsRoute() {
  return <DocsViewer hasGlobalHeader localDocs={LOCAL_DOCS} />;
}
