import { isReservedGhostIdentity } from "@/lib/ghost";

export const NAME_MIN_LENGTH = 2;
export const NAME_MAX_LENGTH = 100;
export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 32;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

const USERNAME_REGEX = /^[a-z0-9_-]+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface RegistrationFieldsInput {
  name?: string | null;
  username?: string | null;
  email?: string | null;
  password?: string | null;
  confirmPassword?: string | null;
}

export interface ValidatedRegistrationFields {
  name: string;
  username: string;
  email: string;
  password: string;
}

export interface PasswordChecklistStatus {
  length: number;
  minLengthOk: boolean;
  hasConfirmValue: boolean;
  matchesConfirm: boolean;
}

export function normalizeUsernameCandidate(rawUsername: string | null | undefined, email: string): string {
  const clean = (rawUsername || "").trim().toLowerCase().replace(/^@/, "");
  if (clean) return clean;
  return (email.split("@")[0] || "").replace(/[^a-z0-9_-]/g, "");
}

/**
 * Evalúa en vivo los requisitos de contraseña y confirmación para mostrar ayuda visual al usuario.
 */
export function evaluatePasswordChecklist(
  password: string,
  confirmPassword: string
): PasswordChecklistStatus {
  return {
    length: password.length,
    minLengthOk: password.length >= PASSWORD_MIN_LENGTH && password.length <= PASSWORD_MAX_LENGTH,
    hasConfirmValue: confirmPassword.length > 0,
    matchesConfirm: password.length > 0 && password === confirmPassword,
  };
}

/**
 * Valida y normaliza de forma unificada los datos de registro de usuario (cliente y servidor).
 */
export function validateRegistrationFields(
  input: RegistrationFieldsInput
): { success: true; data: ValidatedRegistrationFields } | { success: false; error: string } {
  const name = (input.name || "").trim();
  const email = (input.email || "").trim().toLowerCase();
  const username = normalizeUsernameCandidate(input.username, email);
  const password = input.password || "";
  const confirmPassword = input.confirmPassword || "";

  if (name.length < NAME_MIN_LENGTH || name.length > NAME_MAX_LENGTH) {
    return {
      success: false,
      error: `El nombre debe tener entre ${NAME_MIN_LENGTH} y ${NAME_MAX_LENGTH} caracteres.`,
    };
  }

  if (username.length < USERNAME_MIN_LENGTH || username.length > USERNAME_MAX_LENGTH) {
    return {
      success: false,
      error: `El nombre de usuario (@usuario) debe tener entre ${USERNAME_MIN_LENGTH} y ${USERNAME_MAX_LENGTH} caracteres.`,
    };
  }

  if (!USERNAME_REGEX.test(username)) {
    return {
      success: false,
      error: "El nombre de usuario solo puede contener letras minúsculas, números, guiones (-) y guiones bajos (_).",
    };
  }

  if (isReservedGhostIdentity(username, email)) {
    return {
      success: false,
      error: "Ese nombre de usuario o correo está reservado por el sistema.",
    };
  }

  if (!email || !EMAIL_REGEX.test(email)) {
    return {
      success: false,
      error: "Por favor, introduce un correo electrónico válido (ej. nombre@dominio.com).",
    };
  }

  if (password.length < PASSWORD_MIN_LENGTH) {
    return {
      success: false,
      error: `La contraseña es demasiado corta: debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres (tienes ${password.length}).`,
    };
  }

  if (password.length > PASSWORD_MAX_LENGTH) {
    return {
      success: false,
      error: `La contraseña no puede superar los ${PASSWORD_MAX_LENGTH} caracteres.`,
    };
  }

  if (password !== confirmPassword) {
    return {
      success: false,
      error: "Las contraseñas no coinciden.",
    };
  }

  return {
    success: true,
    data: { name, username, email, password },
  };
}
