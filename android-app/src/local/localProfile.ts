import { readLocalKv, writeLocalKv } from "./localSqlite";

export interface LocalProfile {
  name: string;
  username: string;
  email: string;
}

export const LOCAL_PROFILE_STORAGE_KEY = "gastromap_local_profile";
export const LOCAL_PROFILE_UPDATED_EVENT = "gastromap:local-profile-updated";

export const DEFAULT_LOCAL_PROFILE: LocalProfile = {
  name: "Mi Mapa Local",
  username: "local",
  email: "local@gastromap.app",
};

function sanitizeUsername(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^@+/, "")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "")
    .slice(0, 32);
  return cleaned || DEFAULT_LOCAL_PROFILE.username;
}

export function hasSavedLocalProfile(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return Boolean(readLocalKv(LOCAL_PROFILE_STORAGE_KEY));
  } catch {
    return false;
  }
}

export function getLocalProfile(): LocalProfile {
  if (typeof window === "undefined") return { ...DEFAULT_LOCAL_PROFILE };
  try {
    const raw = readLocalKv(LOCAL_PROFILE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LOCAL_PROFILE };
    const parsed = JSON.parse(raw) as Partial<LocalProfile>;
    return {
      name: (parsed.name || "").trim() || DEFAULT_LOCAL_PROFILE.name,
      username: sanitizeUsername(parsed.username || ""),
      email: (parsed.email || "").trim() || DEFAULT_LOCAL_PROFILE.email,
    };
  } catch {
    return { ...DEFAULT_LOCAL_PROFILE };
  }
}

export function saveLocalProfile(patch: Partial<LocalProfile>): LocalProfile {
  const current = getLocalProfile();
  const next: LocalProfile = {
    name: patch.name !== undefined ? patch.name.trim() || DEFAULT_LOCAL_PROFILE.name : current.name,
    username:
      patch.username !== undefined ? sanitizeUsername(patch.username) : current.username,
    email:
      patch.email !== undefined
        ? patch.email.trim() || DEFAULT_LOCAL_PROFILE.email
        : current.email,
  };
  if (typeof window !== "undefined") {
    try {
      writeLocalKv(LOCAL_PROFILE_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(LOCAL_PROFILE_UPDATED_EVENT, { detail: next }));
    } catch {
      /* Ignorar si storage está bloqueado */
    }
  }
  return next;
}
