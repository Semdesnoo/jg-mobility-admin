import { autoAntwoordStand, verwerkMailbox, zetAutoAntwoord } from "@/lib/mailbox-aanvragen";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const mislukt = (e: unknown) => {
  console.error("Automatisch antwoord:", e);
  return Response.json({ error: "De mailinstelling is even niet bereikbaar." }, { status: 500 });
};

export async function GET() {
  try {
    return Response.json(await autoAntwoordStand());
  } catch (e) {
    return mislukt(e);
  }
}

/** Nu kijken of er nieuwe mails zijn, naast de vaste ronde. */
export async function POST() {
  try {
    const uitkomst = await verwerkMailbox();
    return Response.json({ ...uitkomst, stand: await autoAntwoordStand() });
  } catch (e) {
    return mislukt(e);
  }
}

export async function PATCH(req: Request) {
  const { aan } = await req.json().catch(() => ({}));
  if (typeof aan !== "boolean") return Response.json({ error: "Kies aan of uit" }, { status: 400 });
  try {
    await zetAutoAntwoord(aan);
    return Response.json(await autoAntwoordStand());
  } catch (e) {
    return mislukt(e);
  }
}
