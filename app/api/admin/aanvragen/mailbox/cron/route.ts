import { verwerkMailbox } from "@/lib/mailbox-aanvragen";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** De vaste ronde langs de mailbox, aangeroepen door Vercel Cron. */
export async function GET(req: Request) {
  const geheim = process.env.CRON_SECRET;
  if (!geheim) return Response.json({ error: "CRON_SECRET is niet ingesteld" }, { status: 500 });
  if (req.headers.get("authorization") !== `Bearer ${geheim}`) {
    return Response.json({ error: "Niet toegestaan" }, { status: 401 });
  }
  const uitkomst = await verwerkMailbox();
  return Response.json(uitkomst, { status: uitkomst.fout ? 500 : 200 });
}
