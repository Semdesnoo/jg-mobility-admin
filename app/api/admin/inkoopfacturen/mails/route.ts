import { NextRequest } from "next/server";
import { getGescandeMails, markeerGescand } from "@/lib/inkoopfacturen-db";

export const dynamic = "force-dynamic";

/** Alles wat de scan uit de mailbox bekeek, met de uitslag per mail. */
export async function GET() {
  try {
    return Response.json({ mails: await getGescandeMails() });
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}

/** Jimi heeft gekeken en het is niets: de mail vraagt daarna geen aandacht meer. */
export async function PATCH(req: NextRequest) {
  const { id } = await req.json().catch(() => ({}));
  if (typeof id !== "string" || !id) return Response.json({ error: "Geen mail opgegeven" }, { status: 400 });
  try {
    await markeerGescand(id, "overgeslagen door jou");
    return Response.json({ ok: true });
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
