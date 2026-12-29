import { factuurTotaal } from "./bedrag";

/**
 * De mails die een klant van JG Mobility krijgt.
 *
 * WAAROM ÉÉN PLEK
 * Een klant krijgt per verkoop hoogstens één mail: een bedankje met de vraag om een review,
 * en naar keuze de factuur erbij. Het dashboard toont dit sjabloon ook als voorbeeld, dus
 * wat je daar ziet is wat de klant krijgt.
 *
 * WAAROM HET ER ZO UITZIET
 * Mail is geen webpagina. Outlook rendert met de opmaakmotor van Word: geen flexbox, geen
 * grid, geen achtergrondafbeeldingen, en stijlbladen worden weggegooid. Alles gaat daarom
 * via tabellen met inline stijl, met een vaste breedte van 600 pixels — de maat die elk
 * mailprogramma sinds jaar en dag aankan.
 *
 * De opmaak volgt de factuur en het consignatiecontract: navy balk bovenaan, hetzelfde
 * adresblok, dezelfde kleuren. Wat de klant per mail krijgt hoort eruit te zien als wat
 * er in de bijlage zit.
 */

const KLEUR = {
  navy: "#001337",
  tekst: "#1e293b",
  grijs: "#64748b",
  zacht: "#94a3b8",
  lijn: "#e2e8f0",
  vlak: "#f8fafc",
  groen: "#15803d",
  groenVlak: "#dcfce7",
  // Goud voor de sterren in de reviewmail — warm accent op de navy balk.
  goud: "#d4a017",
} as const;

const BEDRIJF = {
  naam: "JG Mobility",
  adres: "Arnhemseweg 10a",
  postcode: "2994 LA Barendrecht",
  email: "info@jgmobility.nl",
  telefoon: "+31 6 21331374",
  website: "www.jgmobility.nl",
  iban: "NL94 ABNA 0154171638",
  // Directe link naar de Google-reviewkaart van JG Mobility.
  review: "https://www.google.com/search?sca_esv=26379294fd94e568&sxsrf=APpeQns9A_5ibwcn_rMrQcwYr5mNuXpi2g:1789924250796&q=jg+mobility&si=APenkKm7iecQ4G6P-TsbSMFKIQtv3EFIqRAFw-i8uEbk55Z-_wVkVRa7EJ5RsmEOQhTELqEUC8F7xrRateTEaWbxW7H8xiS5LcN0vsToHupqd_2gpJOS3VQ%3D&uds=AJ5uw18gNhEE-1kkRZFnq5lN2SLilyl-KVal4Wm_rz2kEN6NHK6V8bIiiGI3ClhoFgKKIc2YKv-E7GDyw230jAsE5ozBne_6QnE-36VDOQQ_GqG9JF7itZ8&sa=X&sqi=2&ved=2ahUKEwjuwJK50_2WAxWH7QIHHSShISgQ3PALegQILxAF&biw=1536&bih=695&dpr=1.25",
} as const;

/** Centen alleen als ze er zijn: de klant maakt precies dit bedrag over. */
const euro = (n: number) => `€ ${n.toLocaleString("nl-NL", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
const veilig = (s: unknown) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Eén regel in het gegevensblok. */
function regel(label: string, waarde: string, nadruk = false): string {
  return `<tr>
    <td style="padding:7px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:${KLEUR.grijs};border-bottom:1px solid ${KLEUR.lijn}">${veilig(label)}</td>
    <td align="right" style="padding:7px 0;font-family:Arial,Helvetica,sans-serif;font-size:${nadruk ? 15 : 13}px;font-weight:${nadruk ? 700 : 600};color:${nadruk ? KLEUR.navy : KLEUR.tekst};border-bottom:1px solid ${KLEUR.lijn}">${waarde}</td>
  </tr>`;
}

function romp(opts: {
  voorvertoning: string;
  badge?: { tekst: string; kleur: string; vlak: string };
  titel: string;
  /** Extra HTML in de navy kop, tussen de bedrijfsnaam en de titelregel (bv. de sterrenrij). */
  kopExtra?: string;
  aanhef: string;
  alineas: string[];
  gegevens: string;
  blok?: string;
  afsluiting: string;
}): string {
  return `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${veilig(opts.titel)}</title>
</head>
<body style="margin:0;padding:0;background-color:#eef0f4;">
<!-- Regel die in het postvak naast het onderwerp verschijnt, maar niet in de mail zelf. -->
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${veilig(opts.voorvertoning)}</div>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#eef0f4;">
  <tr>
    <td align="center" style="padding:28px 12px;">

      <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#ffffff;border:1px solid ${KLEUR.lijn};">

        <tr>
          <td align="center" style="background-color:${KLEUR.navy};padding:32px 30px;">
            <div style="font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:bold;color:#ffffff;letter-spacing:1px;">${BEDRIJF.naam}</div>
            ${opts.kopExtra ?? ""}
            <div style="font-family:Arial,Helvetica,sans-serif;font-size:10px;letter-spacing:2.5px;text-transform:uppercase;color:rgba(255,255,255,0.55);padding-top:5px;">${veilig(opts.titel)}</div>
          </td>
        </tr>

        ${
          opts.badge
            ? `<tr><td align="center" style="background-color:${opts.badge.vlak};padding:11px 30px;">
                 <span style="font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:bold;letter-spacing:1.5px;text-transform:uppercase;color:${opts.badge.kleur};">${veilig(opts.badge.tekst)}</span>
               </td></tr>`
            : ""
        }

        <tr>
          <td style="padding:32px 34px 8px;">
            <div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;color:${KLEUR.tekst};padding-bottom:16px;">${veilig(opts.aanhef)}</div>
            ${opts.alineas
              .map(
                (a) =>
                  `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.65;color:${KLEUR.tekst};padding-bottom:14px;">${a}</div>`
              )
              .join("")}
          </td>
        </tr>

        <tr>
          <td style="padding:6px 34px 4px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${opts.gegevens}</table>
          </td>
        </tr>

        ${opts.blok ? `<tr><td style="padding:20px 34px 0;">${opts.blok}</td></tr>` : ""}

        <tr>
          <td style="padding:22px 34px 30px;">
            <div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.65;color:${KLEUR.tekst};">${opts.afsluiting}</div>
          </td>
        </tr>

        <tr>
          <td style="background-color:${KLEUR.vlak};border-top:1px solid ${KLEUR.lijn};padding:20px 34px;">
            <div style="font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:bold;color:${KLEUR.navy};padding-bottom:4px;">${BEDRIJF.naam}</div>
            <div style="font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.8;color:${KLEUR.grijs};">
              ${BEDRIJF.adres} &middot; ${BEDRIJF.postcode}<br />
              <a href="mailto:${BEDRIJF.email}" style="color:${KLEUR.grijs};text-decoration:none;">${BEDRIJF.email}</a>
              &middot; ${BEDRIJF.telefoon}<br />
              <a href="https://${BEDRIJF.website}" style="color:${KLEUR.grijs};text-decoration:none;">${BEDRIJF.website}</a>
            </div>
          </td>
        </tr>

      </table>

      <div style="font-family:Arial,Helvetica,sans-serif;font-size:10px;color:${KLEUR.zacht};padding-top:14px;">
        Deze mail is verstuurd omdat u een voertuig bij ons heeft gekocht.
      </div>

    </td>
  </tr>
</table>
</body>
</html>`;
}

/**
 * De platte-tekstversie die naast de opgemaakte mail wordt meegestuurd.
 *
 * WAAROM DIT ERTOE DOET
 * Een mail met alleen HTML en geen tekstversie is voor spamfilters een signaal op zich —
 * echte post van bedrijven stuurt allebei mee, bulkmail vaak niet. Zeker Outlook en
 * Hotmail wegen dat mee. Het kost bijna niets en het is een van de weinige knoppen die je
 * zelf in de hand hebt.
 *
 * Het is bovendien wat iemand ziet die zijn mail zonder opmaak leest, of met een
 * schermlezer.
 */
function platteTekst(regels: (string | false)[]): string {
  return regels
    // Alleen de weggevallen regels eruit, NIET de lege. Met filter(Boolean) verdwijnen de
    // lege strings mee — en dat zijn juist de witregels tussen de alinea's. De tekst wordt
    // dan één blok waar niemand doorheen komt.
    .filter((r): r is string => r !== false)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export type MailGegevens = {
  klant_naam: string;
  factuur_nr: string;
  voertuig: string;
  kenteken: string;
  totaal: number;
  vervaldatum: string;
  perBank: boolean;
  betaald: boolean;
  metFactuur: boolean;
};

export function mailGegevens(f: Record<string, unknown>, metFactuur: boolean): MailGegevens {
  const s = (veld: string) => String(f[veld] ?? "").trim();
  return {
    klant_naam: s("klant_naam"),
    factuur_nr: s("factuur_nr"),
    voertuig: [s("auto_merk"), s("auto_model"), s("auto_bouwjaar") && `(${s("auto_bouwjaar")})`].filter(Boolean).join(" "),
    kenteken: s("auto_kenteken").toUpperCase(),
    totaal: factuurTotaal(f),
    vervaldatum: s("vervaldatum"),
    perBank: (s("betaalwijze") || "bank") === "bank",
    betaald: s("status").toLowerCase() === "betaald",
    metFactuur,
  };
}

const ZACHT = `font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.65;color:${KLEUR.tekst};`;

/** De enige mail bij een verkoop. Noemt alleen "betaald" of een bijlage als dat klopt. */
export function bedankMail(g: MailGegevens): { onderwerp: string; html: string; tekst: string } {
  const voornaam = g.klant_naam.split(" ")[0];
  const aanhef = voornaam ? `Beste ${voornaam},` : "Beste klant,";
  const openFactuur = g.metFactuur && !g.betaald;
  const dank = `Hartelijk dank voor uw aankoop en het vertrouwen in ${BEDRIJF.naam}.${g.voertuig ? ` Wij wensen u veel rijplezier met uw ${g.voertuig}.` : ""}`;
  const bijlage = !g.metFactuur
    ? ""
    : g.betaald
      ? "In de bijlage vindt u de factuur, met de vermelding betaald. Bewaar hem goed voor uw eigen administratie."
      : "In de bijlage vindt u de factuur.";
  const betaal = !openFactuur
    ? []
    : g.perBank
      ? [`IBAN: ${BEDRIJF.iban}`, `Ten name van: ${BEDRIJF.naam}`, `Omschrijving: ${g.factuur_nr}`]
      : ["De betaling verloopt zoals met u afgesproken."];
  const rijen: [string, string][] = (
    [
      ["Factuurnummer", g.metFactuur ? g.factuur_nr : ""],
      ["Auto", g.voertuig],
      ["Kenteken", g.kenteken],
      ["Te voldoen voor", openFactuur ? g.vervaldatum : ""],
      [g.betaald ? "Betaald bedrag" : "Te betalen", g.metFactuur ? euro(g.totaal) : ""],
    ] as [string, string][]
  ).filter(([, waarde]) => waarde);
  const vraag = "Wilt u een review voor ons achterlaten op Google? Daarmee helpt u ons enorm, en het kost u maar een minuut.";
  const vangnet = "Bent u ergens niet tevreden over? Bel of mail ons dan eerst, dan lossen we het samen op.";
  const ster = `<span style="font-size:24px;color:${KLEUR.goud};">&#9733;</span>`;

  return {
    onderwerp: `Bedankt voor uw aankoop bij ${BEDRIJF.naam}`,
    tekst: platteTekst([
      aanhef, "", dank, "",
      !!bijlage && bijlage, "",
      ...rijen.map(([label, waarde]) => `${label}: ${waarde}`), "",
      ...betaal, "",
      vraag, BEDRIJF.review, "",
      vangnet, "",
      "Met vriendelijke groet,", "Jimi Gaillard",
      `${BEDRIJF.naam} · ${BEDRIJF.adres}, ${BEDRIJF.postcode}`,
      `${BEDRIJF.email} · ${BEDRIJF.telefoon}`,
    ]),
    html: romp({
      voorvertoning: "Bedankt voor uw vertrouwen. Wilt u ons helpen met een review?",
      badge: g.metFactuur && g.betaald ? { tekst: "Betaald", kleur: KLEUR.groen, vlak: KLEUR.groenVlak } : undefined,
      titel: "Bedankt voor uw aankoop",
      kopExtra: `<div style="padding-top:12px;padding-bottom:4px;letter-spacing:6px;">${ster.repeat(5)}</div>`,
      aanhef,
      alineas: [dank, bijlage].filter(Boolean).map(veilig),
      gegevens: rijen.map(([label, waarde]) => regel(label, veilig(waarde), label === "Te betalen" || label === "Betaald bedrag")).join(""),
      blok: `${
        betaal.length
          ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${KLEUR.vlak};border-left:3px solid ${KLEUR.navy};"><tr><td style="padding:14px 18px;${ZACHT}">${betaal.map(veilig).join("<br />")}</td></tr></table><div style="height:18px;line-height:18px;font-size:1px;">&nbsp;</div>`
          : ""
      }<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${KLEUR.vlak};border-top:3px solid ${KLEUR.goud};">
          <tr><td align="center" style="padding:22px 24px;">
            <div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;color:${KLEUR.navy};padding-bottom:8px;">Tevreden over uw aankoop?</div>
            <div style="${ZACHT}padding-bottom:16px;">${vraag}</div>
            <a href="${BEDRIJF.review}" style="display:inline-block;background-color:${KLEUR.navy};color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:bold;text-decoration:none;padding:13px 30px;border-radius:0;">&#9733; &nbsp;Schrijf een review</a>
          </td></tr>
        </table>`,
      afsluiting: `${vangnet}<br /><br />Met vriendelijke groet,<br /><strong>Jimi Gaillard</strong><br /><span style="color:${KLEUR.grijs};">${BEDRIJF.naam}</span>`,
    }),
  };
}
