import assert from "node:assert/strict";
import test from "node:test";
import { generateQrMatrix } from "../src/lib/qr.ts";

test("QR generator: matriz cuadrada válida con patrones de búsqueda para URL de invitación", () => {
  const matrix = generateQrMatrix("https://gastromap.ejemplo.es/groups/join/12345678-abcd-ef00");
  assert.ok(matrix, "Debe devolver matriz no nula");
  const n = matrix.length;
  assert.ok(n >= 21 && (n - 17) % 4 === 0, `Tamaño QR inválido: ${n}`);
  for (const row of matrix) {
    assert.equal(row.length, n);
  }
  // Comprobar esquina superior izquierda (finder 7x7: borde exterior y centro 3x3 oscuros)
  assert.equal(matrix[0][0], true);
  assert.equal(matrix[0][6], true);
  assert.equal(matrix[6][0], true);
  assert.equal(matrix[1][1], false);
  assert.equal(matrix[3][3], true);
});
