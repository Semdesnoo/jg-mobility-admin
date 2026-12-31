import { test } from "node:test";
import assert from "node:assert/strict";
import { GEEN_FILTERS, autoVan, bedragTekst, groepeer, inBlad, periodeVan, voldoet, type FilterBron } from "./aanvragen-filter";

const leeg: FilterBron = {
  naam: "", telefoon: "", email: "", onderwerp: "", interesse: "", advertentie_titel: "", auto_id: null, auto_naam: "", kenteken: "", inruil: "",
  bericht: "", notitie: "", bron: "website", status: "nieuw", soort: "taxatie", aangemaakt: "2026-12-31T13:13:00Z", afgehandeld_op: null, gegevens: null,
};
const nu = new Date("2026-12-31T15:00:00Z");
const zoek = (a: Partial<FilterBron>, zoekterm: string) => voldoet({ ...leeg, ...a }, { ...GEEN_FILTERS, zoek: zoekterm }, nu.getTime());

test("zoeken let niet op streepjes, accenten, hoofdletters of volgorde", () => {
  assert.ok(zoek({ kenteken: "HL-574-V" }, "hl574v"));
  assert.ok(zoek({ kenteken: "HL574V" }, "HL-574-V"));
  assert.ok(zoek({ naam: "Véronique Kimber", inruil: "Mercedes A 180" }, "mercedes veronique"));
  assert.ok(zoek({ telefoon: "06-21331374" }, "0621331374"));
  assert.ok(zoek({ gegevens: { regels: [["Onderhoud", "Volledig met boekjes"]] } }, "boekjes"));
  assert.ok(!zoek({ naam: "Rob" }, "rob golf"));
});

test("elke aanvraag staat in open of archief, ook met een onbekende status", () => {
  for (const status of ["nieuw", "deal", "iets ouds"]) {
    assert.ok(inBlad({ ...leeg, status }, "open"));
    const weg = { ...leeg, status, afgehandeld_op: "2026-12-30T10:00:00Z" };
    assert.ok(inBlad(weg, "archief") && !inBlad(weg, "open") && !inBlad(weg, status));
  }
});

test("filters op soort, kanaal en periode", () => {
  const f = (extra: object, a: Partial<FilterBron> = {}) => voldoet({ ...leeg, ...a }, { ...GEEN_FILTERS, ...extra }, nu.getTime());
  assert.ok(f({ soort: "taxatie" }) && !f({ soort: "inruil" }));
  assert.ok(f({ soort: "overig" }, { soort: "" }));
  assert.ok(f({ soort: "taxatie" }, { soort: "", onderwerp: "Taxatieaanvraag Golf" }));
  assert.ok(!f({ kanaal: "mail" }));
  assert.ok(f({ dagen: "7" }) && !f({ dagen: "7" }, { aangemaakt: "2026-11-22T10:00:00Z" }));
});

test("auto en bedrag blijven leesbaar", () => {
  assert.equal(autoVan({ ...leeg, inruil: "Audi Q3 uit 2017 · 120.000 km" }), "Audi Q3 uit 2017");
  assert.equal(autoVan({ ...leeg, inruil: "170.000 km" }), "");
  assert.equal(bedragTekst("19.900"), "€ 19.900");
  assert.equal(bedragTekst("18.000 of 19.500 in consignatie"), "18.000 of 19.500 in consignatie");
  assert.equal(bedragTekst("17.5"), "17.5");
});

test("groepen per periode, in de volgorde van de lijst", () => {
  const dagen = ["2026-12-31T10:00:00Z", "2026-12-30T10:00:00Z", "2026-12-27T10:00:00Z", "2026-12-12T10:00:00Z", "2026-11-22T10:00:00Z", "2025-11-22T10:00:00Z", "stuk"];
  assert.deepEqual(groepeer(dagen, (d) => periodeVan(d, nu)).map(([k]) => k), ["Vandaag", "Gisteren", "Afgelopen week", "December", "November", "November 2025", "Onbekende datum"]);
});
