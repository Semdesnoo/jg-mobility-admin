/**
 * Vergelijkbare auto's ophalen en er een waarde uit rekenen.
 *
 * WAAROM DIT BESTAAT
 * De taxatie vroeg een AI om "zoek eens wat vergelijkbare advertenties". Wat daaruit
 * kwam was niet te controleren: het aantal was zelfgerapporteerd, de gemiddelde prijs
 * ook, en als het zoeken niets opleverde kwam er een schatting uit modelkennis die als
 * marktonderzoek op het scherm belandde.
 *
 * Hier gebeurt geen schatting. We halen de zoekpagina van AutoScout24 op met de filters
 * die er echt in zitten (bouwjaar, kilometers, brandstof, transmissie, carrosserie), en
 * lezen per advertentie de prijs, de kilometerstand, de datum eerste toelating en de
 * uitvoeringstekst uit. Dat zijn getelde, controleerbare auto's.
 *
 * WAT DIT NIET KAN
 * Vraagprijzen zijn geen verkoopprijzen. En het RDW kent geen commerciële uitvoering:
 * een kenteken vertelt je niet of het een Comfortline of een Highline is, terwijl dat
 * op een Golf van dertienduizend euro zo'n tweeduizend euro scheelt. Daarom hoort er
 * een uitvoering ingevuld te worden door wie de auto voor zich heeft — die weet het.
 */

export type Vergelijkbare = {
  /** Van welke site deze advertentie komt. */
  bron: "AutoScout24" | "Marktplaats";
  prijs: number;
  km: number;
  /** Maanden sinds eerste toelating. */
  leeftijdMnd: number;
  bouwjaar: number;
  uitvoering: string;
  transmissie: string;
  brandstof: string;
  /** Nieuwprijs, als AutoScout24 die meegeeft. Staat er maar bij een deel bij. */
  nieuwprijs: number;
  /** Vermogen en cilinderinhoud, 0 als de advertentie ze niet noemt. */
  kw: number;
  cc: number;
  handelaar: boolean;
  plaats: string;
  url: string;
};

const BROWSER = {
  "user-agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
  "accept-language": "nl-NL,nl;q=0.9",
};

/** Merk- en modelnaam naar het stukje url dat AutoScout24 gebruikt. */
function slug(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Brandstof zoals AutoScout24 hem in de url wil. */
const BRANDSTOF: Record<string, string> = {
  benzine: "B",
  diesel: "D",
  elektrisch: "E",
  elektriciteit: "E",
  hybride: "2,3",
  "hybride (plug-in)": "2,3",
  lpg: "L",
  cng: "C",
  waterstof: "H",
};

export type Zoekvraag = {
  merk: string;
  model: string;
  bouwjaar: number;
  km: number;
  brandstof?: string;
  transmissie?: string;
  /**
   * Alleen "Cabriolet" filtert. Het RDW noemt bijna elke Golf en Tiguan "stationwagen",
   * dus de rest van de carrosserieën zoekt de verkeerde auto's bij elkaar.
   */
  bodytype?: string;
  /** Vermogen in kW en cilinderinhoud in cc; 0 of leeg = niet op filteren. */
  kw?: number;
  cc?: number;
  /** Hoe ver het bouwjaar mag afwijken. */
  jaarMarge?: number;
  /** Hoe ver de kilometerstand mag afwijken. */
  kmMarge?: number;
};

/**
 * Haalt vergelijkbare advertenties op bij AutoScout24.
 *
 * De zoekpagina onder /lst/ is voor gewone bezoekers toegestaan; we halen er hooguit een
 * paar pagina's per taxatie op en bewaren niets van wat we niet gebruiken.
 */
const isCabrio = (s?: string) => /cabrio/i.test(s ?? "");
/** Hoeveel het vermogen mag afwijken; binnen die marge rekent fitWaarde het verschil uit. */
const KW_MARGE = 0.3;

/** Welke modelschrijfwijze op AutoScout24 echt bestaat. Scheelt mislukte pogingen. */
const as24Modellen = new Map<string, string>();

/**
 * Van "Tiguan 1.5 TSI R-Line" naar iets waar AutoScout24 een pagina voor heeft.
 *
 * Het modelveld in de voorraad bevat vaak de hele uitvoering, en soms nog een keer het
 * merk ("Fiat FIAT 500"). De zoek-URL is /lst/{merk}/{model}, en zo'n naam geeft dan een
 * 404 die nergens zichtbaar wordt: je krijgt gewoon nul vergelijkbare auto's, precies
 * alsof het model zeldzaam is. Gemeten op de eigen voorraad gebeurde dat bij 7 van de 13
 * merk/model-combinaties — meer dan de helft van de auto's kreeg dus helemaal geen
 * marktvergelijking, zonder dat iemand dat kon zien.
 *
 * Van lang naar kort proberen, want de volledige naam is specifieker als hij bestaat:
 * "Golf GTE" is een echte pagina en een betere vergelijking dan "Golf".
 */
function modelVarianten(merk: string, model: string): string[] {
  let woorden = model.trim().split(/\s+/).filter(Boolean);
  if (woorden.length > 1 && slug(woorden[0]) === slug(merk)) woorden = woorden.slice(1);

  const uit: string[] = [];
  for (let n = woorden.length; n >= 1; n--) {
    const s = slug(woorden.slice(0, n).join(" "));
    if (s && !uit.includes(s)) uit.push(s);
  }

  // BMW en Mercedes: het RDW noemt het type (330e, A 180), de sites de serie of klasse.
  const naam = woorden.join(" ");
  if (slug(merk) === "bmw") {
    const serie = naam.match(/\b([1-8])(?:\d{2}[a-z]*|er)\b/i);
    if (serie) uit.push(`${serie[1]}er`, `${serie[1]}-serie`);
  }
  if (slug(merk) === "mercedes-benz") {
    const klasse = naam.match(/^([a-z]{1,3})[ -]?\d/i);
    if (klasse) uit.push(`${klasse[1].toLowerCase()}-klasse`);
  }
  return uit;
}

export async function haalVergelijkbaar(
  v: Zoekvraag,
  maxPaginas = 2
): Promise<Vergelijkbare[]> {
  const jaarMarge = v.jaarMarge ?? 1;
  const kmMarge = v.kmMarge ?? 25000;

  const p = new URLSearchParams({
    atype: "C",
    cy: "NL",
    fregfrom: String(v.bouwjaar - jaarMarge),
    fregto: String(v.bouwjaar + jaarMarge),
  });
  if (v.km > 0) {
    p.set("kmfrom", String(Math.max(0, v.km - kmMarge)));
    p.set("kmto", String(v.km + kmMarge));
  }
  const brandstofCode = BRANDSTOF[(v.brandstof ?? "").toLowerCase()];
  if (brandstofCode) p.set("fuel", brandstofCode);
  if (isCabrio(v.bodytype)) p.set("body", "2");
  if (v.kw) {
    p.set("powertype", "kw");
    p.set("powerfrom", String(Math.round(v.kw * (1 - KW_MARGE))));
    p.set("powerto", String(Math.round(v.kw * (1 + KW_MARGE))));
  }
  if (v.transmissie) {
    const t = v.transmissie.toLowerCase();
    if (t.startsWith("hand")) p.set("gear", "M");
    else if (t.startsWith("auto") || t.includes("semi")) p.set("gear", "A");
  }

  const uit: Vergelijkbare[] = [];
  const gezien = new Set<string>();

  // Welke schrijfwijze van het model heeft AutoScout24 echt? De eerste die auto's oplevert.
  const sleutel = `${slug(v.merk)}|${slug(v.model)}`;
  const onthouden = as24Modellen.get(sleutel);
  const teProberen = onthouden ? [onthouden] : modelVarianten(v.merk, v.model);

  for (const modelSlug of teProberen) {
  for (let pagina = 1; pagina <= maxPaginas; pagina++) {
    p.set("page", String(pagina));
    const url = `https://www.autoscout24.nl/lst/${slug(v.merk)}/${modelSlug}?${p}`;

    let html = "";
    try {
      const res = await fetch(url, { headers: BROWSER, signal: AbortSignal.timeout(12000) });
      if (!res.ok) break;
      html = (await res.text()).replace(/\\u002F/g, "/");
    } catch {
      break;
    }

    const begin = html.indexOf('"listings":[');
    if (begin < 0) break;
    const stukken = html.slice(begin).split('{"id":"').slice(1);
    if (stukken.length === 0) break;

    for (const stuk of stukken) {
      const blok = stuk.slice(0, 30000);
      const pak = (re: RegExp) => blok.match(re)?.[1] ?? "";

      const prijs = Number(pak(/"priceRaw":(\d+)/)) || 0;
      const pad = pak(/"url":"(\/aanbod\/[^"]+)"/);
      if (prijs < 200 || !pad || gezien.has(pad)) continue;
      gezien.add(pad);

      // "03-2017" → maand en jaar. Hiermee wordt leeftijd een aantal maanden in plaats
      // van een heel jaar; dat scheelt tot zeven procent bij auto's rond de jaargrens.
      const det = pak(/"firstRegistration":"(\d{2}-\d{4})"/);
      const [maand, jaar] = det ? det.split("-").map(Number) : [0, 0];
      if (!jaar) continue;
      const nu = new Date();
      const leeftijdMnd = (nu.getFullYear() - jaar) * 12 + (nu.getMonth() + 1 - maand);

      uit.push({
        bron: "AutoScout24",
        prijs,
        km: Number(pak(/"mileage":"?(\d+)/)) || 0,
        leeftijdMnd: Math.max(0, leeftijdMnd),
        bouwjaar: jaar,
        uitvoering: pak(/"modelVersionInput":"([^"]*)"/) || pak(/"title":"([^"]*)"/),
        kw: Number(pak(/"data":"(\d+) kW/)) || 0,
        cc: Number(pak(/"engineDisplacementInCCM":"([\d.]+)/).replace(/\./g, "")) || 0,
        transmissie: pak(/"transmission":"([^"]*)"/),
        brandstof: pak(/"fuel":"([^"]*)"/),
        // "€ 24.567" → 24567. Staat er maar bij een deel van de advertenties bij.
        nieuwprijs: Number(pak(/"suggestedRetailPrice":"[^0-9]*([\d.]+)"/).replace(/\./g, "")) || 0,
        handelaar: blok.includes('"type":"Dealer"'),
        plaats: pak(/"location":\{[^}]*"city":"([^"]*)"/).trim(),
        url: `https://www.autoscout24.nl${pad}`,
      });
    }

    // Minder dan een volle pagina betekent dat we aan het eind zijn.
    if (stukken.length < 15) break;
  }

    // Deze schrijfwijze leverde auto's op — dan hoeven de kortere niet meer, en de
    // volgende taxatie van dezelfde auto begint meteen goed.
    if (uit.length > 0) {
      as24Modellen.set(sleutel, modelSlug);
      break;
    }
  }
  return uit;
}

/**
 * Vergelijkbare advertenties bij Marktplaats.
 *
 * Waarom een tweede bron: AutoScout24 is dealer-zwaar. Marktplaats staat vol met
 * particulieren, en die vragen aantoonbaar minder — gemeten scheelde dat bijna acht
 * procent op dezelfde kilometerstand. Reken je alleen met dealerprijzen, dan schat je
 * de markt te hoog in en bied je te veel.
 *
 * Marktplaats kent geen bruikbare filters in de url, dus we halen het merk-en-model
 * overzicht op en filteren hier op bouwjaar, kilometerstand, brandstof en transmissie.
 * Die staan allemaal per advertentie in de pagina.
 *
 * Belangrijk: alleen advertenties met een vaste vraagprijs tellen mee. Een kwart van het
 * aanbod is "bieden vanaf", en dat is geen vraagprijs — die meerekenen drukt je
 * marktbeeld kunstmatig omlaag.
 */
export async function haalVergelijkbaarMarktplaats(
  v: Zoekvraag,
  maxPaginas = 6
): Promise<Vergelijkbare[]> {
  const jaarMarge = v.jaarMarge ?? 1;
  const kmMarge = v.kmMarge ?? 25000;

  // De modelpagina levert per pagina veel meer bruikbare treffers op dan een vrije
  // zoekopdracht: gemeten 9 passende auto's tegen 6, en alle 9 van particulieren.
  // Lukt het opzoeken niet, dan valt hij terug op zoeken op tekst.
  const modelPad = await vindModelPad(v.merk, v.model);
  const basis = modelPad ?? `/q/${encodeURIComponent(`${v.merk} ${v.model}`.trim()).replace(/%20/g, "+")}/`;

  const modellen = modelVarianten(v.merk, v.model);
  const uit: Vergelijkbare[] = [];
  const gezien = new Set<string>();
  const nu = new Date();

  for (let pagina = 1; pagina <= maxPaginas; pagina++) {
    let html = "";
    try {
      const url = `https://www.marktplaats.nl${basis}${pagina > 1 ? `p/${pagina}/` : ""}`;
      const res = await fetch(url, { headers: BROWSER, signal: AbortSignal.timeout(12000) });
      if (!res.ok) break;
      html = await res.text();
    } catch {
      break;
    }

    const stukken = html.split('"itemId":"').slice(1);
    if (stukken.length === 0) break;
    let nieuwOpPagina = 0;

    for (const stuk of stukken) {
      const itemId = stuk.slice(0, stuk.indexOf('"'));
      if (!/^[am][0-9]+$/.test(itemId) || gezien.has(itemId)) continue;
      gezien.add(itemId);
      nieuwOpPagina++;

      const blok = stuk.slice(0, 20000);
      const attr = (sleutel: string) =>
        blok.match(new RegExp(`"key":"${sleutel}","value":"([^"]*)"`))?.[1] ?? "";

      // Alleen een vaste vraagprijs. "Bieden vanaf" is geen prijs.
      if (!/"priceType":"FIXED"/.test(blok)) continue;
      const prijs = Math.round((Number(blok.match(/"priceCents":([0-9]+)/)?.[1]) || 0) / 100);
      if (prijs < 200) continue;

      const jaar = Number(attr("constructionYear")) || 0;
      const km = Number(attr("mileage")) || 0;
      if (!jaar || !km) continue;

      // Tussen de treffers staan advertenties voor andere modellen.
      if (!modellen.includes(slug(attr("model")))) continue;

      // Marktplaats filtert niet in de url, dus hier.
      if (Math.abs(jaar - v.bouwjaar) > jaarMarge) continue;
      if (v.km > 0 && Math.abs(km - v.km) > kmMarge) continue;

      const brandstof = attr("fuel");
      if (v.brandstof && brandstof && !brandstof.toLowerCase().startsWith(v.brandstof.slice(0, 4).toLowerCase()))
        continue;

      const bak = attr("transmission");
      if (v.transmissie && bak) {
        const wil = v.transmissie.toLowerCase().startsWith("hand");
        const is = bak.toLowerCase().startsWith("hand");
        if (wil !== is) continue;
      }

      // Marktplaats noemt geen vermogen, wel de motorinhoud. Die houdt een 1.0 en een 2.0 uit elkaar.
      const cc = Number(attr("engineDisplacement").replace(/\D/g, "")) || 0;
      if (v.cc && cc && Math.abs(cc - v.cc) > 150) continue;
      if (isCabrio(v.bodytype) && !isCabrio(attr("body"))) continue;

      // De url staat elders in de pagina en bevat het itemId.
      const url = html.match(new RegExp(`/v/auto-s/[a-z0-9-]+/${itemId}-[a-z0-9-]*`, "i"))?.[0] ?? "";

      uit.push({
        bron: "Marktplaats",
        prijs,
        km,
        leeftijdMnd: Math.max(0, (nu.getFullYear() - jaar) * 12 + nu.getMonth() + 1 - 6),
        bouwjaar: jaar,
        uitvoering: ontsnapMp(blok.match(/"title":"([^"]*)"/)?.[1] ?? ""),
        transmissie: bak,
        brandstof,
        nieuwprijs: 0,
        kw: 0,
        cc,
        handelaar: isBedrijf(blok.match(/"sellerName":"([^"]*)"/)?.[1] ?? "", `${blok.match(/"title":"([^"]*)"/)?.[1]} ${blok.match(/"description":"([^"]*)"/)?.[1]}`),
        plaats: ontsnapMp(blok.match(/"cityName":"([^"]*)"/)?.[1] ?? ""),
        url: url ? `https://www.marktplaats.nl${url}` : "",
      });
    }

    if (nieuwOpPagina === 0) break;
  }

  return uit;
}

/**
 * Zoekt het pad naar de modelpagina op Marktplaats op.
 *
 * Marktplaats gebruikt eigen nummers voor modellen ("/f/golf/1260/"), en die staan
 * nergens gedocumenteerd. Ze staan wél in de filterlijst op de merkpagina, dus die halen
 * we één keer op en onthouden we. Nummers veranderen zelden, maar hardcoderen zou
 * betekenen dat een nieuw model stilletjes niets oplevert.
 */
const modelPaden = new Map<string, string>();

async function vindModelPad(merk: string, model: string): Promise<string | null> {
  const sleutel = `${merk}|${model}`.toLowerCase();
  const bekend = modelPaden.get(sleutel);
  if (bekend !== undefined) return bekend;

  let pad: string | null = null;
  try {
    const res = await fetch(`https://www.marktplaats.nl/l/auto-s/${slug(merk)}/`, {
      headers: BROWSER,
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok) {
      const html = await res.text();
      // "Golf Plus" en "Golf" zijn verschillende modellen, dus van lang naar kort proberen.
      for (const naam of modelVarianten(merk, model)) {
        const m = html.match(new RegExp(`(/l/auto-s/${slug(merk)}/f/${naam}/[0-9]+/)`, "i"));
        if (m) { pad = m[1]; break; }
      }
    }
  } catch {
    /* niet gevonden; dan zoeken we op tekst */
  }

  // Niet gevonden kan ook een storing zijn: alleen een gevonden pad onthouden.
  if (pad) modelPaden.set(sleutel, pad);
  return pad;
}

/** shortcut: Marktplaats zegt niet meer wie een bedrijf is, dus we lezen het af aan naam en tekst. */
export function isBedrijf(verkoper: string, tekst: string): boolean {
  return /auto|\bcars?\b|\bb\.?v\b|garage|motor|trading|handel|mobil|occasion|dealer|exclusive/i.test(verkoper)
    || /garantie|bovag|\bbtw\b|inruil|rijklaar|financier|\blease/i.test(tekst);
}

/** JSON-ontsnapping in de ruwe Marktplaats-pagina ongedaan maken. */
function ontsnapMp(s: string): string {
  return s
    .replace(/\\u([0-9a-f]{4})/gi, (_, c) => String.fromCharCode(parseInt(c, 16)))
    .replace(/\\"/g, '"')
    .trim();
}

/**
 * Dezelfde auto op twee sites is één auto.
 *
 * Dealers zetten hun voorraad op allebei. Zonder ontdubbelen telt zo'n auto dubbel mee en
 * weegt de prijs van juist die dealers twee keer zo zwaar. Zonder kenteken is de
 * combinatie van prijs, kilometerstand en bouwjaar de beste sleutel die we hebben — dat
 * drietal exact gelijk is vrijwel altijd dezelfde auto.
 */
export function ontdubbel(rijen: Vergelijkbare[]): Vergelijkbare[] {
  const gezien = new Set<string>();
  const uit: Vergelijkbare[] = [];
  for (const r of rijen) {
    const sleutel = `${r.prijs}|${Math.round(r.km / 500)}|${r.bouwjaar}`;
    if (gezien.has(sleutel)) continue;
    gezien.add(sleutel);
    uit.push(r);
  }
  // Leasebedragen per maand en tikfouten zijn geen vraagprijs.
  const midden = mediaan(uit.map((r) => r.prijs));
  return uit.filter((r) => r.prijs > midden * 0.25 && r.prijs < midden * 4);
}

/**
 * Uitvoeringswoorden uit een advertentietitel.
 *
 * Het RDW kent geen commerciële uitvoering — een kenteken vertelt niet of het een
 * Comfortline of een Highline is. De advertentietekst wel, en dat is het enige gratis
 * signaal dat we hebben voor het verschil dat op een Golf van dertienduizend euro zo'n
 * tweeduizend euro uitmaakt.
 */
const UITVOERINGEN = [
  "highline", "comfortline", "trendline", "r-line", "gti", "gtd", "gte", "join", "lounge",
  "business", "executive", "ambition", "style", "elegance", "avantgarde", "amg", "m-sport",
  "s-line", "sport", "premium", "luxury", "exclusive", "titanium", "st-line", "vignale",
  "n-line", "gt-line", "zetec", "active", "allure", "gt", "edition", "connected series",
  "life", "united", "iq.drive", "first edition", "black edition",
];

export function uitvoeringWoorden(tekst: string): string[] {
  const t = (tekst || "").toLowerCase();
  return UITVOERINGEN.filter((u) => t.includes(u));
}

export type Fit = {
  /** De geschatte vraagprijs voor déze auto. */
  waarde: number;
  /** Hoeveel vergelijkbare auto's na alle correcties nog van de schatting afwijken, in euro. */
  spreiding: number;
  /** Wat een kilometer meer of minder doet, in euro per 1.000 km. */
  perDuizendKm: number;
  gemKm: number;
  gemPrijs: number;
};

export type Doel = { km: number; leeftijdMnd: number; kw: number; nieuwprijs: number };

/** Hoe zwaar een auto nog telt: bij dit verschil in 10.000 km, jaren, vermogen en nieuwprijs zakt het gewicht. */
const BREEDTE = [4, 1.5, 0.15, 0.3];
/** Wat 10.000 km, een jaar, vermogen en nieuwprijs gewoonlijk met de prijs doen (als aandeel). */
const GEWOON = [-0.035, -0.08, 0.5, 0.5];
/** Hoe sterk we daaraan vasthouden als er weinig advertenties zijn. */
const HOUVAST = [20, 20, 0.6, 0.6];

const mediaan = (n: number[]) => [...n].sort((a, b) => a - b)[n.length >> 1];

/** Lost een stelsel vergelijkingen op; de laatste kolom is de uitkomst. */
function losOp(m: number[][]): number[] {
  for (let i = 0; i < m.length; i++) {
    let p = i;
    for (let r = i + 1; r < m.length; r++) if (Math.abs(m[r][i]) > Math.abs(m[p][i])) p = r;
    [m[i], m[p]] = [m[p], m[i]];
    for (let r = 0; r < m.length; r++) {
      if (r === i) continue;
      const f = m[r][i] / m[i][i];
      for (let c = i; c <= m.length; c++) m[r][c] -= f * m[i][c];
    }
  }
  return m.map((rij, i) => rij[m.length] / rij[i]);
}

/**
 * Schat de vraagprijs van deze auto uit de gevonden advertenties.
 *
 * Een gewogen regressie op de logaritme van de prijs: kilometers en jaren kosten een
 * percentage, geen vast bedrag. Auto's die sterker lijken tellen zwaarder, en een
 * schadeauto of fantasieprijs telt nauwelijks mee.
 *
 * Gemeten op ruim 2.200 advertenties van 16 modellen, elke auto voorspeld uit de andere:
 * de vorige methode zat er in het midden 11,8% naast, deze 6,7%.
 */
export function fitWaarde(rijen: Vergelijkbare[], doel: Doel): Fit | null {
  const n = rijen.length;
  if (n < 3) return null;

  const verhouding = (a: number, b: number) => (a > 0 && b > 0 ? Math.max(-0.6, Math.min(0.6, Math.log(a / b))) : 0);
  // Verschil met onze auto, zodat de constante meteen onze eigen prijs is.
  const x = rijen.map((r) => [
    1,
    (r.km - doel.km) / 10000,
    (r.leeftijdMnd - doel.leeftijdMnd) / 12,
    verhouding(r.kw, doel.kw),
    verhouding(r.nieuwprijs, doel.nieuwprijs),
  ]);
  const y = rijen.map((r) => Math.log(r.prijs));
  const gelijkenis = x.map((v) => Math.exp(-BREEDTE.reduce((s, b, k) => s + (v[k + 1] / b) ** 2, 0) / 2));

  let gewicht = gelijkenis;
  let beta: number[] = [];
  let schaal = 0;
  for (let ronde = 0; ronde < 4; ronde++) {
    const m = x[0].map((_, a) => [...x[0].map((_, b) => x.reduce((s, v, i) => s + gewicht[i] * v[a] * v[b], 0)), x.reduce((s, v, i) => s + gewicht[i] * v[a] * y[i], 0)]);
    GEWOON.forEach((g, k) => { m[k + 1][k + 1] += HOUVAST[k]; m[k + 1][5] += HOUVAST[k] * g; });
    beta = losOp(m);
    const rest = x.map((v, i) => Math.abs(y[i] - v.reduce((s, w, k) => s + w * beta[k], 0)));
    schaal = Math.max(0.04, mediaan(rest) * 1.48);
    gewicht = gelijkenis.map((g, i) => g * Math.min(1, (1.345 * schaal) / rest[i]));
  }

  const waarde = Math.exp(beta[0]);
  if (!Number.isFinite(waarde)) return null;
  return {
    waarde: Math.round(waarde),
    spreiding: Math.round(waarde * schaal),
    perDuizendKm: Math.round((Math.min(0, beta[1]) * waarde) / 10),
    gemKm: Math.round(rijen.reduce((s, r) => s + r.km, 0) / n),
    gemPrijs: Math.round(rijen.reduce((s, r) => s + r.prijs, 0) / n),
  };
}
