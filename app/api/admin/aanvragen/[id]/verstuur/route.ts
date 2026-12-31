import { verstuurAntwoord } from "@/lib/taxatie-versturen";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const onderwerp = typeof body?.onderwerp === "string" ? body.onderwerp.trim() : "";
  const antwoord = typeof body?.antwoord === "string" ? body.antwoord.trim() : "";
  if (body?.bevestigd !== true || !onderwerp || !antwoord) {
    return Response.json({ error: "Bevestig eerst expliciet de exacte onderwerpregel en e-mailtekst die naar de klant mogen." }, { status: 400 });
  }
  try {
    const uit = await verstuurAntwoord(id, onderwerp, antwoord);
    if (!uit) {
      return Response.json({ error: "De e-mail is al verstuurd, of het opgeslagen concept wijkt af van de tekst die u zojuist hebt goedgekeurd." }, { status: 409 });
    }
    return Response.json({ ok: true, ...uit });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Versturen is mislukt." }, { status: 502 });
  }
}
