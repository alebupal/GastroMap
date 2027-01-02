"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import crypto from "crypto";
import { eq, or, desc, and, isNull, gt, sql, aliasedTable } from "drizzle-orm";
import { db } from "@/db";
import {
  users,
  invitations,
  groupInvitations,
  groupInvitationUses,
  sharingGroups,
  sharingGroupMembers,
  groupJoinRequests,
} from "@/db/schema";
import { logAudit } from "@/lib/audit";
import { validateRegistrationFields } from "@/lib/registration-validation";
import {
  rateLimit,
  resetRateLimit,
  rateLimitByKey,
  resetRateLimitByKey,
} from "@/lib/rate-limit";
import {
  hashPassword,
  verifyPassword,
  createSession,
  setSessionCookie,
  deleteSessionCookie,
  setImpersonatorSessionCookie,
  deleteImpersonatorSessionCookie,
  validateSessionToken,
  getCurrentUser,
  countUsers,
  invalidateSession,
} from "@/lib/auth";
import { LOCALE_COOKIE, isLocale } from "@/lib/i18n/config";
import { isPublicRegistrationEnabled } from "@/lib/actions/settings";
import {
  ACTIVE_SPACE_COOKIE,
  buildScopeKey,
  ensureDefaultOccasionsForScope,
} from "@/lib/workspace";

function sanitizeCallbackUrl(raw: unknown): string {
  if (typeof raw !== "string") return "/";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return "/";
  return trimmed;
}

export interface ActionResult {
  success?: boolean;
  pendingApproval?: boolean;
  error?: string;
  url?: string;
  redirectTo?: string;
}

/**
 * Crea el primer usuario Administrador (solo disponible cuando la base de datos está vacía).
 */
export async function setupAdminAction(formData: FormData): Promise<ActionResult> {
  const total = await countUsers();
  if (total > 0) {
    return { error: "El sistema ya ha sido inicializado con un administrador." };
  }

  const validated = validateRegistrationFields({
    name: formData.get("name") as string,
    username: formData.get("username") as string,
    email: formData.get("email") as string,
    password: formData.get("password") as string,
    confirmPassword: formData.get("confirmPassword") as string,
  });
  if (!validated.success) {
    return { error: validated.error };
  }
  const { name, username, email, password } = validated.data;

  const passwordHash = await hashPassword(password);

  const [newUser] = await db
    .insert(users)
    .values({
      name,
      username,
      email,
      passwordHash,
      role: "admin",
    })
    .returning();

  await ensureDefaultOccasionsForScope(buildScopeKey(null, newUser.id));

  const session = await createSession(newUser.id);
  await setSessionCookie(session.id, session.expiresAt);

  redirect("/");
}

/**
 * Registro público abierto (/register) cuando allow_public_registration === 'true'.
 * Crea al usuario con su «Mapa Personal» inicializado y redirige a callbackUrl o '/'.
 */
export async function registerPublicAction(formData: FormData): Promise<ActionResult> {
  const enabled = await isPublicRegistrationEnabled();
  if (!enabled) {
    return {
      error: "El registro público está desactivado en este momento. Solicita una invitación.",
    };
  }

  const reg = await rateLimit("public-register", 6, 15 * 60 * 1000);
  if (!reg.allowed) {
    const mins = Math.max(1, Math.ceil(reg.retryAfterSec / 60));
    return { error: `Demasiados intentos de registro. Espera ${mins} min.` };
  }

  const validated = validateRegistrationFields({
    name: formData.get("name") as string,
    username: formData.get("username") as string,
    email: formData.get("email") as string,
    password: formData.get("password") as string,
    confirmPassword: formData.get("confirmPassword") as string,
  });
  const callbackUrl = sanitizeCallbackUrl(formData.get("callbackUrl"));

  if (!validated.success) {
    return { error: validated.error };
  }
  const { name, username, email, password } = validated.data;

  const [existingUser] = await db
    .select({ id: users.id })
    .from(users)
    .where(or(eq(users.email, email), eq(users.username, username)))
    .limit(1);

  if (existingUser) {
    return { error: "Ya existe una cuenta con este correo o nombre de usuario." };
  }

  const passwordHash = await hashPassword(password);

  const [newUser] = await db
    .insert(users)
    .values({
      name,
      username,
      email,
      passwordHash,
      role: "user",
    })
    .returning();

  // Inicializar los 8 planes base de su Mapa Personal
  await ensureDefaultOccasionsForScope(buildScopeKey(null, newUser.id));

  const cookieStore = await (await import("next/headers")).cookies();
  cookieStore.set(ACTIVE_SPACE_COOKIE, "personal", {
    path: "/",
    maxAge: 31536000,
    sameSite: "lax",
  });

  await logAudit({
    actorUserId: newUser.id,
    entityType: "user",
    entityId: newUser.id,
    action: "user_registered_public",
    metadata: { username },
  });

  const session = await createSession(newUser.id);
  await setSessionCookie(session.id, session.expiresAt);

  redirect(callbackUrl);
}

/**
 * Inicia sesión con usuario o correo y contraseña.
 */
export async function loginAction(formData: FormData): Promise<ActionResult> {
  const identifier = (
    (formData.get("identifier") || formData.get("email")) as string
  )?.trim().toLowerCase().replace(/^@/, "");
  const password = formData.get("password") as string;

  if (!identifier || !password) {
    return { error: "Introduce tu usuario o correo y contraseña." };
  }

  if (password.length > 256) {
    return { error: "Credenciales incorrectas." };
  }

  // Anti fuerza bruta: 8 intentos / 10 min por IP+usuario y tope global por cuenta
  const limit = await rateLimit("login", 8, 10 * 60 * 1000, identifier);
  if (!limit.allowed) {
    const mins = Math.ceil(limit.retryAfterSec / 60);
    return { error: `Demasiados intentos. Vuelve a probar en ${mins} min.` };
  }
  const acctLimit = rateLimitByKey("login_acct", identifier, 16, 15 * 60 * 1000);
  if (!acctLimit.allowed) {
    const mins = Math.ceil(acctLimit.retryAfterSec / 60);
    return { error: `Demasiados intentos sobre esta cuenta. Vuelve a probar en ${mins} min.` };
  }

  const [user] = await db
    .select()
    .from(users)
    .where(or(eq(users.email, identifier), eq(users.username, identifier)))
    .limit(1);

  if (!user) {
    return { error: "Credenciales incorrectas." };
  }

  if (user.status === "disabled") {
    return { error: "Tu cuenta está desactivada. Contacta con un administrador." };
  }

  const isValid = await verifyPassword(user.passwordHash, password);
  if (!isValid) {
    return { error: "Credenciales incorrectas." };
  }

  await resetRateLimit("login", identifier);
  resetRateLimitByKey("login_acct", identifier);
  const session = await createSession(user.id);
  await setSessionCookie(session.id, session.expiresAt);

  // Sincronizar cookie de idioma preferido por el usuario
  if (user.locale && isLocale(user.locale)) {
    const cookieStore = await (await import("next/headers")).cookies();
    cookieStore.set(LOCALE_COOKIE, user.locale, {
      path: "/",
      maxAge: 31536000,
      sameSite: "lax",
    });
  }

  const callbackUrl = sanitizeCallbackUrl(formData.get("callbackUrl"));
  redirect(callbackUrl);
}

/**
 * Guarda el idioma preferido del usuario en la base de datos.
 */
export async function updateUserLocaleAction(locale: string): Promise<{ success: boolean }> {
  try {
    const user = await getCurrentUser();
    if (user && isLocale(locale)) {
      await db.update(users).set({ locale }).where(eq(users.id, user.id));
    }
    return { success: true };
  } catch (err) {
    console.error("Error updating user locale:", err);
    return { success: false };
  }
}

/**
 * Cierra la sesión activa.
 */
export async function logoutAction(): Promise<void> {
  const cookieStore = await (await import("next/headers")).cookies();
  const sessionId = cookieStore.get("gastromap_session")?.value;
  if (sessionId) {
    await invalidateSession(sessionId);
  }
  await deleteSessionCookie();
  await deleteImpersonatorSessionCookie();
  redirect("/login");
}

/**
 * Permite a un administrador iniciar sesión temporalmente como otro usuario activo
 * conservando su sesión de administrador en una cookie HttpOnly separada.
 */
export async function impersonateUserAction(
  targetUserId: string
): Promise<{ success?: boolean; error?: string }> {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "admin") {
    return { error: "No autorizado. Solo los administradores pueden usar esta opción." };
  }

  if (targetUserId === currentUser.id) {
    return { error: "Ya estás conectado con esta cuenta." };
  }

  const [targetUser] = await db
    .select()
    .from(users)
    .where(eq(users.id, targetUserId))
    .limit(1);

  if (!targetUser) {
    return { error: "Usuario no encontrado." };
  }

  if (targetUser.status === "disabled") {
    return { error: "No puedes entrar como un usuario desactivado." };
  }

  const { getDemoAutoResetConfig } = await import("@/lib/demo-auto-reset");
  if (
    (await getDemoAutoResetConfig()).locked &&
    !targetUser.email.toLowerCase().endsWith("@gastromap.local")
  ) {
    return { error: "En modo demo bloqueado solo se pueden suplantar cuentas de demostración." };
  }

  const cookieStore = await (await import("next/headers")).cookies();
  const existingImpersonatorToken = cookieStore.get("gastromap_impersonator_session")?.value;
  const currentAdminToken = existingImpersonatorToken || cookieStore.get("gastromap_session")?.value;

  if (!currentAdminToken) {
    return { error: "Sesión de administrador no válida." };
  }

  const adminAuth = await validateSessionToken(currentAdminToken);
  if (!adminAuth || adminAuth.user.role !== "admin") {
    return { error: "Sesión de administrador no válida." };
  }

  // Guardar sesión del admin en cookie dedicada y crear sesión temporal para el usuario destino
  await setImpersonatorSessionCookie(adminAuth.session.id, adminAuth.session.expiresAt);
  const impersonatedSession = await createSession(targetUser.id, false);
  await setSessionCookie(impersonatedSession.id, impersonatedSession.expiresAt);

  await logAudit({
    actorUserId: adminAuth.user.id,
    entityType: "user",
    entityId: targetUser.id,
    action: "impersonation_started",
    metadata: {
      targetUsername: targetUser.username || targetUser.name,
    },
  });

  revalidatePath("/");
  return { success: true };
}

/**
 * Finaliza la suplantación de usuario y restaura automáticamente la sesión del administrador.
 */
export async function stopImpersonationAction(): Promise<void> {
  const cookieStore = await (await import("next/headers")).cookies();
  const currentSessionId = cookieStore.get("gastromap_session")?.value;
  const adminSessionId = cookieStore.get("gastromap_impersonator_session")?.value;

  let targetUsername: string | null = null;
  if (currentSessionId) {
    const currentAuth = await validateSessionToken(currentSessionId);
    if (currentAuth) {
      targetUsername = currentAuth.user.username || currentAuth.user.name;
    }
    if (currentSessionId !== adminSessionId) {
      await invalidateSession(currentSessionId);
    }
  }

  await deleteImpersonatorSessionCookie();

  if (adminSessionId) {
    const adminAuth = await validateSessionToken(adminSessionId);
    if (adminAuth && adminAuth.user.role === "admin") {
      await setSessionCookie(adminAuth.session.id, adminAuth.session.expiresAt);
      await logAudit({
        actorUserId: adminAuth.user.id,
        entityType: "user",
        entityId: adminAuth.user.id,
        action: "impersonation_ended",
        metadata: { targetUsername },
      });
      revalidatePath("/");
      redirect("/admin");
    }
  }

  await deleteSessionCookie();
  redirect("/login");
}

/**
 * Genera un enlace de invitación (solo para administradores).
 */
export async function createInvitationAction(formData: FormData): Promise<ActionResult> {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "admin") {
    return { error: "No tienes permisos de administrador para invitar usuarios." };
  }

  const invitedEmail = (formData.get("email") as string)?.trim().toLowerCase() || null;
  const role = (formData.get("role") as string) === "admin" ? "admin" : "user";
  const parsedDays = parseInt((formData.get("days") as string) || "7", 10);
  const safeDays = Number.isFinite(parsedDays) ? Math.min(365, Math.max(1, parsedDays)) : 7;

  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * safeDays);

  const [invitation] = await db
    .insert(invitations)
    .values({
      token,
      email: invitedEmail,
      role,
      createdById: currentUser.id,
      expiresAt,
    })
    .returning();

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "invitation",
    entityId: invitation.id,
    action: "invitation_created",
    metadata: { role, email: invitedEmail },
  });

  revalidatePath("/admin");
  return {
    success: true,
    url: `/invite/${invitation.token}`,
  };
}

/**
 * Registra un nuevo usuario consumiendo un token de invitación válido.
 */
export async function registerWithInvitationAction(
  token: string,
  formData: FormData
): Promise<ActionResult> {
  const reg = await rateLimit("register", 10, 15 * 60 * 1000);
  if (!reg.allowed) {
    return { error: "Demasiados intentos de registro. Inténtalo más tarde." };
  }

  const cleanToken = (token || "").trim();
  if (!cleanToken) {
    return { error: "La invitación no es válida o ya ha expirado." };
  }

  const [invitation] = await db
    .select()
    .from(invitations)
    .where(eq(invitations.token, cleanToken))
    .limit(1);

  if (
    !invitation ||
    invitation.expiresAt <= new Date() ||
    invitation.usedAt !== null
  ) {
    return { error: "La invitación no es válida o ya ha sido utilizada o expirada." };
  }

  const validated = validateRegistrationFields({
    name: formData.get("name") as string,
    username: formData.get("username") as string,
    email: formData.get("email") as string,
    password: formData.get("password") as string,
    confirmPassword: formData.get("confirmPassword") as string,
  });

  if (!validated.success) {
    return { error: validated.error };
  }
  const { name, username, email, password } = validated.data;

  if (invitation.email && invitation.email !== email) {
    return { error: `Esta invitación está restringida a ${invitation.email}.` };
  }

  // Comprobar si el email o username ya existen
  const [existingUser] = await db
    .select({ id: users.id })
    .from(users)
    .where(or(eq(users.email, email), eq(users.username, username)))
    .limit(1);

  if (existingUser) {
    return { error: "Ya existe una cuenta con este correo o nombre de usuario." };
  }

  const passwordHash = await hashPassword(password);

  let newUser: typeof users.$inferSelect;
  try {
    newUser = await db.transaction(async (tx) => {
      // Consumo atómico de la invitación (evita TOCTOU en peticiones paralelas)
      const [claimed] = await tx
        .update(invitations)
        .set({ usedAt: new Date() })
        .where(
          and(
            eq(invitations.id, invitation.id),
            isNull(invitations.usedAt),
            gt(invitations.expiresAt, new Date())
          )
        )
        .returning({ id: invitations.id });

      if (!claimed) {
        throw new Error("INVITE_ALREADY_USED");
      }

      const [inserted] = await tx
        .insert(users)
        .values({
          name,
          username,
          email,
          passwordHash,
          role: invitation.role,
        })
        .returning();

      await tx
        .update(invitations)
        .set({ usedById: inserted.id })
        .where(eq(invitations.id, claimed.id));

      return inserted;
    });
  } catch (err) {
    if (err instanceof Error && err.message === "INVITE_ALREADY_USED") {
      return { error: "La invitación no es válida o ya ha sido utilizada o expirada." };
    }
    const pgCode = (err as { code?: string })?.code;
    if (pgCode === "23505") {
      return { error: "Ya existe una cuenta con este correo o nombre de usuario." };
    }
    return { error: "No se pudo crear la cuenta. Inténtalo de nuevo." };
  }

  // Inicializar los 8 planes base de su Mapa Personal
  await ensureDefaultOccasionsForScope(buildScopeKey(null, newUser.id));

  await logAudit({
    actorUserId: newUser.id,
    entityType: "user",
    entityId: newUser.id,
    action: "user_registered",
    metadata: { username, role: invitation.role },
  });

  // Limpiar cualquier sesión o suplantación anterior antes de iniciar sesión con la nueva cuenta
  const cookieStore = await (await import("next/headers")).cookies();
  const prevSessionId = cookieStore.get("gastromap_session")?.value;
  if (prevSessionId) {
    await invalidateSession(prevSessionId);
  }
  await deleteImpersonatorSessionCookie();

  const session = await createSession(newUser.id);
  await setSessionCookie(session.id, session.expiresAt);
  cookieStore.set(ACTIVE_SPACE_COOKIE, "personal", {
    path: "/",
    maxAge: 31536000,
    sameSite: "lax",
  });

  revalidatePath("/");
  return { success: true, redirectTo: "/" };
}

/**
 * Registra un nuevo usuario directamente desde una invitación de grupo (/groups/join/[token]),
 * sin exigir una segunda invitación de plataforma, inicializa su Mapa Personal y lo une al grupo.
 */
export async function registerWithGroupInviteAction(
  token: string,
  formData: FormData
): Promise<ActionResult> {
  const reg = await rateLimit("register", 10, 15 * 60 * 1000);
  if (!reg.allowed) {
    return { error: "Demasiados intentos de registro. Inténtalo más tarde." };
  }

  const cleanToken = (token || "").trim();
  if (!cleanToken) {
    return { error: "La invitación del grupo no es válida o ha caducado." };
  }

  const [invite] = await db
    .select({
      id: groupInvitations.id,
      groupId: groupInvitations.groupId,
      expiresAt: groupInvitations.expiresAt,
      neverExpires: groupInvitations.neverExpires,
      usedCount: groupInvitations.usedCount,
      maxUses: groupInvitations.maxUses,
      revokedAt: groupInvitations.revokedAt,
      groupName: sharingGroups.name,
      requireJoinApproval: sharingGroups.requireJoinApproval,
    })
    .from(groupInvitations)
    .innerJoin(sharingGroups, eq(groupInvitations.groupId, sharingGroups.id))
    .where(eq(groupInvitations.token, cleanToken))
    .limit(1);

  if (
    !invite ||
    invite.revokedAt ||
    (!invite.neverExpires && new Date(invite.expiresAt).getTime() < Date.now()) ||
    (invite.maxUses !== null && (invite.usedCount || 0) >= invite.maxUses)
  ) {
    return { error: "El enlace de invitación del grupo no es válido, ha caducado o ya ha sido utilizado." };
  }

  const validated = validateRegistrationFields({
    name: formData.get("name") as string,
    username: formData.get("username") as string,
    email: formData.get("email") as string,
    password: formData.get("password") as string,
    confirmPassword: formData.get("confirmPassword") as string,
  });

  if (!validated.success) {
    return { error: validated.error };
  }
  const { name, username, email, password } = validated.data;

  const [existingUser] = await db
    .select({ id: users.id })
    .from(users)
    .where(or(eq(users.email, email), eq(users.username, username)))
    .limit(1);

  if (existingUser) {
    return { error: "Ya existe una cuenta con este correo o nombre de usuario. Inicia sesión arriba para unirte." };
  }

  const passwordHash = await hashPassword(password);

  let newUser: typeof users.$inferSelect;
  try {
    newUser = await db.transaction(async (tx) => {
      // Consumo atómico del cupo de invitación de grupo (evita TOCTOU)
      const [claimed] = await tx
        .update(groupInvitations)
        .set({ usedCount: sql`coalesce(${groupInvitations.usedCount}, 0) + 1` })
        .where(
          and(
            eq(groupInvitations.id, invite.id),
            isNull(groupInvitations.revokedAt),
            sql`(${groupInvitations.neverExpires} = true or ${groupInvitations.expiresAt} > now())`,
            sql`(${groupInvitations.maxUses} is null or coalesce(${groupInvitations.usedCount}, 0) < ${groupInvitations.maxUses})`
          )
        )
        .returning({ id: groupInvitations.id });

      if (!claimed) {
        throw new Error("GROUP_INVITE_EXHAUSTED");
      }

      const [inserted] = await tx
        .insert(users)
        .values({
          name,
          username,
          email,
          passwordHash,
          role: "user",
        })
        .returning();

      if (invite.requireJoinApproval) {
        await tx
          .insert(groupJoinRequests)
          .values({
            groupId: invite.groupId,
            userId: inserted.id,
            invitationId: invite.id,
            status: "pending",
          })
          .onConflictDoNothing();
      } else {
        await tx
          .insert(sharingGroupMembers)
          .values({
            groupId: invite.groupId,
            userId: inserted.id,
            role: "member",
          })
          .onConflictDoNothing();
      }

      await tx
        .insert(groupInvitationUses)
        .values({
          invitationId: invite.id,
          userId: inserted.id,
        })
        .onConflictDoNothing();

      return inserted;
    });
  } catch (err) {
    if (err instanceof Error && err.message === "GROUP_INVITE_EXHAUSTED") {
      return { error: "El enlace de invitación del grupo no es válido, ha caducado o ya ha sido utilizado." };
    }
    const pgCode = (err as { code?: string })?.code;
    if (pgCode === "23505") {
      return { error: "Ya existe una cuenta con este correo o nombre de usuario." };
    }
    return { error: "No se pudo crear la cuenta. Inténtalo de nuevo." };
  }

  await ensureDefaultOccasionsForScope(buildScopeKey(null, newUser.id));

  const cookieStore = await (await import("next/headers")).cookies();
  const prevSessionId = cookieStore.get("gastromap_session")?.value;
  if (prevSessionId) {
    await invalidateSession(prevSessionId);
  }
  await deleteImpersonatorSessionCookie();

  const session = await createSession(newUser.id);
  await setSessionCookie(session.id, session.expiresAt);

  if (invite.requireJoinApproval) {
    cookieStore.set(ACTIVE_SPACE_COOKIE, "personal", {
      path: "/",
      maxAge: 31536000,
      sameSite: "lax",
    });

    await logAudit({
      actorUserId: newUser.id,
      entityType: "group",
      entityId: invite.groupId,
      action: "user_registered_group_join_requested",
      metadata: { username, groupName: invite.groupName },
    });

    revalidatePath("/");
    return {
      success: true,
      pendingApproval: true,
      redirectTo: `/groups/join/${cleanToken}`,
    };
  }

  cookieStore.set(ACTIVE_SPACE_COOKIE, `group:${invite.groupId}`, {
    path: "/",
    maxAge: 31536000,
    sameSite: "lax",
  });

  await logAudit({
    actorUserId: newUser.id,
    entityType: "group",
    entityId: invite.groupId,
    action: "user_registered_via_group_invite",
    metadata: { username, groupName: invite.groupName },
  });

  revalidatePath("/");
  return { success: true, redirectTo: "/" };
}

export interface SafeInvitation {
  id: string;
  token: string;
  email: string | null;
  role: string;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
  createdByName: string | null;
  createdByUsername: string | null;
  usedByName: string | null;
  usedByUsername: string | null;
  usedByEmail: string | null;
}

/**
 * Obtiene todas las invitaciones del sistema (solo accesible por administradores)
 */
export async function getAllInvitationsAction(): Promise<SafeInvitation[]> {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "admin") {
    return [];
  }

  const usedByUser = aliasedTable(users, "used_by_user");
  const rows = await db
    .select({
      id: invitations.id,
      token: invitations.token,
      email: invitations.email,
      role: invitations.role,
      expiresAt: invitations.expiresAt,
      usedAt: invitations.usedAt,
      createdAt: invitations.createdAt,
      createdByName: users.name,
      createdByUsername: users.username,
      usedByName: usedByUser.name,
      usedByUsername: usedByUser.username,
      usedByEmail: usedByUser.email,
    })
    .from(invitations)
    .leftJoin(users, eq(invitations.createdById, users.id))
    .leftJoin(usedByUser, eq(invitations.usedById, usedByUser.id))
    .orderBy(desc(invitations.createdAt));

  return rows;
}

/**
 * Elimina o revoca una invitación antes de que expire (solo accesible por administradores)
 */
export async function deleteInvitationAction(invitationId: string): Promise<{ success?: boolean; error?: string }> {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "admin") {
    return { error: "No autorizado. Solo los administradores pueden gestionar invitaciones." };
  }

  const [invitation] = await db
    .select()
    .from(invitations)
    .where(eq(invitations.id, invitationId))
    .limit(1);

  if (!invitation) {
    return { error: "La invitación no existe o ya ha sido eliminada." };
  }

  await db.delete(invitations).where(eq(invitations.id, invitationId));

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "invitation",
    entityId: invitationId,
    action: "invitation_deleted",
    metadata: { token: invitation.token, email: invitation.email },
  });

  revalidatePath("/");
  return { success: true };
}

