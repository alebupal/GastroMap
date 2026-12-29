import React from "react";
import DocsViewer from "../../../src/components/docs/DocsViewer";
import documentacionEs from "../../../DOCUMENTACION.md?raw";
import documentationEn from "../../../DOCUMENTATION.md?raw";
import changelogEs from "../../../CHANGELOG_ES.md?raw";
import changelogEn from "../../../CHANGELOG.md?raw";
import readmeEs from "../../../README_ES.md?raw";
import readmeEn from "../../../README.md?raw";
import sponsorsEn from "../../../SPONSORS.md?raw";
import sponsorsEs from "../../../SPONSORS_ES.md?raw";
import selfHostingEs from "../../../SELF_HOSTING_ES.md?raw";
import selfHostingEn from "../../../SELF_HOSTING.md?raw";
import privacyEs from "../../../PRIVACY_ES.md?raw";
import privacyEn from "../../../PRIVACY.md?raw";
import securityEs from "../../../SECURITY_ES.md?raw";
import securityEn from "../../../SECURITY.md?raw";
import contributingEs from "../../../CONTRIBUTING_ES.md?raw";
import contributingEn from "../../../CONTRIBUTING.md?raw";

const LOCAL_DOCS = {
  "docs:es": { filename: "DOCUMENTACION.md", content: documentacionEs },
  "docs:en": { filename: "DOCUMENTATION.md", content: documentationEn },
  "changelog:es": { filename: "CHANGELOG_ES.md", content: changelogEs },
  "changelog:en": { filename: "CHANGELOG.md", content: changelogEn },
  "readme:es": { filename: "README_ES.md", content: readmeEs },
  "readme:en": { filename: "README.md", content: readmeEn },
  "sponsors:es": { filename: "SPONSORS_ES.md", content: sponsorsEs },
  "sponsors:en": { filename: "SPONSORS.md", content: sponsorsEn },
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
