#!/usr/bin/env node
/**
 * Script CLI de recuperación de contraseña de Superadmin para GastroMap.
 * Pensado para ejecutarse tanto en local como dentro del contenedor Docker:
 *   docker compose exec app node scripts/reset-admin-password.mjs --password "NuevaClaveSegura"
 */
import crypto from "node:crypto";
import readline from "node:readline";
import argon2 from "argon2";
import postgres from "postgres";

const DEFAULT_DB_URL =
  "postgres://gastromap:gastromap_secret_change_me@localhost:5432/gastromap";

function printHelp() {
  console.log(`
GastroMap — Resetear contraseña de Superadmin

Uso:
  node scripts/reset-admin-password.mjs [opciones]
  npm run admin:reset-password -- [opciones]

Opciones:
  -u, --user <usuario|email>   Usuario o email de la cuenta admin a restablecer
  -p, --password <clave>       Nueva contraseña (mínimo 4 caracteres; recomendado >= 8)
  -g, --generate               Genera automáticamente una contraseña segura aleatoria
  -l, --list                   Lista las cuentas Superadmin registradas
      --any-role               Permite restablecer la cuenta indicada aunque no tenga rol admin
      --unlock-demo            Elimina el bloqueo por PIN de la demo auto-reiniciable en BD
  -h, --help                   Muestra esta ayuda

Variables de entorno:
  DATABASE_URL                 URL de conexión PostgreSQL (por defecto local/Docker)
  RESET_ADMIN_PASSWORD         Contraseña alternativa si no se pasa --password

Ejemplos en Docker:
  docker compose exec app node scripts/reset-admin-password.mjs --list
  docker compose exec app node scripts/reset-admin-password.mjs --password "MiNuevaClave2026!"
  docker compose exec app node scripts/reset-admin-password.mjs --user admin --generate
`);
}

function parseArgs(argv) {
  const opts = {
    user: null,
    password: null,
    generate: false,
    list: false,
    anyRole: false,
    unlockDemo: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      opts.help = true;
    } else if (arg === "-l" || arg === "--list") {
      opts.list = true;
    } else if (arg === "--unlock-demo") {
      opts.unlockDemo = true;
    } else if (arg === "-g" || arg === "--generate") {
      opts.generate = true;
    } else if (arg === "--any-role") {
      opts.anyRole = true;
    } else if (arg === "-u" || arg === "--user") {
      opts.user = argv[i + 1] ?? null;
      i += 1;
    } else if (arg.startsWith("--user=")) {
      opts.user = arg.slice("--user=".length);
    } else if (arg === "-p" || arg === "--password") {
      opts.password = argv[i + 1] ?? null;
      i += 1;
    } else if (arg.startsWith("--password=")) {
      opts.password = arg.slice("--password=".length);
    } else {
      throw new Error(`Opción desconocida: ${arg}. Usa --help para ver las opciones.`);
    }
  }

  return opts;
}

function generateSecurePassword(length = 18) {
  const alphabet =
    "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*-_";
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += alphabet[crypto.randomInt(0, alphabet.length)];
  }
  return out;
}

async function promptHidden(question) {
  if (!process.stdin.isTTY) {
    throw new Error(
      "No hay terminal interactiva disponible. Pasa --password <clave>, --generate o RESET_ADMIN_PASSWORD."
    );
  }

  return new Promise((resolve, reject) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true,
    });

    const originalWrite = rl._writeToOutput;
    rl._writeToOutput = function writeMasked(str) {
      if (str.startsWith(question)) {
        originalWrite.call(rl, question);
      } else if (str.includes("\n") || str.includes("\r")) {
        originalWrite.call(rl, "\n");
      } else {
        originalWrite.call(rl, "*");
      }
    };

    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });

    rl.on("SIGINT", () => {
      rl.close();
      reject(new Error("Operación cancelada por el usuario."));
    });
  });
}

async function resolveTargetUser(sql, { user, anyRole }) {
  if (user) {
    const needle = user.trim().toLowerCase();
    const rows = await sql`
      SELECT id, username, email, name, role, status
      FROM users
      WHERE LOWER(COALESCE(username, '')) = ${needle}
         OR LOWER(email) = ${needle}
      LIMIT 1
    `;
    if (rows.length === 0) {
      throw new Error(`No se encontró ningún usuario con identificador "${user}".`);
    }
    const target = rows[0];
    if (target.role !== "admin" && !anyRole) {
      throw new Error(
        `El usuario "${target.username || target.email}" tiene rol "${target.role}" (no es superadmin). Usa --any-role si deseas cambiar su clave igualmente.`
      );
    }
    return target;
  }

  const admins = await sql`
    SELECT id, username, email, name, role, status
    FROM users
    WHERE role = 'admin'
    ORDER BY created_at ASC
  `;

  if (admins.length === 0) {
    throw new Error("No existe ninguna cuenta con rol admin en la base de datos.");
  }

  if (admins.length > 1) {
    const summary = admins
      .map((a) => `  - ${a.username || "(sin usuario)"} <${a.email}> [${a.status}]`)
      .join("\n");
    throw new Error(
      `Se encontraron ${admins.length} cuentas admin. Indica cuál quieres restablecer con --user <usuario|email>:\n${summary}`
    );
  }

  return admins[0];
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }

  const dbUrl = process.env.DATABASE_URL || DEFAULT_DB_URL;
  const sql = postgres(dbUrl, {
    max: 1,
    idle_timeout: 5,
    connect_timeout: 10,
  });

  try {
    if (opts.unlockDemo) {
      await sql`
        DELETE FROM app_settings
        WHERE key = 'demo_auto_reset_lock_hash'
      `;
      console.log(
        "🔓 Bloqueo por PIN de demo auto-reiniciable eliminado (app_settings). Si usas DEMO_AUTO_RESET_LOCKED=true en .env, retíralo también del entorno."
      );
      if (!opts.password && !opts.generate && !opts.user && !opts.list) {
        return;
      }
    }

    if (opts.list) {
      const admins = await sql`
        SELECT id, username, email, name, status, created_at
        FROM users
        WHERE role = 'admin'
        ORDER BY created_at ASC
      `;
      if (admins.length === 0) {
        console.log("No hay cuentas Superadmin en la base de datos.");
        return;
      }
      console.log(`Cuentas Superadmin (${admins.length}):`);
      for (const admin of admins) {
        console.log(
          `- usuario: ${admin.username || "(sin usuario)"} | email: ${admin.email} | nombre: ${admin.name} | estado: ${admin.status}`
        );
      }
      return;
    }

    const target = await resolveTargetUser(sql, opts);

    let newPassword = opts.password || process.env.RESET_ADMIN_PASSWORD || null;
    let wasGenerated = false;

    if (!newPassword && opts.generate) {
      newPassword = generateSecurePassword(18);
      wasGenerated = true;
    }

    if (!newPassword) {
      const first = await promptHidden(
        `Nueva contraseña para ${target.username || target.email}: `
      );
      const confirm = await promptHidden("Confirmar contraseña: ");
      if (first !== confirm) {
        throw new Error("Las contraseñas no coinciden.");
      }
      newPassword = first;
    }

    if (!newPassword || newPassword.length < 4) {
      throw new Error("La contraseña debe tener al menos 4 caracteres.");
    }

    if (newPassword.length < 8) {
      console.warn(
        "⚠️ Aviso: la contraseña tiene menos de 8 caracteres; se recomienda cambiarla tras iniciar sesión."
      );
    }

    const passwordHash = await argon2.hash(newPassword, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });

    await sql.begin(async (tx) => {
      await tx`
        UPDATE users
        SET password_hash = ${passwordHash},
            status = 'active',
            updated_at = NOW()
        WHERE id = ${target.id}
      `;
      await tx`
        DELETE FROM sessions
        WHERE user_id = ${target.id}
      `;
    });

    console.log(
      `✅ Contraseña actualizada para ${target.username || target.email} (${target.email}).`
    );
    console.log("🔒 Cuenta reactivada y sesiones anteriores invalidadas.");
    if (wasGenerated) {
      const fs = await import("node:fs");
      const os = await import("node:os");
      const path = await import("node:path");
      const outPath = path.join(os.tmpdir(), `gastromap-admin-reset-${Date.now()}.txt`);
      fs.writeFileSync(outPath, `${newPassword}\n`, { encoding: "utf8", mode: 0o600 });
      console.log(`🔑 Contraseña temporal guardada en archivo seguro (0600): ${outPath}`);
      console.log("   Léela y elimina ese archivo inmediatamente tras iniciar sesión.");
    }
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((err) => {
  console.error(`❌ Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
