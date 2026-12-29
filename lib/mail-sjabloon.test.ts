import assert from "node:assert/strict";
import test from "node:test";

import { bedankMail, mailGegevens } from "./mail-sjabloon";

const factuur = {
  klant_naam: "Jan Jansen", factuur_nr: "JGM-2026-007", auto_merk: "Fiat", auto_model: "500", auto_bouwjaar: "2018",
  auto_kenteken: "xr851t", verkoopprijs: 12000, regels: '[{"omschrijving":"Pakket","prijs":"249.50"}]',
  vervaldatum: "10-1-2027", betaalwijze: "bank", status: "verzonden",
};
const mail = (over: object, metFactuur: boolean) => bedankMail(mailGegevens({ ...factuur, ...over }, metFactuur));

test("elke variant bedankt en vraagt om een review", () => {
  for (const status of ["concept", "verzonden", "betaald"]) for (const met of [true, false]) {
    const m = mail({ status }, met);
    for (const inhoud of [m.html, m.tekst]) {
      assert.match(inhoud, /Hartelijk dank/);
      assert.match(inhoud, /review voor ons achterlaten/);
      assert.match(inhoud, /google\.com/);
    }
  }
});

test("zonder factuur staat er niets over bijlage, bedrag of betalen in", () => {
  const { html, tekst } = mail({}, false);
  for (const inhoud of [html, tekst]) assert.doesNotMatch(inhoud, /bijlage|12\.249|IBAN|JGM-2026-007/);
});

test("een open factuur vraagt om het exacte bedrag, een betaalde nooit", () => {
  const open = mail({}, true).tekst;
  assert.match(open, /Te betalen: € 12\.249,50/);
  assert.match(open, /IBAN/);
  const betaald = mail({ status: "betaald" }, true).tekst;
  assert.match(betaald, /Betaald bedrag/);
  assert.doesNotMatch(betaald, /IBAN|Te betalen|Te voldoen/);
});

test("tekst van de klant wordt geen HTML", () => {
  assert.doesNotMatch(mail({ klant_naam: "<script>x", auto_merk: "<img>" }, true).html, /<script>|<img>/);
});
