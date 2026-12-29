import assert from "node:assert/strict";
import test from "node:test";

import { moetGecontroleerd, vergelijkFactuur } from "./mailscan";

test("maandabonnement met eigen nummer is een nieuwe factuur", () => {
  assert.equal(vergelijkFactuur({ factuurnummer: "F-12", datum: "2026-12-01" }, { factuurnummer: "F-11", datum: "2026-11-01" }), "ander");
});

test("zelfde nummer is dezelfde factuur, ook met andere schrijfwijze", () => {
  assert.equal(vergelijkFactuur({ factuurnummer: "f 11", datum: "2026-12-20" }, { factuurnummer: "F-11", datum: "2026-11-01" }), "zelfde");
});

test("onzeker gaat naar controle in plaats van te verdwijnen", () => {
  const bevestiging = { factuurnummer: "ORDER-9", datum: "2026-12-01" };
  assert.equal(vergelijkFactuur({ factuurnummer: "F-77", datum: "2026-12-04" }, bevestiging), "twijfel");
  assert.equal(vergelijkFactuur({ factuurnummer: "", datum: "2027-01-01" }, bevestiging), "twijfel");
  assert.equal(vergelijkFactuur({ factuurnummer: "F-77", datum: "" }, bevestiging), "twijfel");
});

test("alleen twijfelgevallen vragen aandacht", () => {
  for (const u of ["geboekt", "geen factuur", "overgeslagen door jou", "eigen verkoopfactuur van JG Mobility — geen inkoop"]) {
    assert.equal(moetGecontroleerd(u), false, u);
  }
  for (const u of ["mogelijk al geboekt: Garage € 10.00", "geen bedrag gevonden", "bijlage kon niet worden opgehaald", "dubbel in deze scan (X, € 1.00)"]) {
    assert.equal(moetGecontroleerd(u), true, u);
  }
});
