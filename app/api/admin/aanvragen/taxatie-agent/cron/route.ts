import { verwerkTaxaties } from "@/lib/taxatie-agent";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** De vaste ronde langs nieuwe taxatieaanvragen, aangeroepen door Vercel Cron. */
export async function GET(req: Request) {
  const geheim = process.env.CRON_SECRET;
  if (!geheim) return Response.json({ error: "CRON_SECRET is niet ingesteld" }, { status: 500 });
  if (req.headers.get("authorization") !== `Bearer ${geheim}`) return Response.json({ error: "Niet toegestaan" }, { status: 401 });
  const uit = await verwerkTaxaties();
  return Response.json(uit, { status: uit.fouten ? 500 : 200 });
}
