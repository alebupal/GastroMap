#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const rootDir = process.cwd();
const targetDirs = [
  path.join(rootDir, "src"),
  path.join(rootDir, "android-app", "src"),
  path.join(rootDir, "landing"),
];
const targetExtensions = new Set([".ts", ".tsx", ".js", ".mjs"]);

/** Reglas estáticas alineadas con GitHub CodeQL para prevenir alertas pre-release. */
const RULES = [
  {
    id: "CWE-338 (js/insecure-randomness)",
    regex: /\bMath\.random\s*\(/,
    message: "Uso de Math.random() bloqueado.",
    hint: "Usa randomInt/randomHex de @/lib/random (crypto.getRandomValues).",
  },
  {
    id: "CWE-079 (js/xss)",
    regex: /\bdangerouslySetInnerHTML\b/,
    message: "Uso de dangerouslySetInnerHTML detectado.",
    hint: "Renderiza JSX declarativo o sanitiza explícitamente.",
  },
  {
    id: "CWE-079 (js/xss)",
    regex: /\.(?:innerHTML|outerHTML)\s*=/,
    message: "Asignación directa a innerHTML/outerHTML detectada.",
    hint: "Usa textContent o componentes React declarativos.",
  },
  {
    id: "CWE-079 (js/xss)",
    regex: /\bdocument\.write\s*\(/,
    message: "Uso de document.write() detectado.",
    hint: "Usa APIs seguras del DOM o React.",
  },
  {
    id: "CWE-094 (js/code-injection)",
    regex: /\beval\s*\(|\bnew\s+Function\s*\(/,
    message: "Ejecución dinámica de código (eval / new Function) detectada.",
    hint: "Evita evaluar cadenas dinámicamente.",
  },
  {
    id: "CWE-078 (js/command-line-injection)",
    regex:
      /from\s+["'](?:node:)?child_process["']|require\s*\(\s*["'](?:node:)?child_process["']\s*\)/,
    message: "Importación de child_process en src/ detectada.",
    hint: "No ejecutes subprocesos desde rutas o acciones de la app.",
  },
  {
    id: "CWE-089 (js/sql-injection)",
    regex: /\bsql\.raw\s*\(/,
    message: "Uso de sql.raw() detectado.",
    hint: "Usa el query builder parametrizado o template tag sql`` de Drizzle.",
  },
  {
    id: "CWE-327 (js/weak-cryptographic-algorithm)",
    regex: /createHash\s*\(\s*["'](?:md5|sha1)["']\s*\)/i,
    message: "Algoritmo hash débil (MD5/SHA-1) detectado.",
    hint: "Usa SHA-256 o superior (o Argon2 para contraseñas).",
  },
  {
    id: "CWE-295 (js/disabling-certificate-validation)",
    regex: /rejectUnauthorized\s*:\s*false|\bNODE_TLS_REJECT_UNAUTHORIZED\b/,
    message: "Desactivación de verificación TLS detectada.",
    hint: "Mantén activa la validación de certificados TLS.",
  },
  {
    id: "CWE-079 (js/unsafe-url)",
    regex: /["'`]javascript:/i,
    message: "Esquema javascript: en literal de URL detectado.",
    hint: "Valida protocolos http(s): y nunca uses javascript:.",
  },
  {
    id: "CWE-798 (js/hardcoded-credentials)",
    regex:
      /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\b(?:sk_live_|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16})\b/,
    message: "Posible secreto o clave privada embebida en el código.",
    hint: "Mueve credenciales a variables de entorno.",
  },
];

function collectSourceFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(fullPath));
    } else if (targetExtensions.has(path.extname(entry.name))) {
      results.push(fullPath);
    }
  }
  return results;
}

const files = targetDirs.flatMap((dir) => collectSourceFiles(dir)).sort();
const findings = [];

for (const filePath of files) {
  const relPath = path.relative(rootDir, filePath);
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (
      !trimmed ||
      trimmed.startsWith("//") ||
      trimmed.startsWith("/*") ||
      trimmed.startsWith("*") ||
      line.includes("// security-check-ignore:")
    ) {
      continue;
    }

    for (const rule of RULES) {
      if (rule.regex.test(line)) {
        findings.push({
          file: relPath,
          line: i + 1,
          rule: rule.id,
          message: rule.message,
          hint: rule.hint,
          snippet: trimmed,
        });
      }
    }
  }

  // Regla específica para Server Actions: impedir re-exportar helpers internos sensibles
  if (relPath.startsWith("src/lib/actions/") && lines[0]?.trim().replace(/['"]/g, "") === "use server;") {
    for (let i = 0; i < lines.length; i++) {
      const m = /^\s*export\s+async\s+function\s+(getSetting|ensureGhostUser)\b/.exec(lines[i]);
      if (m) {
        findings.push({
          file: relPath,
          line: i + 1,
          rule: "CWE-306 (missing-auth-server-action)",
          message: `Helper interno '${m[1]}' exportado en archivo "use server".`,
          hint: "Muévelo a un módulo solo-servidor sin directiva \"use server\".",
          snippet: lines[i].trim(),
        });
      }
    }
  }
}

if (findings.length > 0) {
  console.error(`\n✖ Se detectaron ${findings.length} problema(s) de seguridad estática:\n`);
  for (const item of findings) {
    console.error(`  ${item.file}:${item.line} [${item.rule}]`);
    console.error(`    ${item.message} -> ${item.hint}`);
    console.error(`    > ${item.snippet}\n`);
  }
  process.exit(1);
}

console.log(
  `✔ Seguridad estática OK (${files.length} archivos analizados en src/, android-app/src/ y landing/)`
);
