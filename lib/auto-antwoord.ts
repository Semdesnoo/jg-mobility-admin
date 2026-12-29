/**
 * De automatische ontvangstbevestiging: wie krijgt hem, en wat staat erin.
 *
 * De tekst is bewust vast en niet door AI geschreven. Zo kan er nooit een bedrag, bod of
 * toezegging in staan; elk bod keurt Jimi zelf goed.
 */

export const SOORTEN = ["inruil", "consignatie", "taxatie", "overig"] as const;
export type Soort = (typeof SOORTEN)[number];

/** Geeft de waarde van een mailheader, of "" als hij er niet is. */
export type Kop = (naam: string) => string;

const adresUit = (waarde: string) => (waarde.match(/<([^>]+)>/)?.[1] ?? waarde).trim().toLowerCase();

/** Nieuwsbrieven, systeemmails en onze eigen websitemeldingen: niet lezen, niet beantwoorden. */
export function isAutomatischeMail(kop: Kop): boolean {
  const adres = adresUit(kop("From"));
  const autoSubmitted = kop("Auto-Submitted").toLowerCase();
  return (
    !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(adres) ||
    adres.endsWith("@jgmobility.nl") ||
    /^(no-?reply|do-?not-?reply|geen-?antwoord|mailer-daemon|postmaster|bounces?)\b/.test(adres) ||
    (autoSubmitted !== "" && autoSubmitted !== "no") ||
    /bulk|list|junk/i.test(kop("Precedence")) ||
    !!(kop("List-Unsubscribe") || kop("List-Id") || kop("X-Autoreply") || kop("X-Auto-Response-Suppress"))
  );
}

/** Een ander antwoordadres of een vervalste afzender: wel in het dashboard, geen mail terug. */
export function isAfzenderBetrouwbaar(kop: Kop): boolean {
  const antwoordAdres = kop("Reply-To");
  return (!antwoordAdres || adresUit(antwoordAdres) === adresUit(kop("From"))) && !/dmarc=fail/i.test(kop("Authentication-Results"));
}

/** Antwoord op de bevestiging van de website: die aanvraag staat al in het dashboard. */
export const isReactieOpBevestiging = (onderwerp: string) => /\bwe hebben je .{3,60} ontvangen\b/i.test(onderwerp);

const OPENING: Record<Exclude<Soort, "overig">, string> = {
  inruil: "Bedankt voor uw bericht. Wij hebben uw inruilaanvraag goed ontvangen.",
  consignatie: "Bedankt voor uw bericht. Wij hebben uw aanvraag voor consignatie goed ontvangen.",
  taxatie: "Bedankt voor uw bericht. Wij hebben uw taxatieaanvraag goed ontvangen.",
};

export function bouwOntvangstbevestiging(a: {
  soort: Exclude<Soort, "overig">;
  naam: string;
  kenteken: string;
  km: string;
  heeftFotos: boolean;
}): string {
  // De naam komt uit een mail van buiten: alleen overnemen als het echt een naam lijkt.
  const naam = /^[\p{L}][\p{L} .'’-]{0,39}$/u.test(a.naam) ? a.naam : "";
  const mist = [!a.kenteken && "het kenteken", !a.km && "de kilometerstand", !a.heeftFotos && "enkele foto's van de auto"].filter(
    (x): x is string => !!x
  );
  const opsomming = mist.length > 1 ? `${mist.slice(0, -1).join(", ")} en ${mist.at(-1)}` : mist[0];
  return [
    naam ? `Beste ${naam},` : "Geachte heer/mevrouw,",
    OPENING[a.soort],
    "Jimi bekijkt uw aanvraag persoonlijk en neemt zo snel mogelijk contact met u op.",
    opsomming && `Kunt u op deze mail antwoorden met ${opsomming}? Dan kunnen wij uw auto beter beoordelen.`,
  ]
    .filter(Boolean)
    .join("\n\n");
}
