import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { countUsers, getCurrentUser, verifyPassword } from "@/lib/auth";
import { getAllPlaces, getDismissedPlaceMatchesForPlaces } from "@/lib/actions/places";
import { getAllGroupsAdminAction } from "@/lib/actions/groups";
import { getOccasions, getTagsWithCount } from "@/lib/actions/taxonomy";
import { isExploreListsEnabled, isPublicRegistrationEnabled } from "@/lib/actions/settings";
import { getSecretSetting } from "@/lib/settings-store";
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
    getSecretSetting("google_places_api_key"),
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

  // Detectar secretos de entorno inseguros o con valores placeholder (solo en producción y sin exponer valores)
  const insecureEnvVars: string[] = [];
  if (process.env.NODE_ENV === "production") {
    const knownPlaceholders = [
      "gastromap_secret_change_me",
      "gastromap_dev_only",
      "desarrollo_secreto_cambiar_en_produccion_min_32_chars",
      "dev_only_local_session_secret_do_not_use_in_prod",
      "generar_un_secreto_largo_aleatorio_para_firmar_cookies",
      "REPLACE_WITH_",
    ];
    const sessionSecret = process.env.SESSION_SECRET || "";
    if (
      sessionSecret.length < 32 ||
      knownPlaceholders.some((p) => sessionSecret.includes(p))
    ) {
      insecureEnvVars.push("SESSION_SECRET");
    }
    const dbUrl = process.env.DATABASE_URL || "";
    if (knownPlaceholders.some((p) => dbUrl.includes(p))) {
      insecureEnvVars.push("POSTGRES_PASSWORD / DATABASE_URL");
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
      insecureEnvVars={insecureEnvVars}
      currentUser={currentUser}
      initialTab={initialTab}
    />
  );
}
