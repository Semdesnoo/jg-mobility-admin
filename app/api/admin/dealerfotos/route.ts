import { NextRequest } from "next/server";
import { list, del } from "@vercel/blob";

// Dealerfoto's worden per kenteken bewaard in Vercel Blob onder `dealerfotos/<KENTEKEN>/`
// (origineel/ en studio/). De mappen zíjn de prefixen — geen aparte tabel nodig.
const ROOT = "dealerfotos/";

/** GET → { mappen: ["AB123C", ...] }   GET ?map=AB123C → { bestanden: [{url, pathname}] } */
export async function GET(req: NextRequest) {
  const map = req.nextUrl.searchParams.get("map");
  try {
    if (!map) {
      const { folders } = await list({ prefix: ROOT, mode: "folded" });
      return Response.json({ mappen: folders.map((f) => f.slice(ROOT.length).replace(/\/$/, "")).sort() });
    }
    const schoon = map.toUpperCase().replace(/[^A-Z0-9-]/g, "");
    const bestanden: { url: string; pathname: string }[] = [];
    let cursor: string | undefined;
    do {
      const r = await list({ prefix: `${ROOT}${schoon}/`, cursor });
      bestanden.push(...r.blobs.map((b) => ({ url: b.url, pathname: b.pathname })));
      cursor = r.hasMore ? r.cursor : undefined;
    } while (cursor);
    return Response.json({ bestanden });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}

/** DELETE { urls: [...] } — alleen bestanden binnen dealerfotos/ (nooit voorraadfoto's). */
export async function DELETE(req: NextRequest) {
  const { urls } = (await req.json().catch(() => ({}))) as { urls?: unknown };
  const ok =
    Array.isArray(urls) &&
    urls.every((u) => typeof u === "string" && /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\/dealerfotos\//.test(u));
  if (!ok || !urls.length) return Response.json({ error: "Ongeldige bestanden" }, { status: 400 });
  try {
    await del(urls as string[]);
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
