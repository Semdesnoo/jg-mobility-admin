import Anthropic from "@anthropic-ai/sdk";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

/**
 * Dealerfoto's: is dit een buitenfoto van de hele auto (→ studio) of niet
 * (interieur, motorruimte, boekjes/papieren, detail → alleen bijsnijden)?
 * Haiku op een verkleinde foto: fractie van een cent per foto. Faalt het model,
 * dan "exterieur" — dan doet de pagina wat hij altijd al deed.
 */
const SOORTEN = ["exterieur", "interieur", "overig"] as const;

export async function POST(req: Request) {
  const { beeld } = (await req.json().catch(() => ({}))) as { beeld?: unknown };
  if (typeof beeld !== "string" || beeld.length > 400_000 || !/^[A-Za-z0-9+/=]+$/.test(beeld)) {
    return Response.json({ error: "Ongeldige afbeelding" }, { status: 400 });
  }
  try {
    const client = new Anthropic();
    const r = await client.messages.create(
      {
        model: "claude-haiku-4-5-20251001",
        max_tokens: 5,
        messages: [
          {
            role: "user",
            content: [
              { type: "image", source: { type: "base64", media_type: "image/jpeg", data: beeld } },
              {
                type: "text",
                text:
                  "Autofoto voor een advertentie. Antwoord met precies één woord:\n" +
                  "exterieur = de buitenkant van de auto staat (bijna) helemaal in beeld\n" +
                  "interieur = binnenkant: stoelen, dashboard, stuur, kofferbak van binnen\n" +
                  "overig = boekjes, papieren, sleutels, motorruimte, velg/detail-close-up, of iets anders",
              },
            ],
          },
        ],
      },
      { timeout: 15000 }
    );
    const tekst = r.content.map((c) => (c.type === "text" ? c.text : "")).join("").toLowerCase();
    const soort = SOORTEN.find((s) => tekst.includes(s)) ?? "exterieur";
    return Response.json({ soort });
  } catch {
    return Response.json({ soort: "exterieur", terugval: true });
  }
}
