import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { countUsers, getCurrentUser, verifyPassword } from "@/lib/auth";
import { getAllPlaces, getDismissedPlaceMatchesForPlaces } from "@/lib/actions/places";
import { getAllGroupsAdminAction } from "@/lib/actions/groups";
import { getOccasions, getTagsWithCount } from "@/lib/actions/taxonomy";
import { getSetting, isExploreListsEnabled, isPublicRegistrationEnabled } from "@/lib/actions/settings";
import { ensureDemoAutoResetIfDue, getDemoAutoResetConfig } from "@/lib/demo-auto-reset";
import { AdminDashboard } from "@/components/admin/AdminDashboard";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Panel de Administración | GastroMap",
  description: "Gestión centralizada de sitios gastronómicos, analítica, usuarios y configuración de GastroMap",
};

export default async function AdminPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  const userCount = await countUsers();
  if (userCount === 0) {
    redirect("/setup");
  }

  await ensureDemoAutoResetIfDue();

  const currentUser = await getCurrentUser();
  if (!currentUser) {
    redirect("/login");
  }

  // Solo administradores pueden acceder a /admin
  if (currentUser.role !== "admin") {
    redirect("/");
  }

  const resolvedParams = searchParams ? await searchParams : undefined;
  const initialTab = resolvedParams?.tab;

  const [
    places,
    allGroups,
    googlePlacesApiKey,
    publicRegistrationEnabled,
    exploreListsEnabled,
    demoAutoResetConfig,
  ] = await Promise.all([
    getAllPlaces(undefined, { forceAllForSuperAdmin: true }),
    getAllGroupsAdminAction(),
    getSetting("google_places_api_key"),
    isPublicRegistrationEnabled(),
    isExploreListsEnabled(),
    getDemoAutoResetConfig(),
  ]);

  const dismissedMatches = await getDismissedPlaceMatchesForPlaces(places.map((p) => p.id));

  // Detectar si el usuario admin mantiene la contraseña por defecto fuera del modo demo
  let hasDefaultAdminPassword = false;
  if (!demoAutoResetConfig.enabled) {
    const [defaultAdmin] = await db
      .select({ passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.username, "admin"))
      .limit(1);
    if (defaultAdmin?.passwordHash) {
      hasDefaultAdminPassword = await verifyPassword(defaultAdmin.passwordHash, "admin");
    }
  }

  // Agregar taxonomías de todos los grupos (o del Mapa Personal si aún no hay grupos)
  const targetGroupIds = allGroups.length > 0 ? allGroups.slice(0, 20).map((g) => g.id) : [null];
  const [occGroups, tagGroups] = await Promise.all([
    Promise.all(targetGroupIds.map((gid) => getOccasions(gid))),
    Promise.all(targetGroupIds.map((gid) => getTagsWithCount(gid))),
  ]);

  const occMap = new Map<string, (typeof occGroups)[number][number]>();
  for (const list of occGroups) {
    for (const o of list) {
      const prev = occMap.get(o.id);
      if (prev) {
        occMap.set(o.id, { ...prev, placesCount: prev.placesCount + o.placesCount });
      } else {
        occMap.set(o.id, o);
      }
    }
  }
  const tagMap = new Map<string, (typeof tagGroups)[number][number]>();
  for (const list of tagGroups) {
    for (const tg of list) {
      const prev = tagMap.get(tg.id);
      if (prev) {
        tagMap.set(tg.id, { ...prev, placesCount: prev.placesCount + tg.placesCount });
      } else {
        tagMap.set(tg.id, tg);
      }
    }
  }
  const occasionsList = Array.from(occMap.values());
  const tagsList = Array.from(tagMap.values());

  return (
    <AdminDashboard
      initialOccasions={occasionsList}
      initialTags={tagsList}
      allGroups={allGroups}
      allPlaces={places}
      initialDismissedMatches={dismissedMatches}
      googlePlacesApiKey={googlePlacesApiKey}
      publicRegistrationEnabled={publicRegistrationEnabled}
      exploreListsEnabled={exploreListsEnabled}
      initialDemoAutoResetConfig={demoAutoResetConfig}
      hasDefaultAdminPassword={hasDefaultAdminPassword}
      currentUser={currentUser}
      initialTab={initialTab}
    />
  );
}
