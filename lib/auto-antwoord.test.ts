import assert from "node:assert/strict";
import test from "node:test";

import { bouwOntvangstbevestiging, isAfzenderBetrouwbaar, isAutomatischeMail, isReactieOpBevestiging, type Kop } from "./auto-antwoord";

const kop = (h: Record<string, string>): Kop => (naam) => h[naam] ?? "";
const klant = { From: "Jan Jansen <jan@voorbeeld.nl>" };

test("een gewone klant is geen automatische mail", () => {
  assert.equal(isAutomatischeMail(kop(klant)), false);
  assert.equal(isAutomatischeMail(kop({ ...klant, "Auto-Submitted": "no" })), false);
});

test("nieuwsbrieven, systeemmails en eigen mails worden overgeslagen", () => {
  for (const h of [
    { From: "JG Mobility Website <noreply@jgmobility.nl>" },
    { From: "no-reply@portal.nl" },
    { From: "mailer-daemon@googlemail.com" },
    { From: "geen adres" },
    { ...klant, "Auto-Submitted": "auto-replied" },
    { ...klant, "List-Unsubscribe": "<https://x.nl>" },
    { ...klant, Precedence: "bulk" },
  ]) {
    assert.equal(isAutomatischeMail(kop(h)), true, JSON.stringify(h));
  }
});

test("geen antwoord bij een ander antwoordadres of een vervalste afzender", () => {
  assert.equal(isAfzenderBetrouwbaar(kop({ ...klant, "Reply-To": "JAN@voorbeeld.nl" })), true);
  assert.equal(isAfzenderBetrouwbaar(kop({ ...klant, "Reply-To": "ander@voorbeeld.nl" })), false);
  assert.equal(isAfzenderBetrouwbaar(kop({ ...klant, "Authentication-Results": "mx; dmarc=fail" })), false);
});

test("de bevestiging noemt nooit een bedrag en vraagt alleen wat ontbreekt", () => {
  for (const soort of ["inruil", "consignatie", "taxatie"] as const) {
    const leeg = bouwOntvangstbevestiging({ soort, naam: "", kenteken: "", km: "", heeftFotos: false });
    assert.doesNotMatch(leeg, /€|\d|euro/i);
    assert.match(leeg, /het kenteken, de kilometerstand en enkele foto's/);
    assert.match(leeg, /^Geachte heer\/mevrouw,/);
  }
  const vol = bouwOntvangstbevestiging({ soort: "taxatie", naam: "Zoë de Vries", kenteken: "XR851T", km: "1000", heeftFotos: true });
  assert.match(vol, /^Beste Zoë de Vries,/);
  assert.doesNotMatch(vol, /antwoorden met/);
});

test("een naam met een link of bedrag komt niet in de aanhef", () => {
  const t = bouwOntvangstbevestiging({ soort: "inruil", naam: "Klik http://x.nl € 500", kenteken: "", km: "", heeftFotos: true });
  assert.match(t, /^Geachte heer\/mevrouw,/);
});

test("een antwoord op onze websitebevestiging is geen nieuwe aanvraag", () => {
  assert.ok(isReactieOpBevestiging("Re: We hebben je taxatieaanvraag ontvangen"));
  assert.ok(isReactieOpBevestiging("Antw: We hebben je consignatie-aanvraag ontvangen"));
  assert.ok(!isReactieOpBevestiging("Taxatie van mijn Golf"));
  assert.ok(!isReactieOpBevestiging("Offerte ontvangen, wat is mijn auto waard?"));
});
