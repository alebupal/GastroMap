import test from "node:test";
import assert from "node:assert/strict";

const { getPostVisitReminderIds, pickPostVisitReminderPlace } = await import("../src/lib/post-visit.ts");

test("pickPostVisitReminderPlace selecciona visitados sin nota, ignora cerrados/omitidos y prioriza el reciente", () => {
  const places = [
    { id: "p-rated", name: "Con Nota", personalStatus: "visited", rating: 8, isClosed: false },
    { id: "p-closed", name: "Cerrado", personalStatus: "visited", rating: null, isClosed: true },
    { id: "p-pending", name: "Pendiente", personalStatus: "pending", rating: null, isClosed: false },
    { id: "p-v1", name: "Visitado 1", city: "Granada", personalStatus: "visited", rating: null, isClosed: false },
    { id: "p-v2", name: "Visitado 2", city: "Madrid", personalStatus: "visited", rating: 0, isClosed: false },
  ];

  const first = pickPostVisitReminderPlace(places, new Set());
  assert.equal(first?.target.id, "p-v1");
  assert.equal(first?.remainingCount, 2);

  const prioritized = pickPostVisitReminderPlace(places, new Set(), "p-v2");
  assert.equal(prioritized?.target.id, "p-v2");
  assert.equal(prioritized?.remainingCount, 2);

  const allIds = getPostVisitReminderIds(places, new Set());
  assert.deepEqual(allIds, ["p-v1", "p-v2"]);

  const afterDismiss = pickPostVisitReminderPlace(places, new Set(allIds));
  assert.equal(afterDismiss, null);
});
