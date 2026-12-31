import assert from "node:assert/strict";
import test from "node:test";
import { bodTekst, bodVoorKlant, dagenTotApk, kostenposten, leesAntwoorden, opJgPeil, redenenVoorJimi, type Berekening, type Rdw, type Waarneming } from "./taxatie-regels";

const nu = new Date(2026, 11, 30);
const a = leesAntwoorden([["Kilometerstand", "110.000"], ["Versnellingsbak", "Automaat"], ["Staat", "Netjes"], ["Onderhoud", "Volledig met boekjes"]]);
const r: Rdw = { merk: "Volkswagen", model: "GOLF", bouwjaar: 2018, brandstof: "Benzine", vermogen: "115 pk", bodytype: "Hatchback", catalogusprijs: 27000, cilinderinhoud: "1.0",
  datumEersteToelating: "20180601", apkVervaldatum: "1-6-2027", kleur: "Grijs", tellerstandoordeel: "Logisch", tenaamstellenMogelijk: true, geexporteerd: false, taxiVerleden: false };
const w: Waarneming = { auto_op_foto: "klopt", schade: [], storing: false, banden_versleten: false, uitvoering: "", samenvatting: "" };
const b: Berekening = { max_inkoop: 9880, start_bod: 9275, verwachte_verkoop: 12000, spreiding: 1200, winst_doel: 2000, live: true, geschatte_kosten: 250 };
const goed = { a, r, w, b, aantal: 40, email: "x@y.nl", eerderGeboden: false, hogereKm: 0 };

test("een duidelijk geval mag automatisch weg", () => {
  assert.deepEqual(a, { km: 110000, bak: "Automatisch", staat: "Netjes", onderhoud: "Volledig met boekjes", bijzonderheden: "" });
  assert.deepEqual(redenenVoorJimi(goed), []);
  assert.equal(bodVoorKlant(b), 9250);
});

test("elke twijfel houdt de mail tegen", () => {
  const twijfel: Partial<typeof goed>[] = [
    { email: "" }, { w: null as unknown as Waarneming }, { a: { ...a, bak: "" } }, { a: { ...a, km: 11 } }, { a: { ...a, km: 400_000 } }, { a: { ...a, staat: "Schade of gebrek" } },
    { r: { ...r, bodytype: "Bestelauto" } }, { r: { ...r, tellerstandoordeel: "Onlogisch" } }, { r: { ...r, tellerstandoordeel: "" } }, { r: { ...r, geexporteerd: true } }, { r: { ...r, tenaamstellenMogelijk: false } }, { r: { ...r, taxiVerleden: true } },
    { w: { ...w, auto_op_foto: "andere auto" } }, { w: { ...w, storing: true } }, { w: { ...w, schade: [{ onderdeel: "chassis", ernst: "zwaar" }] } },
    { w: { ...w, schade: ["deur", "bumper", "scherm"].map((onderdeel) => ({ onderdeel, ernst: "herstel" as const })) } },
    { b: { ...b, live: false } }, { b: { ...b, markt_afgekeurd: "x" } }, { b: { ...b, spreiding: 2001 } }, { b: { ...b, start_bod: 499 } }, { aantal: 9 }, { eerderGeboden: true }, { hogereKm: 110_001 },
  ];
  for (const t of twijfel) assert.equal(redenenVoorJimi({ ...goed, ...t }).length, 1, JSON.stringify(t));
});

test("het bod gaat uit van JG's eigen prijsniveau", () => {
  const jg = opJgPeil({ ...b, verwachte_verkoop: 10000, geschatte_kosten: 250 }, 40);
  assert.equal(jg.verwachte_verkoop, 8800);
  assert.equal(jg.start_bod, Math.floor(8800 - 1.21 * 2250));
  assert.ok(jg.max_inkoop > jg.start_bod);
});

test("kosten volgen de staat van de auto", () => {
  const som = (...x: Parameters<typeof kostenposten>) => kostenposten(...x).reduce((s, k) => s + k.bedrag, 0);
  assert.equal(som(a, r, w, nu), 250);
  assert.equal(som({ ...a, onderhoud: "Weet ik niet" }, { ...r, apkVervaldatum: "12-12-2026" }, w, nu), 750); // samen een beurt, niet twee
  assert.equal(som(a, r, { ...w, banden_versleten: true, schade: [{ onderdeel: "bumper", ernst: "herstel" }, { onderdeel: "krasje", ernst: "licht" }] }, nu), 2750);
  assert.equal(dagenTotApk("12-12-2026", nu), -18);
  assert.equal(dagenTotApk("", nu), null);
});

test("de klant ziet het inkoopbod en nooit onze verkoopprijs", () => {
  const t = bodTekst({ naam: "Jan", voertuig: "Volkswagen Golf", bod: 9250, aantal: 40, km: 110000 });
  assert.match(t, /€ 9\.250/);
  assert.doesNotMatch(t, /12\.000|9\.880|garantie|[\u2013\u2014]/i);
});
