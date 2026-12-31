import { createHash } from "node:crypto";
import { Resend } from "resend";
import { claimAntwoordVersturen, maakAntwoordVrij } from "./aanvragen-db";
import { bouwTaxatieMail, haalKilometerstand } from "./taxatie-aanvragen";

const ONZICHTBAAR = new RegExp(
  "[" + String.fromCharCode(0x200b, 0x200c, 0x200d, 0xfeff, 0x00a0) + "]",
  "g"
);

const STANDAARD_AFZENDER = "JG Mobility <info@jgmobility.nl>";

function maakAfzender(waarde: string | undefined): string {
  const schoon = (waarde ?? "").replace(ONZICHTBAAR, "").replace(/^["']|["']$/g, "").trim();
  if (!schoon) return STANDAARD_AFZENDER;
  if (/^.+?\s*<[^<>@\s]+@[^<>@\s]+\.[a-z]{2,}>$/i.test(schoon)) return schoon;
  if (/^[^<>@\s]+@[^<>@\s]+\.[a-z]{2,}$/i.test(schoon)) return `JG Mobility <${schoon}>`;
  console.warn(`[taxatiemail] Ongeldige RESEND_FROM_EMAIL; fallback naar ${STANDAARD_AFZENDER}.`);
  return STANDAARD_AFZENDER;
}

function voertuigUit(aanvraag: { inruil: string; advertentie_titel: string; kenteken: string }): string {
  const uitInruil = aanvraag.inruil.split("·")[0]?.trim();
  return aanvraag.advertentie_titel || uitInruil || "auto";
}

/** Verstuurt een taxatiemail via Resend. Gooit een leesbare fout als dat niet lukt. */
export async function mail(bericht: { to: string; subject: string; html: string; replyTo?: string }, idempotencyKey: string): Promise<string | null> {
  const apiKey = (process.env.RESEND_API_KEY ?? "").replace(ONZICHTBAAR, "").trim();
  if (!apiKey) throw new Error("RESEND_API_KEY ontbreekt.");
  const { data, error } = await new Resend(apiKey).emails.send({ from: maakAfzender(process.env.RESEND_FROM_EMAIL), ...bericht }, { idempotencyKey });
  if (error) throw new Error(error.message || "De mailserver heeft de verzending geweigerd.");
  return data?.id ?? null;
}

/**
 * Stuurt het opgeslagen antwoord naar de klant, voor de knop in het dashboard en de agent.
 * De claim gaat vooraf, zodat dezelfde aanvraag nooit twee keer een bod krijgt. Geeft null
 * als er al iets verstuurd is of de opgeslagen tekst intussen anders is.
 */
export async function verstuurAntwoord(id: string, onderwerp: string, antwoord: string): Promise<{ id: string | null; verstuurdOp: string | null } | null> {
  const a = await claimAntwoordVersturen(id, onderwerp, antwoord);
  if (!a) return null;
  try {
    const html = bouwTaxatieMail({ naam: a.naam, kenteken: a.kenteken, voertuig: voertuigUit(a), bericht: a.antwoord, bod: Number(a.ons_bod.replace(/\D/g, "")) || 0, km: Number(haalKilometerstand(a.inruil)).toLocaleString("nl-NL").replace(/^0$/, "") });
    const sleutel = createHash("sha256").update(`${a.email}\n${onderwerp}\n${antwoord}`).digest("hex").slice(0, 32);
    return { id: await mail({ to: a.email, replyTo: "info@jgmobility.nl", subject: onderwerp, html }, `taxatie-${id}-${sleutel}`), verstuurdOp: a.antwoord_verstuurd_op };
  } catch (e) {
    await maakAntwoordVrij(id);
    throw e;
  }
}
