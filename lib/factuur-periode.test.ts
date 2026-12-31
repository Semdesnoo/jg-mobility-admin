import { test } from "node:test";
import assert from "node:assert/strict";
import { inKwartaalVan } from "./factuur-periode";

test("betaalde facturen blijven tot het einde van het kwartaal staan", () => {
  const oudjaar = new Date(2026, 11, 31, 23, 59);
  const nieuwjaar = new Date(2027, 0, 1, 0, 1);
  assert.ok(inKwartaalVan("2026-10-01", oudjaar) && inKwartaalVan("2026-12-31", oudjaar));
  assert.ok(!inKwartaalVan("2026-09-30", oudjaar) && !inKwartaalVan("2025-12-31", oudjaar));
  assert.ok(!inKwartaalVan("2026-12-31", nieuwjaar) && inKwartaalVan("2027-01-01", nieuwjaar));
  assert.ok(!inKwartaalVan(null, oudjaar));
});
