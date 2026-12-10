import assert from "node:assert/strict";
import test from "node:test";
import { generateQrMatrix } from "../src/lib/qr.ts";

function decodeBchRemainder(val) {
  let rem = val;
  const poly = 0x537;
  for (let i = 14; i >= 10; i--) {
    if ((rem >>> i) & 1) {
      rem ^= poly << (i - 10);
    }
  }
  return rem;
}

function readFormatCopies(matrix) {
  const n = matrix.length;
  const bit = (r, c) => (matrix[r][c] ? 1 : 0);

  // Copia 1: bit 14 -> bit 0 alrededor del finder superior izquierdo
  let copy1 = 0;
  for (let i = 0; i <= 5; i++) copy1 = (copy1 << 1) | bit(8, i);
  copy1 = (copy1 << 1) | bit(8, 7);
  copy1 = (copy1 << 1) | bit(8, 8);
  copy1 = (copy1 << 1) | bit(7, 8);
  for (let i = 0; i <= 5; i++) copy1 = (copy1 << 1) | bit(5 - i, 8);

  // Copia 2: inferior izquierda (14..8) y superior derecha (7..0)
  let copy2 = 0;
  for (let i = 0; i <= 6; i++) copy2 = (copy2 << 1) | bit(n - 1 - i, 8);
  for (let i = 0; i <= 7; i++) copy2 = (copy2 << 1) | bit(8, n - 8 + i);

  return { copy1, copy2 };
}

test("QR generator: matriz cuadrada válida con patrones de búsqueda y bits de formato ISO para URL de invitación", () => {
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
  // Módulo oscuro obligatorio (n - 8, 8)
  assert.equal(matrix[n - 8][8], true);

  // Comprobar ambas copias de format info según ISO/IEC 18004
  const { copy1, copy2 } = readFormatCopies(matrix);
  assert.equal(copy1, copy2, "Ambas copias de format info deben ser idénticas");
  const unmasked = copy1 ^ 0x5412;
  assert.equal(unmasked >>> 13, 0b01, "Debe usar nivel de corrección ECC L (01)");
  assert.equal(decodeBchRemainder(unmasked), 0, "Los bits de formato deben cumplir BCH(15,5)");
});

test("QR generator: soporta URLs largas (versión >= 7) manteniendo formato BCH válido", () => {
  const longUrl = `https://gastromap.midominio.ejemplo.com/groups/join/${"a".repeat(120)}`;
  const matrix = generateQrMatrix(longUrl);
  assert.ok(matrix, "Debe generar QR para URL larga");
  const n = matrix.length;
  const version = (n - 17) / 4;
  assert.ok(version >= 7, `Se esperaba versión >= 7, obtenida v${version}`);
  assert.equal(matrix[n - 8][8], true);
  const { copy1, copy2 } = readFormatCopies(matrix);
  assert.equal(copy1, copy2);
  const unmasked = copy1 ^ 0x5412;
  assert.equal(unmasked >>> 13, 0b01);
  assert.equal(decodeBchRemainder(unmasked), 0);
});
