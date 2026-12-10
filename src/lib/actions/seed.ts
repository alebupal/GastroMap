"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser, hashPassword } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import {
  clampDemoResetInterval,
  deleteDemoCore,
  ensureDemoAccountsExist,
  executeDemoResetInternal,
  getDemoAutoResetConfig,
  saveDemoAutoResetSettings,
  seedDemoCore,
  setDemoAutoResetLockPin,
  syncDemoAutoResetScheduler,
  verifyDemoAutoResetLock,
  type DemoAutoResetConfig,
  type DemoAutoResetScope,
} from "@/lib/demo-auto-reset";

const DEMO_ADMIN_USER = {
  username: "admin",
  name: "Administrador Demo",
  email: "admin@gastromap.local",
  role: "admin" as const,
  locale: "es",
};

export async function seedDemoPlacesAction() {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "admin") {
    return {
      error: "No autorizado. Solo los administradores pueden cargar los datos de demostración.",
    };
  }

  const adminPasswordHash = await hashPassword("admin");
  const { count, insertedCount } = await seedDemoCore({
    actor: { id: currentUser.id, username: currentUser.username },
    adminUser: DEMO_ADMIN_USER,
    adminPasswordHash,
  });

  revalidatePath("/");
  return { success: true, count, insertedCount };
}

export async function deleteDemoPlacesAction(lockPin?: string | null) {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "admin") {
    return {
      error: "No autorizado. Solo los administradores pueden eliminar los datos de demostración.",
    };
  }

  const lockCheck = await verifyDemoAutoResetLock(lockPin);
  if (!lockCheck.ok) {
    return { error: lockCheck.error };
  }

  const count = await deleteDemoCore(currentUser.id);
  revalidatePath("/");
  return { success: true, count };
}

export async function getDemoAutoResetConfigAction(): Promise<DemoAutoResetConfig | null> {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "admin") {
    return null;
  }
  return getDemoAutoResetConfig();
}

export async function configureDemoAutoResetAction(payload: {
  enabled: boolean;
  intervalMinutes: number;
  scope: DemoAutoResetScope;
  resetNow?: boolean;
  lockPin?: string | null;
  newLockPin?: string | null;
  removeLockPin?: boolean;
}): Promise<{ success?: boolean; config?: DemoAutoResetConfig; error?: string }> {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "admin") {
    return {
      error: "No autorizado. Solo los administradores pueden configurar la demo automática.",
    };
  }

  const lockCheck = await verifyDemoAutoResetLock(payload.lockPin);
  if (!lockCheck.ok) {
    return { error: lockCheck.error };
  }

  const cleanNewPin = payload.newLockPin?.trim() ?? "";
  if (payload.enabled && cleanNewPin.length > 0 && cleanNewPin.length < 4) {
    return {
      error: "El PIN / clave maestra de bloqueo debe tener al menos 4 caracteres.",
    };
  }

  const intervalMinutes = clampDemoResetInterval(payload.intervalMinutes);
  const scope: DemoAutoResetScope =
    payload.scope === "full_instance" ? "full_instance" : "demo_only";

  if (!payload.enabled) {
    await saveDemoAutoResetSettings({
      enabled: false,
      intervalMinutes,
      scope,
      nextResetAt: null,
    });
    await setDemoAutoResetLockPin(null);
    syncDemoAutoResetScheduler();

    await logAudit({
      actorUserId: currentUser.id,
      entityType: "system",
      entityId: "demo_auto_reset",
      action: "demo_auto_reset_configured",
      metadata: { enabled: false, intervalMinutes, scope },
    });

    revalidatePath("/");
    revalidatePath("/admin");
    revalidatePath("/login");
    const updated = await getDemoAutoResetConfig();
    return { success: true, config: updated };
  }

  const previousConfig = await getDemoAutoResetConfig();
  const nextResetAt = new Date(Date.now() + intervalMinutes * 60_000).toISOString();

  await saveDemoAutoResetSettings({
    enabled: true,
    intervalMinutes,
    scope,
    nextResetAt,
  });

  if (payload.removeLockPin) {
    await setDemoAutoResetLockPin(null);
  } else if (cleanNewPin.length >= 4) {
    await setDemoAutoResetLockPin(cleanNewPin);
  }

  const shouldRunNow =
    payload.resetNow === true || !previousConfig.enabled;

  if (shouldRunNow) {
    await executeDemoResetInternal(scope, {
      trigger: "manual",
      actorUserId: currentUser.id,
      actorUsername: currentUser.username,
      intervalMinutes,
      setNextFromEnabled: true,
    });
  } else {
    await ensureDemoAccountsExist();
  }

  syncDemoAutoResetScheduler();

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "system",
    entityId: "demo_auto_reset",
    action: "demo_auto_reset_configured",
    metadata: {
      enabled: true,
      intervalMinutes,
      scope,
      executedNow: shouldRunNow,
    },
  });

  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/login");
  const updated = await getDemoAutoResetConfig();
  return { success: true, config: updated };
}

export async function runDemoResetNowAction(): Promise<{
  success?: boolean;
  count?: number;
  config?: DemoAutoResetConfig;
  error?: string;
}> {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "admin") {
    return {
      error: "No autorizado. Solo los administradores pueden reiniciar la demo.",
    };
  }

  const currentConfig = await getDemoAutoResetConfig();
  const result = await executeDemoResetInternal(currentConfig.scope, {
    trigger: "manual",
    actorUserId: currentUser.id,
    actorUsername: currentUser.username,
    intervalMinutes: currentConfig.intervalMinutes,
    setNextFromEnabled: currentConfig.enabled,
  });

  syncDemoAutoResetScheduler();
  const updated = await getDemoAutoResetConfig();
  return { success: true, count: result.count, config: updated };
}
