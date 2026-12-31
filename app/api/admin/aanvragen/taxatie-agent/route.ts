import { agentStand, zetAgent } from "@/lib/taxatie-agent";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(await agentStand());
}

export async function PATCH(req: Request) {
  const { aan } = await req.json().catch(() => ({}));
  if (typeof aan !== "boolean") return Response.json({ error: "Kies aan of uit" }, { status: 400 });
  await zetAgent(aan);
  return Response.json(await agentStand());
}
