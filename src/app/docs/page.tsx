import DocsViewer from "@/components/docs/DocsViewer";
import { UserHeader } from "@/components/profile/UserHeader";
import { getCurrentUser } from "@/lib/auth";
import { getActiveWorkspace } from "@/lib/workspace";
import { isExploreListsEnabled } from "@/lib/actions/settings";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Documentación y Changelog | GastroMap",
  description: "Guía oficial, novedades de versiones y documentación de GastroMap",
};

type ValidDocTab =
  | "docs"
  | "readme"
  | "changelog"
  | "sponsors"
  | "self-hosting"
  | "privacy"
  | "security"
  | "contributing";

const VALID_TABS = new Set<ValidDocTab>([
  "docs",
  "readme",
  "changelog",
  "sponsors",
  "self-hosting",
  "privacy",
  "security",
  "contributing",
]);

interface DocsPageProps {
  searchParams: Promise<{ tab?: string; lang?: "es" | "en" }>;
}

export default async function DocsPage({ searchParams }: DocsPageProps) {
  const [params, currentUser, workspace, exploreListsEnabled] = await Promise.all([
    searchParams,
    getCurrentUser(),
    getActiveWorkspace(),
    isExploreListsEnabled(),
  ]);
  const initialTab: ValidDocTab =
    params.tab && VALID_TABS.has(params.tab as ValidDocTab)
      ? (params.tab as ValidDocTab)
      : "docs";
  const initialLang = params.lang === "en" ? "en" : "es";

  return (
    <div className="min-h-screen bg-[#faf8ff] dark:bg-[#0b1120] text-slate-900 dark:text-slate-100 flex flex-col justify-between transition-colors duration-200">
      {currentUser && (
        <div className="max-w-[1720px] mx-auto w-full px-4 sm:px-6 lg:px-8 pt-3">
          <UserHeader
            currentUser={currentUser}
            workspace={workspace}
            exploreListsEnabled={exploreListsEnabled}
          />
        </div>
      )}
      <DocsViewer
        initialTab={initialTab}
        initialLang={initialLang}
        hasGlobalHeader={Boolean(currentUser)}
      />
    </div>
  );
}
