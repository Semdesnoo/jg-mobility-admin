import { AUTO_ONDERGRENS, toonBedrag } from "@/lib/bedrag";

/** Zoeken, filteren en groeperen van aanvragen. Zonder scherm of database, zodat het te testen is. */

export type FilterBron = {
  naam: string; telefoon: string; email: string; onderwerp: string; interesse: string; advertentie_titel: string;
  auto_id: number | null; auto_naam: string; kenteken: string; inruil: string; bericht: string; notitie: string;
  bron: string; status: string; soort: string; aangemaakt: string; afgehandeld_op: string | null;
  gegevens: { regels: [string, string][] } | null;
};

export type Filters = { zoek: string; soort: string; kanaal: string; dagen: string };
export const GEEN_FILTERS: Filters = { zoek: "", soort: "", kanaal: "", dagen: "" };

/** Aanvragen van voor de vernieuwing hebben geen soort. Dan zegt het onderwerp genoeg. */
export function soortVan(a: { soort: string; onderwerp: string }): string {
  if (a.soort) return a.soort;
  return /taxatieaanvraag/i.test(a.onderwerp) ? "taxatie" : /inruilaanvraag/i.test(a.onderwerp) ? "inruil" : "";
}

/** "open", "archief" of een status. Een status toont alleen wat nog openstaat. */
export function inBlad(a: FilterBron, blad: string): boolean {
  if (blad === "archief") return !!a.afgehandeld_op;
  return !a.afgehandeld_op && (blad === "open" || a.status === blad);
}

// Streepjes, punten, spaties en accenten tellen niet mee: een kenteken of nummer typt iedereen anders.
const kaal = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f\s.-]/g, "");

export function voldoet(a: FilterBron, f: Filters, nu = Date.now()): boolean {
  if (f.soort && (soortVan(a) || "overig") !== f.soort) return false;
  if (f.kanaal && a.bron !== f.kanaal) return false;
  if (f.dagen && !(nu - new Date(a.aangemaakt).getTime() <= Number(f.dagen) * 86_400_000)) return false;
  const woorden = f.zoek.split(/\s+/).map(kaal).filter(Boolean);
  if (!woorden.length) return true;
  const velden = [
    a.naam, a.telefoon, a.email, a.onderwerp, a.interesse, a.advertentie_titel, a.auto_naam, a.kenteken, a.inruil, a.bericht, a.notitie,
    ...(a.gegevens?.regels ?? []).map(([, w]) => w),
  ].map((v) => kaal(v ?? ""));
  return woorden.every((w) => velden.some((v) => v.includes(w)));
}

/** Waar het over gaat: de auto van de klant, of die van ons waar hij op reageert. */
export function autoVan(a: FilterBron): string {
  const ingevuld = a.gegevens?.regels.find(([l]) => l === "Auto")?.[1];
  const inruil = a.inruil.split("·")[0].trim();
  return a.advertentie_titel || a.auto_naam || ingevuld || (/^[\d.\s]+(km)?$/i.test(inruil) ? "" : inruil) || a.interesse;
}

/** "19.900" wordt "€ 19.900"; staat er meer dan een bedrag, dan blijven het de woorden van de klant. */
export const bedragTekst = (ruw: string) => (/^[€\s\d.,-]+$/.test(ruw) ? toonBedrag(ruw, { minimaal: AUTO_ONDERGRENS }) : ruw.trim());

const middernacht = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
/** Hele kalenderdagen geleden, in de tijd van de gebruiker. */
export const dagenGeleden = (iso: string, nu = new Date()) => Math.round((middernacht(nu) - middernacht(new Date(iso))) / 86_400_000);

export function periodeVan(iso: string, nu = new Date()): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "Onbekende datum";
  const dagen = dagenGeleden(iso, nu);
  if (dagen <= 0) return "Vandaag";
  if (dagen === 1) return "Gisteren";
  if (dagen < 7) return "Afgelopen week";
  const maand = d.toLocaleDateString("nl-NL", { month: "long", ...(d.getFullYear() === nu.getFullYear() ? {} : { year: "numeric" }) });
  return maand[0].toUpperCase() + maand.slice(1);
}

/** Bij elkaar zetten zonder de volgorde te veranderen. */
export function groepeer<A>(rijen: A[], sleutel: (a: A) => string): [string, A[]][] {
  const m = new Map<string, A[]>();
  for (const a of rijen) {
    const k = sleutel(a);
    const groep = m.get(k);
    if (groep) groep.push(a);
    else m.set(k, [a]);
  }
  return [...m];
}
