// Het verleden van een auto: RDW open data plus de standen die JG zelf ooit noteerde.
// beoordeel() en tijdlijn() zijn puur, zodat historie.check.ts ze kan testen.

/** `datum` is null als we de stand wel kennen, maar niet weten van wanneer. */
export type KmMeting = { km: number; datum: string | null; bron: string };

type Rij = Record<string, string | undefined>;

/** Een bron die null is, is mislukt. Dat telt nooit als schoon. */
export type Verleden = { v: Rij; keuringen: Rij[] | null; gebreken: Rij[] | null; recalls: Rij[] | null };

export type Ernst = "rood" | "geel" | "onbekend" | "ok";
export type Punt = { ernst: Ernst; titel: string; uitleg: string };
export type Moment = { datum: Date; titel: string; uitleg: string; ernst?: Ernst };

const VOLGORDE: Ernst[] = ["rood", "geel", "onbekend", "ok"];

const rdwDatum = (s?: string) => (s ? new Date(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8)) : null);
export const datumNL = (d: Date) => d.toLocaleDateString("nl-NL", { day: "numeric", month: "short", year: "numeric" });
const dagenTussen = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 864e5);
const ja = (s?: string) => (s ?? "").toLowerCase() === "ja";
const kmNL = (n: number) => `${n.toLocaleString("nl-NL")} km`;
const aantalGebreken = (g: Rij) => Number(g.aantal_gebreken_geconstateerd) || 1;

/** Ingevoerd: de eerste toelating ligt ruim voor de eerste tenaamstelling in Nederland. */
function invoerdatum(v: Rij): Date | null {
  const toelating = rdwDatum(v.datum_eerste_toelating);
  const inNederland = rdwDatum(v.datum_eerste_tenaamstelling_in_nederland);
  return toelating && inNederland && dagenTussen(toelating, inNederland) > 30 ? inNederland : null;
}

export function beoordeel({ v, keuringen, gebreken, recalls }: Verleden, eigen: KmMeting[] | null, km: number, nu = new Date()): Punt[] {
  const punten: Punt[] = [];
  const zet = (ernst: Ernst, titel: string, uitleg = "") => punten.push({ ernst, titel, uitleg });

  if (v.tellerstandoordeel === "Logisch") zet("ok", "Tellerstand logisch", `Laatste registratie in ${v.jaar_laatste_registratie_tellerstand ?? "onbekend jaar"}`);
  else if (v.tellerstandoordeel === "Onlogisch") zet("rood", "Tellerstand onlogisch", "De geregistreerde standen lopen niet op. Vraag het RDW-voertuigrapport.");
  else zet("geel", "Geen oordeel over tellerstand", "Komt voor bij import, een vervangen teller of een oude melding. Vraag het RDW-voertuigrapport.");

  if (ja(v.openstaande_terugroepactie_indicator) || recalls?.some((r) => r.code_status === "O"))
    zet("rood", "Openstaande terugroepactie", "Laat dit herstellen voor verkoop.");
  else if (!recalls) zet("onbekend", "Terugroepacties niet volledig opgehaald", "Probeer het opnieuw.");
  else zet("ok", "Geen openstaande terugroepactie", recalls.length ? `${recalls.length} eerder, herstel gemeld` : "");

  const invoer = invoerdatum(v);
  if (invoer) zet("geel", "Importauto", `In Nederland sinds ${datumNL(invoer)}. Vraag de buitenlandse historie op.`);
  else if (v.datum_eerste_toelating && v.datum_eerste_tenaamstelling_in_nederland) zet("ok", "Vanaf het begin Nederlands");

  if (v.tenaamstellen_mogelijk && !ja(v.tenaamstellen_mogelijk)) zet("rood", "Tenaamstellen kan nu niet", "Koop niet voordat dit is opgelost.");
  if (ja(v.export_indicator)) zet("rood", "Geregistreerd als geëxporteerd");
  if (ja(v.taxi_indicator)) zet("geel", "Geregistreerd als taxi", "Houd rekening met zwaar gebruik.");
  if (v.wam_verzekerd && !ja(v.wam_verzekerd)) zet("geel", "Nu niet verzekerd", "Kan geschorst zijn of bij een handelaar staan.");

  const opNaam = rdwDatum(v.datum_tenaamstelling);
  if (opNaam && dagenTussen(opNaam, nu) < 90) zet("geel", "Kort op naam", `Laatste tenaamstelling ${datumNL(opNaam)}. Vraag waarom hij weer weg gaat.`);

  const apk = rdwDatum(v.vervaldatum_apk);
  if (apk) {
    const dagen = dagenTussen(nu, apk);
    if (dagen < 0) zet("rood", "APK verlopen", `Op ${datumNL(apk)}`);
    else zet(dagen < 60 ? "geel" : "ok", `APK tot ${datumNL(apk)}`, dagen < 60 ? "Reken een keuring mee in de kosten." : "");
  }

  if (!keuringen || !gebreken) zet("onbekend", "APK-gebreken niet volledig opgehaald", "Dit betekent niet dat er geen gebreken zijn.");
  else {
    const totaal = gebreken.reduce((s, g) => s + aantalGebreken(g), 0);
    if (totaal) zet("geel", `${totaal} ${totaal === 1 ? "gebrek" : "gebreken"} bij recente keuringen`, "Zie de tijdlijn.");
    else if (keuringen.length) zet("ok", "Geen gebreken bij recente keuringen", `${keuringen.length} ${keuringen.length === 1 ? "keuring" : "keuringen"} sinds 2024`);
    const terug = gebreken.find((g) =>
      gebreken.some((h) => h.gebrek_identificatie === g.gebrek_identificatie && h.meld_datum_door_keuringsinstantie !== g.meld_datum_door_keuringsinstantie)
    );
    if (terug) zet("geel", "Gebrek kwam terug", terug.omschrijving);
  }

  const hoger = hogereStand(eigen, km);
  if (hoger) punten.push(hoger);
  return punten.sort((a, b) => VOLGORDE.indexOf(a.ernst) - VOLGORDE.indexOf(b.ernst));
}

/** Los van beoordeel(), want dit werkt ook als de RDW plat ligt. */
export function hogereStand(eigen: KmMeting[] | null, km: number): Punt | null {
  if (!eigen) return { ernst: "onbekend", titel: "Eigen historie niet opgehaald", uitleg: "Eerdere standen bij JG zijn niet vergeleken." };
  const hoger = km > 0 ? eigen.filter((m) => m.km > km).sort((a, b) => b.km - a.km)[0] : undefined;
  return hoger ? { ernst: "rood", titel: "Hogere stand bekend bij JG", uitleg: `Eerder ${kmNL(hoger.km)} (${hoger.bron}), nu ${kmNL(km)}` } : null;
}

export function tijdlijn({ v, keuringen, gebreken }: Verleden, eigen: KmMeting[] | null): Moment[] {
  const lijst: Moment[] = [];
  const zet = (datum: Date | null, titel: string, uitleg = "", ernst?: Ernst) => { if (datum) lijst.push({ datum, titel, uitleg, ernst }); };

  zet(rdwDatum(v.datum_eerste_toelating), "Eerste toelating", v.catalogusprijs ? `Nieuwprijs € ${Number(v.catalogusprijs).toLocaleString("nl-NL")}` : "");
  zet(invoerdatum(v), "Ingevoerd in Nederland", "", "geel");
  zet(rdwDatum(v.datum_tenaamstelling), "Laatste tenaamstelling", "Eerdere eigenaren staan niet in de open data");

  const dagen = new Set([...(keuringen ?? []), ...(gebreken ?? [])].map((r) => r.meld_datum_door_keuringsinstantie));
  for (const dag of dagen) {
    const opDag = gebreken?.filter((g) => g.meld_datum_door_keuringsinstantie === dag);
    const tekst = opDag?.map((g) => `${aantalGebreken(g) > 1 ? `${aantalGebreken(g)}x ` : ""}${g.omschrijving ?? `Gebrek ${g.gebrek_identificatie}`}`).join(", ");
    zet(rdwDatum(dag), "Keuring", !opDag ? "Gebreken niet opgehaald" : tekst || "Geen gebreken gemeld", !opDag ? "onbekend" : opDag.length ? "geel" : "ok");
  }

  for (const m of eigen ?? []) zet(m.datum ? new Date(m.datum) : null, `Bij JG genoteerd (${m.bron})`, kmNL(m.km));
  return lijst.sort((a, b) => b.datum.getTime() - a.datum.getTime());
}

export async function haalVerleden(kenteken: string): Promise<Verleden> {
  // De datasets vallen soms kort uit, daarom een tweede poging.
  const haal = async (set: string, vraag: Record<string, string>): Promise<Rij[] | null> => {
    for (let poging = 0; poging < 2; poging++) {
      try {
        const r = await fetch(`https://opendata.rdw.nl/resource/${set}.json?${new URLSearchParams(vraag)}`, { signal: AbortSignal.timeout(12_000) });
        if (r.ok) return await r.json();
      } catch {}
    }
    return null;
  };
  const [basis, keuringen, gebreken, recalls] = await Promise.all(
    ["m9d7-ebf2", "sgfe-77wx", "a34c-vvps", "t49b-isb7"].map((set) => haal(set, { kenteken, $limit: "1000" }))
  );
  if (!basis) throw new Error("De RDW reageert niet. Probeer het zo opnieuw.");
  if (!basis.length) throw new Error("Dit kenteken staat niet bij de RDW.");

  /** Zet de omschrijving uit een tweede dataset bij elke rij. */
  const omschrijf = async (rijen: Rij[] | null, set: string, sleutel: string, veld: string) => {
    if (!rijen?.length) return;
    const codes = [...new Set(rijen.map((r) => r[sleutel]))].map((c) => `'${String(c).replace(/'/g, "''")}'`);
    const uitleg = await haal(set, { $where: `${sleutel} in(${codes.join(",")})` });
    for (const r of rijen) r.omschrijving = uitleg?.find((u) => u[sleutel] === r[sleutel])?.[veld];
  };
  await Promise.all([
    omschrijf(gebreken, "hx2c-gt7k", "gebrek_identificatie", "gebrek_omschrijving"),
    omschrijf(recalls, "j9yg-7rg9", "referentiecode_rdw", "omschrijving_defect"),
  ]);
  return { v: basis[0], keuringen, gebreken, recalls };
}
