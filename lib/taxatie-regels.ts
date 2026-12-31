/**
 * Wanneer de taxatie-agent zelf een bod mag mailen, en welk bod.
 *
 * Gemeten op 30-12-2026 over ruim 800 advertenties van 14 modellen, elke auto voorspeld uit
 * de andere: in het midden 8% ernaast, en bij 1 op de 10 meer dan 15% te hoog. Daarom gaat
 * alleen een duidelijk geval automatisch weg. De rest staat klaar en wacht op Jimi.
 *
 * Geen servercode in dit bestand, zodat taxatie-regels.test.ts het los kan controleren.
 */
import { KOSTEN, maakBod } from "./inkoopbod";

export type Waarneming = {
  auto_op_foto: "klopt" | "andere auto" | "niet te zien";
  schade: { onderdeel: string; ernst: "licht" | "herstel" | "zwaar" }[];
  storing: boolean;
  banden_versleten: boolean;
  uitvoering: string;
  /** Alleen voor Jimi. Gaat nooit naar de klant. */
  samenvatting: string;
};

export type Rdw = {
  merk: string; model: string; bouwjaar: number; brandstof: string; vermogen: string; bodytype: string;
  catalogusprijs: number; cilinderinhoud: string; datumEersteToelating: string; apkVervaldatum: string; kleur: string;
  tellerstandoordeel: string; tenaamstellenMogelijk: boolean; geexporteerd: boolean; taxiVerleden: boolean;
};

export type Berekening = {
  max_inkoop: number; start_bod: number; verwachte_verkoop: number; spreiding?: number; winst_doel: number;
  live: boolean; markt_afgekeurd?: string; geschatte_kosten: number;
};

export type Antwoorden = { km: number; bak: "" | "Handgeschakeld" | "Automatisch"; staat: string; onderhoud: string; bijzonderheden: string };

export const euro = (n: number) => `€ ${Math.round(n).toLocaleString("nl-NL")}`;

/** Wat de klant op de website koos. De vragen staan in build.py van het ontwerp. */
export function leesAntwoorden(regels: [string, string][]): Antwoorden {
  const w = (label: string) => regels.find(([l]) => l === label)?.[1] ?? "";
  const bak = w("Versnellingsbak");
  return {
    km: Number(w("Kilometerstand").replace(/\D/g, "")) || 0,
    bak: /^hand/i.test(bak) ? "Handgeschakeld" : /^auto/i.test(bak) ? "Automatisch" : "",
    staat: w("Staat"),
    onderhoud: w("Onderhoud"),
    bijzonderheden: w("Bijzonderheden"),
  };
}

/** "12-12-2026" naar dagen vanaf nu. Null als de RDW geen datum gaf. */
export function dagenTotApk(datum: string, nu = new Date()): number | null {
  const m = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(datum);
  return m ? Math.round((Date.UTC(+m[3], +m[2] - 1, +m[1]) - Date.UTC(nu.getFullYear(), nu.getMonth(), nu.getDate())) / 864e5) : null;
}

export type Post = { label: string; bedrag: number; reden: string };

/** Dezelfde bedragen als de vinkjes in de taxatietool. */
export function kostenposten(a: Antwoorden, r: Rdw, w: Waarneming, nu = new Date()): Post[] {
  const post = (label: string, reden: string): Post => ({ label, reden, bedrag: KOSTEN.find((k) => k.label === label)!.bedrag });
  const apk = dagenTotApk(r.apkVervaldatum, nu);
  const beurt = [!/^volledig/i.test(a.onderhoud) && "onderhoud niet volledig bekend", apk !== null && apk < 60 && "APK verlopen of bijna verlopen"].filter(Boolean).join(", ");
  const herstel = w.schade.filter((s) => s.ernst === "herstel").map((s) => s.onderdeel);
  return [
    post("Poetsen", "altijd"),
    ...(beurt ? [post("Klein onderhoud", beurt)] : []),
    ...(w.banden_versleten ? [post("Banden of APK", "banden versleten")] : []),
    ...(herstel.length ? [post("Schadeherstel", herstel.join(", "))] : []),
  ];
}

/**
 * JG vraagt minder dan het landelijke dealeraanbod waar de motor mee rekent. Gemeten op 30-12-2026
 * over 12 eigen personenauto's: in het midden 0,88 keer. Zonder deze stap bied je structureel te veel.
 * shortcut: vast getal uit 12 auto's, opnieuw meten zodra er 30 verkopen met kenteken zijn.
 */
export const JG_PEIL = 0.88;

/** Rekent de uitkomst van de motor om naar wat JG zelf voor de auto zou vragen. */
export function opJgPeil<T extends Berekening>(b: T, aantal: number): T {
  const verkoop = Math.round(b.verwachte_verkoop * JG_PEIL);
  return { ...b, ...maakBod({ verkoop, kosten: b.geschatte_kosten, btwType: "marge", aantal, spreiding: b.spreiding ?? 0 }), verwachte_verkoop: verkoop };
}

/** Het openingsbod uit de taxatietool, naar beneden op 50 euro. */
export const bodVoorKlant = (b: Berekening) => Math.floor(b.start_bod / 50) * 50;

/** Redenen om Jimi eerst te laten kijken. Leeg betekent: de agent mag het bod zelf versturen. */
export function redenenVoorJimi({ a, r, w, b, aantal, email, eerderGeboden, hogereKm }: {
  a: Antwoorden; r: Rdw; w: Waarneming | null; b: Berekening; aantal: number; email: string; eerderGeboden: boolean; hogereKm: number;
}): string[] {
  const bod = bodVoorKlant(b);
  const schade = w?.schade ?? [];
  const regels: [unknown, string][] = [
    [!email, "De klant gaf geen e-mailadres. Bel of app hem met het bod."],
    [!w, "De foto's en opmerkingen konden niet worden beoordeeld."],
    [!a.bak, "De versnellingsbak is onbekend."],
    [a.km < 1000 || a.km > 350_000, "De kilometerstand is onwaarschijnlijk of erg hoog."],
    [r.bodytype === "Bestelauto", "Bij een bestelauto is niet zeker of prijzen met of zonder btw zijn."],
    [!/^logisch/i.test(r.tellerstandoordeel), `De RDW noemt de tellerstand niet logisch (${r.tellerstandoordeel || "geen oordeel"}).`],
    [hogereKm > a.km, `Bij JG is eerder een hogere stand genoteerd: ${hogereKm.toLocaleString("nl-NL")} km.`],
    [!r.tenaamstellenMogelijk || r.geexporteerd, "De auto kan volgens de RDW nu niet op naam worden gezet."],
    [r.taxiVerleden, "De auto is als taxi gebruikt."],
    [w?.auto_op_foto === "andere auto", "Op de foto's lijkt een andere auto te staan dan bij het kenteken hoort."],
    [w?.storing, "Er lijkt een technisch gebrek te zijn."],
    [schade.some((s) => s.ernst === "zwaar"), "Er is zware schade."],
    [schade.filter((s) => s.ernst === "herstel").length > 2, "Er is schade op meer dan twee plekken."],
    [/schade/i.test(a.staat) && !schade.length && !w?.storing, "De klant meldt schade of een gebrek, maar niet wat."],
    [!b.live || b.markt_afgekeurd, "De advertenties geven geen betrouwbaar beeld van de prijs."],
    [b.live && aantal < 10, `Er zijn maar ${aantal} vergelijkbare auto's gevonden.`],
    [(b.spreiding ?? 0) > b.winst_doel, `Vergelijkbare auto's lopen ${euro(b.spreiding ?? 0)} uiteen, meer dan de winst.`],
    [bod < 500, "Er blijft te weinig over voor een serieus bod."],
    [eerderGeboden, "Op dit kenteken is de afgelopen 30 dagen al een bod gedaan."],
  ];
  return regels.filter(([waar]) => waar).map(([, tekst]) => tekst);
}

/** De tekst van de mail. Vast, dus de AI kan er nooit een ander bedrag of een belofte in zetten. */
export function bodTekst({ naam, voertuig, bod, aantal, km }: { naam: string; voertuig: string; bod: number; aantal: number; km: number }): string {
  return [
    `Beste ${naam || "klant"},`,
    `Bedankt voor je aanvraag. Wij willen je ${voertuig} inkopen voor ${euro(bod)}.`,
    `Dit bedrag is automatisch berekend. We keken naar ${aantal} vergelijkbare auto's die nu te koop staan, naar de ${km.toLocaleString("nl-NL")} km op de teller en naar wat je over de staat hebt doorgegeven.`,
    "Het is een inkoopbod. Het ligt lager dan de prijzen die je online ziet, omdat wij de auto nog verkoopklaar maken en de verkoop, de btw en het risico voor onze rekening nemen.",
    "Het bod is vrijblijvend en wordt definitief zodra Jimi de auto heeft gezien. Klopt er iets niet, of staat er iets niet in je aanvraag? Antwoord dan op deze mail.",
  ].join("\n\n");
}
