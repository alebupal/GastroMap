import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { registerHooks } from "node:module";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.join(__dirname, "..");
const srcDir = path.join(rootDir, "src");

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const rel = specifier.slice(2);
      const target = rel.endsWith(".json")
        ? path.join(srcDir, rel)
        : path.join(srcDir, `${rel}.ts`);
      return nextResolve(pathToFileURL(target).href, context);
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith(".json")) {
      return {
        format: "json",
        shortCircuit: true,
        source: fs.readFileSync(fileURLToPath(url), "utf8"),
      };
    }
    return nextLoad(url, context);
  },
});

const {
  validateRegistrationFields,
  evaluatePasswordChecklist,
  PASSWORD_MIN_LENGTH,
} = await import("../src/lib/registration-validation.ts");

test("validateRegistrationFields informa claramente cuando la contraseña tiene menos de 8 caracteres y valida todo", () => {
  const shortPass = validateRegistrationFields({
    name: "Laura",
    username: "laura",
    email: "laura@example.com",
    password: "1234",
    confirmPassword: "1234",
  });
  assert.equal(shortPass.success, false);
  if (!shortPass.success) {
    assert.match(shortPass.error, /8 caracteres/);
    assert.match(shortPass.error, /tienes 4/);
  }

  const badEmail = validateRegistrationFields({
    name: "Laura",
    username: "laura",
    email: "laura@invalido",
    password: "password123",
    confirmPassword: "password123",
  });
  assert.equal(badEmail.success, false);

  const ok = validateRegistrationFields({
    name: "  Laura ",
    username: "@Laura_99",
    email: "Laura@Example.com",
    password: "password123",
    confirmPassword: "password123",
  });
  assert.equal(ok.success, true);
  if (ok.success) {
    assert.equal(ok.data.username, "laura_99");
    assert.equal(ok.data.email, "laura@example.com");
  }
});

test("evaluatePasswordChecklist refleja longitud mínima y coincidencia en tiempo real", () => {
  const short = evaluatePasswordChecklist("12345", "12345");
  assert.equal(short.minLengthOk, false);
  assert.equal(short.length, 5);
  assert.equal(short.matchesConfirm, true);

  const valid = evaluatePasswordChecklist("a".repeat(PASSWORD_MIN_LENGTH), "otra");
  assert.equal(valid.minLengthOk, true);
  assert.equal(valid.matchesConfirm, false);
});

test("Invitación de grupo (/groups/join/[token]) permite registro directo sin segundo enlace", () => {
  const joinPage = fs.readFileSync(
    path.join(rootDir, "src/app/groups/join/[token]/page.tsx"),
    "utf8"
  );
  const joinClient = fs.readFileSync(
    path.join(rootDir, "src/app/groups/join/[token]/JoinGroupClient.tsx"),
    "utf8"
  );
  const authActions = fs.readFileSync(
    path.join(rootDir, "src/lib/actions/auth.ts"),
    "utf8"
  );

  assert.doesNotMatch(joinPage, /redirect\(`\/login/);
  assert.match(joinClient, /registerWithGroupInviteAction/);
  assert.match(joinClient, /PasswordRequirementsHint/);
  assert.match(authActions, /export async function registerWithGroupInviteAction/);
});

test("Enlaces de invitación (plataforma y grupo) quedan invalidados tras usarse", () => {
  const invitePage = fs.readFileSync(
    path.join(rootDir, "src/app/(auth)/invite/[token]/page.tsx"),
    "utf8"
  );
  const authActions = fs.readFileSync(
    path.join(rootDir, "src/lib/actions/auth.ts"),
    "utf8"
  );
  const groupActions = fs.readFileSync(
    path.join(rootDir, "src/lib/actions/groups.ts"),
    "utf8"
  );

  assert.match(invitePage, /invitation\.usedAt !== null/);
  assert.doesNotMatch(invitePage, /invitation\.email !== null && invitation\.usedAt !== null/);
  assert.match(authActions, /invitation\.usedAt !== null/);
  assert.match(groupActions, /invite\.maxUses !== null/);
  assert.match(groupActions, /Math\.floor\(maxUses\), 1000\) : null/);
});
