// Draaien: npx tsx app/admin/dashboard/inkoop/historie.check.ts
import assert from "node:assert/strict";
import { beoordeel, hogereStand, tijdlijn, type Ernst, type KmMeting, type Verleden } from "./historie";

const nu = new Date(2026, 11, 29);
const v = {
  tellerstandoordeel: "Logisch", jaar_laatste_registratie_tellerstand: "2026", openstaande_terugroepactie_indicator: "Nee",
  datum_eerste_toelating: "20190228", datum_eerste_tenaamstelling_in_nederland: "20190228", datum_tenaamstelling: "20210122",
  vervaldatum_apk: "20270930", tenaamstellen_mogelijk: "Ja", export_indicator: "Nee", taxi_indicator: "Nee", wam_verzekerd: "Ja",
};
const bekijk = (rdw: Record<string, string> = {}, bronnen: Partial<Verleden> = {}, eigen: KmMeting[] | null = [], km = 0) =>
  beoordeel({ v: { ...v, ...rdw }, keuringen: [], gebreken: [], recalls: [], ...bronnen }, eigen, km, nu);
const heeft = (punten: ReturnType<typeof bekijk>, ernst: Ernst, titel: string) => punten.some((p) => p.ernst === ernst && p.titel.includes(titel));
const gebrek = (dag: string, aantal: string) => ({
  gebrek_identificatie: "210", aantal_gebreken_geconstateerd: aantal, meld_datum_door_keuringsinstantie: dag, omschrijving: "Bandenspanning",
});

assert(bekijk().every((p) => p.ernst === "ok"), "schone auto geeft geen alarm");
assert(heeft(bekijk({ tellerstandoordeel: "Onlogisch" }), "rood", "onlogisch"));
assert(heeft(bekijk({ tellerstandoordeel: "Geen oordeel" }), "geel", "Geen oordeel"));
assert(heeft(bekijk({}, { recalls: [{ code_status: "O" }] }), "rood", "terugroepactie"));
assert(heeft(bekijk({ datum_eerste_toelating: "20150101" }), "geel", "Import"));
assert(heeft(bekijk({ datum_tenaamstelling: "20261201" }), "geel", "Kort op naam"));
assert(heeft(bekijk({ vervaldatum_apk: "20261201" }), "rood", "APK verlopen"));

// Aantallen tellen, niet regels. Twee keer op één dag is niet "teruggekomen".
assert(heeft(bekijk({}, { gebreken: [gebrek("20250205", "4")] }), "geel", "4 gebreken"));
assert(!heeft(bekijk({}, { gebreken: [gebrek("20250205", "4")] }), "geel", "kwam terug"));
assert(heeft(bekijk({}, { gebreken: [gebrek("20250205", "1"), gebrek("20260205", "1")] }), "geel", "kwam terug"));

// Een mislukte bron is nooit schoon.
assert(heeft(bekijk({}, { gebreken: null }), "onbekend", "niet volledig"));
assert(heeft(bekijk({}, { recalls: null }), "onbekend", "Terugroepacties"));
assert(heeft(bekijk({}, {}, null), "onbekend", "Eigen historie"));
assert(tijdlijn({ v, keuringen: [{ meld_datum_door_keuringsinstantie: "20250205" }], gebreken: null, recalls: [] }, []).some((m) => m.uitleg === "Gebreken niet opgehaald"));

// Eigen standen, ook zonder datum en ook zonder RDW.
const eerder: KmMeting[] = [{ km: 90000, datum: null, bron: "voorraad" }];
assert(heeft(bekijk({}, {}, eerder, 80000), "rood", "Hogere stand"));
assert.equal(hogereStand(eerder, 95000), null);
assert.equal(hogereStand(eerder, 0), null, "nog geen stand ingevuld is geen alarm");
assert(tijdlijn({ v, keuringen: [], gebreken: [], recalls: [] }, eerder).every((m) => !isNaN(m.datum.getTime())));

console.log("historie OK");
