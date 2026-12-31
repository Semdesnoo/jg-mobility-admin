import sql from "./db";
import { moetGecontroleerd } from "./mailscan";

/** Een factuur die JG Mobility moet betalen (crediteur). */
export type InkoopFactuur = {
  id: string;
  leverancier: string;
  factuurnummer: string;
  datum: string;
  vervaldatum: string;
  /** Totaalbedrag inclusief BTW. */
  bedrag_incl: number;
  /** BTW-bedrag; bij margeregeling of een particuliere inkoop is dit 0. */
  btw_bedrag: number;
  btw_tarief: number;
  omschrijving: string;
  categorie: string;
  status: "open" | "betaald";
  betaald_op: string | null;
  /** Waar de bedragen vandaan komen: handmatig of door AI uitgelezen. */
  bron: "handmatig" | "ai" | "email";
  gmail_message_id: string | null;
  gmail_afzender: string;
  aangemaakt: string;
};

export const CATEGORIEEN = [
  "Auto-inkoop",
  "Onderhoud & reparatie",
  "Poets & detailing",
  "Transport",
  "Advertentie & marketing",
  "Kantoor & software",
  "Overig",
] as const;

async function init() {
  await sql`
    CREATE TABLE IF NOT EXISTS inkoop_facturen (
      id TEXT PRIMARY KEY,
      leverancier TEXT NOT NULL DEFAULT '',
      factuurnummer TEXT NOT NULL DEFAULT '',
      datum TEXT NOT NULL DEFAULT '',
      vervaldatum TEXT NOT NULL DEFAULT '',
      bedrag_incl NUMERIC NOT NULL DEFAULT 0,
      btw_bedrag NUMERIC NOT NULL DEFAULT 0,
      btw_tarief NUMERIC NOT NULL DEFAULT 21,
      omschrijving TEXT NOT NULL DEFAULT '',
      categorie TEXT NOT NULL DEFAULT 'Overig',
      status TEXT NOT NULL DEFAULT 'open',
      betaald_op TEXT,
      bron TEXT NOT NULL DEFAULT 'handmatig',
      aangemaakt TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  // Herkomst uit de mailbox. De unieke index is de duplicaatbescherming: een
  // tweede scan over dezelfde mail voegt niets toe.
  await sql`ALTER TABLE inkoop_facturen ADD COLUMN IF NOT EXISTS gmail_message_id TEXT`;
  await sql`ALTER TABLE inkoop_facturen ADD COLUMN IF NOT EXISTS gmail_afzender TEXT DEFAULT ''`;
  // Wanneer je op "betaald" klikte — met tijd, niet alleen de datum. `betaald_op`
  // is een dagdatum en dat is te grof: markeer je er drie op één dag af, dan is de
  // volgorde willekeurig en springt de factuur die je net aantikte niet naar boven.
  await sql`ALTER TABLE inkoop_facturen ADD COLUMN IF NOT EXISTS betaald_gemarkeerd_op TIMESTAMPTZ`;
  // Eén mail kan meerdere facturen bevatten, dus nummer en bedrag horen bij de sleutel.
  await sql`
    CREATE UNIQUE INDEX IF NOT EXISTS inkoop_facturen_gmail_factuur_uniek
    ON inkoop_facturen (gmail_message_id, factuurnummer, bedrag_incl) WHERE gmail_message_id IS NOT NULL
  `;
  await sql`DROP INDEX IF EXISTS inkoop_facturen_gmail_uniek`;
  // Register van álle al door de scan bekeken mails — niet alleen de geboekte.
  // Zonder dit zou een mail die "geen factuur" bleek bij elke volgende scan
  // opnieuw door de AI gaan (herhaalde kosten) en zou een doorlopende scan nooit
  // klaar zijn. Uitslag bewaart waaróm, zodat het terug te zien is.
  await sql`
    CREATE TABLE IF NOT EXISTS gescande_emails (
      gmail_message_id TEXT PRIMARY KEY,
      uitslag TEXT NOT NULL DEFAULT '',
      onderwerp TEXT DEFAULT '',
      gescand_op TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`ALTER TABLE gescande_emails ADD COLUMN IF NOT EXISTS afzender TEXT DEFAULT ''`;
  await sql`ALTER TABLE gescande_emails ADD COLUMN IF NOT EXISTS ontvangen_op TIMESTAMPTZ`;
  // Uitgelezen maar niet geboekte facturen, zodat "Toch factuur" al ingevuld opent.
  await sql`ALTER TABLE gescande_emails ADD COLUMN IF NOT EXISTS voorstel JSONB NOT NULL DEFAULT '[]'`;
}

/**
 * Alle Gmail-id's die de scan niet opnieuw hoeft te bekijken: de geboekte
 * facturen én elke eerder bekeken mail (ook de afgewezen). De unie zorgt dat een
 * doorlopende scan echt convergeert en dat niets twee keer tokens kost.
 */
export async function bestaandeGmailIds(): Promise<Set<string>> {
  await init();
  const geboekt = await sql`SELECT gmail_message_id FROM inkoop_facturen WHERE gmail_message_id IS NOT NULL`;
  const bekeken = await sql`SELECT gmail_message_id FROM gescande_emails`;
  const set = new Set<string>();
  for (const r of geboekt) set.add(r.gmail_message_id as string);
  for (const r of bekeken) set.add(r.gmail_message_id as string);
  return set;
}

/** Onthoudt dat een mail is bekeken, met de reden. Idempotent: een tweede keer
 *  markeren overschrijft de uitslag; onderwerp en afzender blijven staan. */
export async function markeerGescand(
  gmailMessageId: string,
  uitslag: string,
  mail: { onderwerp?: string; afzender?: string; ontvangenOp?: string | null; voorstel?: Partial<InkoopFactuur>[] } = {}
): Promise<void> {
  await init();
  const voorstel = JSON.stringify(mail.voorstel ?? []);
  await sql`
    INSERT INTO gescande_emails (gmail_message_id, uitslag, onderwerp, afzender, ontvangen_op, voorstel)
    VALUES (${gmailMessageId}, ${uitslag}, ${mail.onderwerp ?? ""}, ${mail.afzender ?? ""}, ${mail.ontvangenOp ?? null}::timestamptz, ${voorstel}::jsonb)
    ON CONFLICT (gmail_message_id) DO UPDATE SET uitslag = ${uitslag}, voorstel = ${voorstel}::jsonb, gescand_op = NOW()
  `;
}

export type GescandeMail = {
  id: string;
  onderwerp: string;
  afzender: string;
  datum: string;
  uitslag: string;
  controleren: boolean;
  /** Hoeveel facturen uit deze mail nu in de lijst staan, en hoeveel daarvan open. */
  facturen: number;
  open: number;
  voorstel: Partial<InkoopFactuur>[];
};

export async function getGescandeMails(): Promise<GescandeMail[]> {
  await init();
  const rows = await sql`
    SELECT g.gmail_message_id, g.onderwerp, g.uitslag, g.voorstel,
           COALESCE(NULLIF(g.afzender, ''), MAX(f.gmail_afzender), '') AS afzender,
           COALESCE(g.ontvangen_op, g.gescand_op) AS datum,
           COUNT(f.id)::int AS facturen,
           (COUNT(f.id) FILTER (WHERE f.status = 'open'))::int AS open
    FROM gescande_emails g
    LEFT JOIN inkoop_facturen f ON f.gmail_message_id = g.gmail_message_id
    GROUP BY g.gmail_message_id
    ORDER BY datum DESC
    LIMIT 500
  `;
  return rows.map((r) => ({
    id: r.gmail_message_id as string,
    onderwerp: (r.onderwerp as string) ?? "",
    afzender: r.afzender as string,
    datum: new Date(r.datum as string).toISOString(),
    uitslag: r.uitslag as string,
    controleren: moetGecontroleerd(r.uitslag as string),
    facturen: r.facturen as number,
    open: r.open as number,
    voorstel: (r.voorstel as Partial<InkoopFactuur>[]) ?? [],
  }));
}

/** Na "Toch factuur": dit voorstel is afgehandeld. Resteert er nog een uit dezelfde
 *  mail, dan blijft de mail bij de controles staan. */
export async function rondVoorstelAf(gmailMessageId: string, bedrag: number): Promise<void> {
  await init();
  const [mail] = await sql`SELECT voorstel, uitslag FROM gescande_emails WHERE gmail_message_id = ${gmailMessageId}`;
  if (!mail) return;
  const rest = [...((mail.voorstel as Partial<InkoopFactuur>[]) ?? [])];
  const i = rest.findIndex((v) => v.bedrag_incl === bedrag);
  rest.splice(i < 0 ? 0 : i, 1);
  await markeerGescand(gmailMessageId, rest.length ? (mail.uitslag as string) : "geboekt", { voorstel: rest });
}

/**
 * Leverancier tot een vergelijkbare kern terugbrengen: kleine letters, zonder
 * rechtsvorm, leestekens of dubbele spaties. Zo herkent "Vissinga Automotive
 * B.V." zich in "vissinga automotive" en "RDW" in "Rijksdienst voor het
 * Wegverkeer (RDW)".
 */
export function normaliseerLeverancier(naam: string): string {
  return (naam || "")
    .toLowerCase()
    .replace(/\b(b\.?v\.?|n\.?v\.?|v\.?o\.?f\.?|holding|group|se|gmbh|ltd|inc)\b/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Al geboekte facturen van dezelfde leverancier met (vrijwel) hetzelfde bedrag.
 *  Of het ook dezelfde factuur ís, beslist vergelijkFactuur in lib/mailscan.ts. */
export async function vindGelijkeFacturen(leverancier: string, bedrag: number): Promise<InkoopFactuur[]> {
  await init();
  const kern = normaliseerLeverancier(leverancier);
  if (!kern || bedrag <= 0) return [];
  const rows = await sql`SELECT * FROM inkoop_facturen WHERE ABS(bedrag_incl - ${bedrag}) < 0.02`;
  return rows.map(mapRow).filter((f) => normaliseerLeverancier(f.leverancier) === kern);
}

function mapRow(r: Record<string, unknown>): InkoopFactuur {
  return {
    id: r.id as string,
    leverancier: (r.leverancier as string) ?? "",
    factuurnummer: (r.factuurnummer as string) ?? "",
    datum: (r.datum as string) ?? "",
    vervaldatum: (r.vervaldatum as string) ?? "",
    bedrag_incl: Number(r.bedrag_incl) || 0,
    btw_bedrag: Number(r.btw_bedrag) || 0,
    btw_tarief: Number(r.btw_tarief) || 0,
    omschrijving: (r.omschrijving as string) ?? "",
    categorie: (r.categorie as string) ?? "Overig",
    status: (r.status as "open" | "betaald") ?? "open",
    betaald_op: (r.betaald_op as string) ?? null,
    bron: (r.bron as InkoopFactuur["bron"]) ?? "handmatig",
    gmail_message_id: (r.gmail_message_id as string) ?? null,
    gmail_afzender: (r.gmail_afzender as string) ?? "",
    aangemaakt: r.aangemaakt as string,
  };
}

export async function getInkoopFacturen(): Promise<InkoopFactuur[]> {
  await init();
  // Open bovenaan met de oudste vervaldatum eerst — dat is de volgorde waarin je
  // ze wilt betalen. Daaronder de betaalde, met de laatst afgevinkte bovenaan:
  // dan zie je meteen wat je net hebt afgehandeld in plaats van dat het onderaan
  // de lijst verdwijnt.
  const rows = await sql`
    SELECT * FROM inkoop_facturen
    ORDER BY
      (status = 'open') DESC,
      CASE WHEN status = 'open' THEN vervaldatum END ASC NULLS LAST,
      CASE WHEN status <> 'open' THEN betaald_gemarkeerd_op END DESC NULLS LAST,
      CASE WHEN status <> 'open' THEN betaald_op END DESC NULLS LAST,
      aangemaakt DESC
  `;
  return rows.map(mapRow);
}

export async function createInkoopFactuur(data: Partial<InkoopFactuur>): Promise<InkoopFactuur> {
  await init();
  const id = `inko_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const [r] = await sql`
    INSERT INTO inkoop_facturen (
      id, leverancier, factuurnummer, datum, vervaldatum,
      bedrag_incl, btw_bedrag, btw_tarief, omschrijving, categorie, status, bron,
      gmail_message_id, gmail_afzender
    ) VALUES (
      ${id}, ${data.leverancier ?? ""}, ${data.factuurnummer ?? ""},
      ${data.datum ?? ""}, ${data.vervaldatum ?? ""},
      ${data.bedrag_incl ?? 0}, ${data.btw_bedrag ?? 0}, ${data.btw_tarief ?? 21},
      ${data.omschrijving ?? ""}, ${data.categorie ?? "Overig"},
      ${data.status ?? "open"}, ${data.bron ?? "handmatig"},
      ${data.gmail_message_id ?? null}, ${data.gmail_afzender ?? ""}
    ) ON CONFLICT DO NOTHING RETURNING *
  `;
  // Bij een duplicaat (zelfde gmail_message_id) geeft de INSERT niets terug.
  // Dan bestaat de factuur al — geef die terug in plaats van te crashen.
  if (!r) {
    const [bestaand] = await sql`
      SELECT * FROM inkoop_facturen WHERE gmail_message_id = ${data.gmail_message_id ?? null}
        AND factuurnummer = ${data.factuurnummer ?? ""} AND bedrag_incl = ${data.bedrag_incl ?? 0}
    `;
    if (!bestaand) throw new Error("Factuur kon niet worden opgeslagen.");
    return mapRow(bestaand);
  }
  return mapRow(r);
}

export async function updateInkoopFactuur(id: string, data: Partial<InkoopFactuur>): Promise<void> {
  await init();
  // Status en betaaldatum lopen samen op: "betaald" zonder datum is nutteloos
  // in een boekhouding, en "open" met een betaaldatum is tegenstrijdig.
  const betaaldOp =
    data.status === "betaald"
      ? (data.betaald_op ?? new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Amsterdam" }))
      : data.status === "open"
        ? null
        : (data.betaald_op ?? null);

  await sql`
    UPDATE inkoop_facturen SET
      leverancier   = COALESCE(${data.leverancier ?? null}, leverancier),
      factuurnummer = COALESCE(${data.factuurnummer ?? null}, factuurnummer),
      datum         = COALESCE(${data.datum ?? null}, datum),
      vervaldatum   = COALESCE(${data.vervaldatum ?? null}, vervaldatum),
      bedrag_incl   = COALESCE(${data.bedrag_incl ?? null}, bedrag_incl),
      btw_bedrag    = COALESCE(${data.btw_bedrag ?? null}, btw_bedrag),
      btw_tarief    = COALESCE(${data.btw_tarief ?? null}, btw_tarief),
      omschrijving  = COALESCE(${data.omschrijving ?? null}, omschrijving),
      categorie     = COALESCE(${data.categorie ?? null}, categorie),
      status        = COALESCE(${data.status ?? null}, status),
      -- Alleen aanraken als de status meeverandert; anders blijft de bestaande
      -- betaaldatum staan (een gewone veldwijziging mag hem niet wissen).
      betaald_op    = CASE
                        WHEN ${data.status ?? null}::text = 'betaald' THEN ${betaaldOp}
                        WHEN ${data.status ?? null}::text = 'open'    THEN NULL
                        ELSE betaald_op
                      END,
      -- Het moment van afvinken bepaalt de volgorde binnen de betaalde facturen.
      betaald_gemarkeerd_op = CASE
                        WHEN ${data.status ?? null}::text = 'betaald' THEN NOW()
                        WHEN ${data.status ?? null}::text = 'open'    THEN NULL
                        ELSE betaald_gemarkeerd_op
                      END
    WHERE id = ${id}
  `;
}

export async function deleteInkoopFactuur(id: string): Promise<void> {
  await init();
  await sql`DELETE FROM inkoop_facturen WHERE id = ${id}`;
}
