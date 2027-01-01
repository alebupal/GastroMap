import crypto from "crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { hashPassword } from "@/lib/auth";
import { GHOST_USER_EMAIL, GHOST_USER_USERNAME } from "@/lib/ghost";

/**
 * Helper INTERNO solo servidor (sin directiva "use server").
 * Garantiza la existencia del usuario fantasma deshabilitado para conservar autoría anónima.
 */
export async function ensureGhostUser(): Promise<string> {
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, GHOST_USER_EMAIL))
    .limit(1);
  if (existing) return existing.id;

  const passwordHash = await hashPassword(crypto.randomUUID());
  const [created] = await db
    .insert(users)
    .values({
      username: GHOST_USER_USERNAME,
      name: "Usuario eliminado",
      email: GHOST_USER_EMAIL,
      passwordHash,
      role: "user",
      status: "disabled",
      locale: "es",
    })
    .returning({ id: users.id });
  return created.id;
}
