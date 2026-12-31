type TaxatieBron = {
  onderwerp?: string;
  taxatie_resultaat?: unknown;
};

export type TaxatieFase = "nieuw" | "getaxeerd" | "klaar" | "verstuurd";

function alsObject(waarde: unknown): Record<string, unknown> {
  return waarde !== null && typeof waarde === "object" && !Array.isArray(waarde)
    ? (waarde as Record<string, unknown>)
    : {};
}

export function heeftGeldigeTaxatie(waarde: unknown): boolean {
  const resultaat = alsObject(waarde);
  const berekening = alsObject(resultaat.berekening);
  const maxInkoop = Number(berekening.max_inkoop);
  return Number.isFinite(maxInkoop) && maxInkoop > 0;
}

export function isTaxatieAanvraag(aanvraag: TaxatieBron): boolean {
  if (heeftGeldigeTaxatie(aanvraag.taxatie_resultaat)) return true;
  return /taxatieaanvraag/i.test(String(aanvraag.onderwerp ?? ""));
}

export function haalKilometerstand(...teksten: (string | null | undefined)[]): string {
  const samen = teksten.filter(Boolean).join(" ");
  const match = samen.match(/(\d[\d.\s]{2,})\s*km\b/i);
  return match ? match[1].replace(/\D/g, "") : "";
}

export function taxatieFase(aanvraag: {
  taxatie_resultaat?: unknown;
  antwoord?: string;
  antwoord_verstuurd_op?: string | null;
}): TaxatieFase {
  if (aanvraag.antwoord_verstuurd_op) return "verstuurd";
  if (String(aanvraag.antwoord ?? "").trim()) return "klaar";
  if (heeftGeldigeTaxatie(aanvraag.taxatie_resultaat)) return "getaxeerd";
  return "nieuw";
}

function veilig(tekst: string): string {
  return tekst
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function alineaHtml(bericht: string): string {
  return bericht
    .trim()
    .split(/\n\s*\n/)
    .map((alinea) => `<p style="margin:0 0 16px;line-height:1.7;color:#25324a">${veilig(alinea).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

/** Kop en voet van elke taxatiemail. Tabellen en inline stijl voor Outlook, rechte hoeken, geen logo als plaatje. */
const schil = (titel: string, voorproef: string, inhoud: string, onder: string) => `<!doctype html>
<html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"></head>
<body style="margin:0;padding:0;background:#e9ebee;font-family:Arial,Helvetica,sans-serif;color:#001337">
<div style="display:none;max-height:0;overflow:hidden">${veilig(voorproef)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e9ebee"><tr><td align="center" style="padding:24px 10px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;background:#ffffff">
<tr><td align="center" style="background:#001337;padding:26px 24px"><h1 style="margin:0;font-family:Georgia,serif;font-size:25px;color:#ffffff">JG Mobility</h1><p style="margin:7px 0 0;font-size:13px;color:#c3cbdb">${titel}</p></td></tr>
${inhoud}
<tr><td style="background:#001337;padding:20px 28px;font-size:12px;line-height:1.7;color:#c3cbdb">${onder}</td></tr>
</table></td></tr></table></body></html>`;

const vak = (html: string, stijl = "") => `<tr><td style="padding:26px 28px 0;${stijl}">${html}</td></tr>`;
const kopje = (t: string) => `<p style="margin:0 0 8px;font-size:16px;font-weight:bold;color:#001337">${t}</p>`;
const knop = (href: string, label: string, vol: boolean) =>
  `<a href="${veilig(href)}" style="display:inline-block;margin:0 8px 8px 0;padding:14px 22px;font-size:14px;font-weight:bold;text-decoration:none;border:1px solid #001337;${vol ? "background:#001337;color:#ffffff" : "background:#ffffff;color:#001337"}">${label}</a>`;
const tabel = (rijen: [string, string][]) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border-top:1px solid #dfe3e9">${rijen
    .filter(([, w]) => w)
    .map(([l, w]) => `<tr><td style="padding:10px 14px 10px 0;border-bottom:1px solid #dfe3e9;font-size:13px;color:#4d5a72;vertical-align:top;width:42%">${veilig(l)}</td><td style="padding:10px 0;border-bottom:1px solid #dfe3e9;font-size:14px;font-weight:bold;color:#001337">${veilig(w)}</td></tr>`)
    .join("")}</table>`;
/** Kentekenplaat zoals op de website. */
const plaat = (kenteken: string) =>
  kenteken ? `<span style="display:inline-block;background:#003399;color:#ffffff;font-size:11px;font-weight:bold;padding:8px 6px;vertical-align:middle">NL</span><span style="display:inline-block;background:#f7d117;color:#001337;font-size:17px;font-weight:bold;letter-spacing:1px;padding:4px 12px;vertical-align:middle">${veilig(kenteken)}</span>` : "";

const telefoonNL = (t: string) => t.replace(/\D/g, "").replace(/^00/, "").replace(/^0/, "31");
const ONS_ADRES = "JG Mobility<br>Arnhemseweg 10a, 2994 LA Barendrecht<br>+31 6 21331374, info@jgmobility.nl";

/** De mail aan de klant. Het grote bedrag komt er alleen in als het letterlijk in de tekst staat, zodat die twee nooit verschillen. */
export function bouwTaxatieMail({ naam, kenteken, voertuig, bericht, bod = 0, km = "" }: {
  naam: string; kenteken: string; voertuig: string; bericht: string; bod?: number; km?: string;
}): string {
  const bedrag = `€ ${bod.toLocaleString("nl-NL")}`;
  const toon = bod > 0 && new RegExp(`${bedrag.replace(/\./g, "\\.")}(?![\\d.]*\\d)`).test(bericht.replace(/\u00a0/g, " "));
  const app = `https://wa.me/31621331374?text=${encodeURIComponent(`Hoi Jimi, ik wil een afspraak maken over het bod op mijn ${voertuig}${kenteken ? ` (${kenteken})` : ""}.`)}`;
  return schil("Taxatie van je auto", toon ? `Ons inkoopbod is ${bedrag}` : "Je taxatie van JG Mobility", `
${toon ? `<tr><td align="center" style="padding:34px 28px 30px;border-bottom:1px solid #dfe3e9">
<p style="margin:0;font-size:15px;color:#4d5a72">Ons inkoopbod voor je ${veilig(voertuig || "auto")}</p>
<p style="margin:8px 0 18px;font-size:46px;line-height:1.1;font-weight:bold;color:#001337">${bedrag}</p>${plaat(kenteken)}${km ? `<span style="display:inline-block;padding:4px 0 4px 14px;font-size:14px;color:#4d5a72;vertical-align:middle">${veilig(km)} km</span>` : ""}</td></tr>`
    : vak(`<p style="margin:0 0 12px;font-size:20px;font-weight:bold;color:#001337">${veilig(voertuig || naam || "Je auto")}</p>${plaat(kenteken)}`)}
${vak(alineaHtml(bericht))}
${vak(`${kopje("Wat gebeurt er hierna?")}<p style="margin:0 0 18px;font-size:15px;line-height:1.7;color:#25324a">1. Je maakt een afspraak om de auto te laten zien.<br>2. Jimi bekijkt de auto en maakt het bod definitief.<br>3. Ga je akkoord, dan regelen we de papieren en betalen we direct na de overdracht.</p>${knop(app, "App Jimi", true)}${knop("https://www.jgmobility.nl/contact?soort=taxatie#afspraak", "Plan een afspraak", false)}`, "padding-bottom:28px")}`, ONS_ADRES);
}

export type MailVoorJimi = {
  naam: string; telefoon: string; email: string; kenteken: string; voertuig: string; km: number; fotos: string[]; dashboard: string;
  bod: number; maximaal: number; verkoop: number; spreiding: number; verstuurd: boolean; redenen: string[];
  gegevens: [string, string][]; kosten: { label: string; bedrag: number; reden: string }[]; samenvatting: string;
  aantal: number; vergelijkbare: { titel: string; prijs: number; km?: number; bouwjaar?: number; url: string }[];
};

/** De mail aan JG: wat is er geboden, waarom, en wat moet Jimi nog doen. */
export function bouwTaxatieMailJimi(m: MailVoorJimi): string {
  const euro = (n: number) => `€ ${Math.round(n).toLocaleString("nl-NL")}`;
  const cel = (l: string, w: string, groot = false) => `<td width="33%" style="padding:16px 10px 16px 14px;background:${groot ? "#001337" : "#e9ebee"};vertical-align:top"><p style="margin:0;font-size:12px;color:${groot ? "#c3cbdb" : "#4d5a72"}">${l}</p><p style="margin:5px 0 0;font-size:20px;font-weight:bold;color:${groot ? "#ffffff" : "#001337"}">${w}</p></td>`;
  const tel = telefoonNL(m.telefoon);
  return schil("Taxatie berekend", m.verstuurd ? `${euro(m.bod)} geboden op ${m.voertuig}` : `Wacht op jouw akkoord: ${m.voertuig}`, `
<tr><td style="padding:16px 28px;background:${m.verstuurd ? "#dcfce7" : "#fef3c7"};font-size:14px;line-height:1.6;color:#001337">${m.verstuurd
    ? `<b>Het bod is automatisch naar de klant gemaild.</b> Je hoeft niets te doen tot hij reageert.`
    : `<b>Er is nog geen bod verstuurd. Kijk er eerst zelf naar.</b><ul style="margin:8px 0 0;padding-left:18px">${m.redenen.map((r) => `<li>${veilig(r)}</li>`).join("")}</ul>`}</td></tr>
${vak(`<p style="margin:0 0 12px;font-size:22px;font-weight:bold;color:#001337">${veilig(m.voertuig)}</p>${plaat(m.kenteken)}${m.km ? `<span style="display:inline-block;padding:4px 0 4px 14px;font-size:14px;color:#4d5a72;vertical-align:middle">${m.km.toLocaleString("nl-NL")} km</span>` : ""}`)}
${m.maximaal > 0 ? vak(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${cel(m.verstuurd ? "Geboden" : "Voorstel bod", euro(m.bod), true)}${cel("Betaal maximaal", euro(m.maximaal))}${cel("Verwachte verkoop", euro(m.verkoop))}</tr></table>`) : ""}
${vak(`${kopje("Klant")}<p style="margin:0 0 14px;font-size:14px;line-height:1.7;color:#25324a">${[m.naam, m.telefoon, m.email].filter(Boolean).map(veilig).join("<br>")}</p>${tel ? knop(`tel:+${tel}`, "Bellen", true) + knop(`https://wa.me/${tel}`, "WhatsApp", false) : ""}${m.dashboard ? knop(m.dashboard, "Open dashboard", false) : ""}`)}
${m.samenvatting ? vak(`${kopje("Wat de AI zag in foto's en tekst")}<p style="margin:0;font-size:14px;line-height:1.7;color:#25324a">${veilig(m.samenvatting)}</p>`) : ""}
${vak(kopje("De auto") + tabel(m.gegevens))}
${m.kosten.length ? vak(kopje("Kosten waar we mee rekenen") + tabel(m.kosten.map((k) => [`${k.label} (${k.reden})`, euro(k.bedrag)]))) : ""}
${m.vergelijkbare.length ? vak(`${kopje(`Meest vergelijkbaar, van ${m.aantal} auto's`)}<p style="margin:0 0 8px;font-size:13px;line-height:1.6;color:#4d5a72">Vraagprijzen van anderen.${m.spreiding ? ` Ze lopen ongeveer ${euro(m.spreiding)} uiteen.` : ""}</p>${m.vergelijkbare.map((v) => `<p style="margin:0;padding:9px 0;border-top:1px solid #dfe3e9;font-size:14px;color:#25324a"><b style="color:#001337">${euro(v.prijs)}</b> &nbsp;${v.bouwjaar ?? ""}, ${(v.km ?? 0).toLocaleString("nl-NL")} km &nbsp;${/^https:\/\//.test(v.url) ? `<a href="${veilig(v.url)}" style="color:#001337">Bekijk</a>` : ""}</p>`).join("")}`) : ""}
${m.fotos.length ? vak(`${kopje(`Foto's (${m.fotos.length})`)}${m.fotos.slice(0, 6).map((u) => `<a href="${veilig(u)}"><img src="https://www.jgmobility.nl/_next/image?url=${encodeURIComponent(u)}&amp;w=384&amp;q=75" width="176" alt="Foto van de klant" style="width:31%;max-width:176px;height:auto;margin:0 1% 8px 0;border:0"></a>`).join("")}`) : ""}
<tr><td style="height:28px"></td></tr>`, "Het bod gaat uit van een auto zonder btw (marge). Het bedrag is een berekening. De bezichtiging beslist.");
}
