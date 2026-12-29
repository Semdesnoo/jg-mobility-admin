import assert from "node:assert/strict";
import test from "node:test";

import { inkoopBij, maakBod, uitkomst } from "./inkoopbod";
import { fitWaarde, isBedrijf, ontdubbel, type Vergelijkbare } from "./taxatie-vergelijk";

test("wie het maximum betaalt houdt minstens 1500 over, wie het openingsbod betaalt minstens 2000", () => {
  for (const btwType of ["marge", "btw"] as const) for (const verkoop of [4500, 11950, 28333]) for (const kosten of [0, 750]) {
    const bod = maakBod({ verkoop, kosten, btwType, aantal: 20, spreiding: 500 });
    const over = (inkoop: number) => uitkomst(verkoop, inkoop, kosten, btwType).winst;
    assert.ok(over(bod.max_inkoop) >= 1500 && over(bod.max_inkoop) <= 1502);
    assert.ok(over(bod.start_bod) >= 2000 && over(bod.start_bod) <= 2002);
  }
});

test("een te goedkope auto krijgt geen negatief bod", () => {
  assert.equal(inkoopBij(1500, 1500, 0, "marge"), 0);
  assert.equal(maakBod({ verkoop: 1500, kosten: 0, btwType: "marge", aantal: 20, spreiding: 100 }).verkoopbaarheid, "verlies");
});

test("bij verkoop met verlies is er geen marge-btw", () => {
  assert.deepEqual(uitkomst(9000, 10000, 200, "marge"), { btw: 0, winst: -1200 });
});

const auto = (prijs: number, km: number, over: Partial<Vergelijkbare> = {}): Vergelijkbare => ({
  bron: "AutoScout24", prijs, km, leeftijdMnd: 84, bouwjaar: 2019, uitvoering: "", transmissie: "", brandstof: "",
  nieuwprijs: 0, kw: 85, cc: 1500, handelaar: true, plaats: "", url: "", ...over,
});
const doel = { km: 100_000, leeftijdMnd: 84, kw: 85, nieuwprijs: 0 };

test("minder kilometers en meer vermogen maken de auto duurder", () => {
  const markt = [60, 70, 80, 90, 100, 110, 120, 130, 140].map((k) => auto(16000 - k * 50, k * 1000));
  const basis = fitWaarde(markt, doel)!;
  assert.ok(Math.abs(basis.waarde - 11000) < 250, String(basis.waarde));
  assert.ok(fitWaarde(markt, { ...doel, km: 70_000 })!.waarde > basis.waarde);
  assert.ok(fitWaarde(markt, { ...doel, kw: 100 })!.waarde > basis.waarde);
  assert.ok(basis.perDuizendKm < 0);
});

test("een schadeauto en een fantasieprijs trekken de waarde niet scheef", () => {
  const markt = Array.from({ length: 12 }, (_, i) => auto(10000 + (i % 3) * 100, 90_000 + i * 2000));
  const schoon = fitWaarde(markt, doel)!.waarde;
  const vies = fitWaarde([...markt, auto(1500, 100_000), auto(39000, 101_000)], doel)!.waarde;
  assert.ok(Math.abs(vies - schoon) < 400, `${schoon} tegen ${vies}`);
});

test("met minder dan drie auto's komt er geen schatting", () => {
  assert.equal(fitWaarde([auto(9000, 90_000), auto(9500, 80_000)], doel), null);
});

test("een leasebedrag per maand is geen vraagprijs, en dubbel aanbod telt een keer", () => {
  const over = ontdubbel([auto(211, 20_000), auto(9500, 80_000), auto(9500, 80_000), auto(9900, 70_000), auto(10200, 60_000)]);
  assert.deepEqual(over.map((r) => r.prijs), [9500, 9900, 10200]);
  assert.deepEqual(ontdubbel([]), []);
});

test("bedrijven op Marktplaats tellen niet als particulier", () => {
  assert.ok(isBedrijf("HSV Auto's B.V.", ""));
  assert.ok(isBedrijf("Rick", "Golf 1.0 TSI met 12 maanden garantie"));
  assert.ok(!isBedrijf("Rick", "Mijn Golf, altijd dealer onderhouden"));
  assert.ok(!isBedrijf("Oscar", "Nette auto"));
});
