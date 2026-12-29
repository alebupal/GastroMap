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
import selfHostingEs from "../../../SELF_HOSTING_ES.md?raw";
import selfHostingEn from "../../../SELF_HOSTING.md?raw";
import privacyEs from "../../../PRIVACY_ES.md?raw";
import privacyEn from "../../../PRIVACY.md?raw";
import securityEs from "../../../SECURITY_ES.md?raw";
import securityEn from "../../../SECURITY.md?raw";
import contributingEs from "../../../CONTRIBUTING_ES.md?raw";
import contributingEn from "../../../CONTRIBUTING.md?raw";

const LOCAL_DOCS = {
  "docs:es": { filename: "DOCUMENTACION.MD", content: documentacionEs },
  "docs:en": { filename: "DOCUMENTATION.MD", content: documentationEn },
  "changelog:es": { filename: "CHANGELOG_ES.MD", content: changelogEs },
  "changelog:en": { filename: "CHANGELOG.MD", content: changelogEn },
  "readme:es": { filename: "README_ES.MD", content: readmeEs },
  "readme:en": { filename: "README.MD", content: readmeEn },
  "sponsors:es": { filename: "SPONSORS_ES.MD", content: sponsorsEs },
  "sponsors:en": { filename: "SPONSORS.MD", content: sponsorsEn },
  "self-hosting:es": { filename: "SELF_HOSTING_ES.md", content: selfHostingEs },
  "self-hosting:en": { filename: "SELF_HOSTING.md", content: selfHostingEn },
  "privacy:es": { filename: "PRIVACY_ES.md", content: privacyEs },
  "privacy:en": { filename: "PRIVACY.md", content: privacyEn },
  "security:es": { filename: "SECURITY_ES.md", content: securityEs },
  "security:en": { filename: "SECURITY.md", content: securityEn },
  "contributing:es": { filename: "CONTRIBUTING_ES.md", content: contributingEs },
  "contributing:en": { filename: "CONTRIBUTING.md", content: contributingEn },
} as const;

export default function LocalDocsRoute() {
  return <DocsViewer hasGlobalHeader localDocs={LOCAL_DOCS} />;
}
