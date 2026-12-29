export type GmailDeel = {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailDeel[];
};

function decodeBody(data?: string | null): string {
  if (!data) return "";
  try {
    return Buffer.from(data, "base64url").toString("utf-8");
  } catch {
    return "";
  }
}

/**
 * Haalt de body uit de MIME-boom. Zelfde aanpak als de route die één mail toont
 * (`app/api/admin/gmail/message/[id]/route.ts`), zodat we hier hetzelfde te zien
 * krijgen als de gebruiker op zijn scherm.
 */
export function haalBody(deel: GmailDeel): string {
  if (deel.mimeType === "text/html" && deel.body?.data) {
    return decodeBody(deel.body.data);
  }
  if (deel.mimeType === "text/plain" && deel.body?.data) {
    return decodeBody(deel.body.data).replace(/\n/g, "<br>");
  }
  if (deel.parts) {
    for (const p of deel.parts) {
      const body = haalBody(p);
      if (body) return body;
    }
  }
  return "";
}

/**
 * Van HTML naar leesbare tekst.
 *
 * De body komt als HTML binnen omdat het scherm die zo nodig heeft. Voor het model
 * en voor het notitieveld is opmaak alleen maar ruis die tokens en leesbaarheid kost.
 */
export function naarTekst(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** "Jan Jansen <jan@example.nl>" uit elkaar trekken. */
export function splitsAfzender(from: string): { naam: string; email: string } {
  const m = from.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  if (m) return { naam: m[1].replace(/^"|"$/g, "").trim(), email: m[2].trim() };
  const kaal = from.trim();
  return kaal.includes("@") ? { naam: "", email: kaal } : { naam: kaal, email: "" };
}
