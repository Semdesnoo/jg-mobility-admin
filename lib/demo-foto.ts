/**
 * "Foto's volgen"-afbeelding voor een auto die binnenkort binnenkomt (demo-auto).
 * Blauw op wit, in de huisstijl van de site: marineblauw logo, merk + model, de auto als
 * marineblauw silhouet (geen merk, geen kenteken) en "FOTO'S VOLGEN".
 * 1600×1200, net als de rest van de site. Silhouetten staan in /public/demo/*.webp.
 */
const W = 1600;
const H = 1200;
const NAVY = "#001337";

/** Carrosserie uit het formulier → welk silhouet. */
export function silhouetVoor(bodytype: string): string {
  const b = bodytype.toLowerCase();
  if (b.includes("sedan")) return "sedan";
  if (b.includes("station")) return "stationwagen";
  if (b.includes("suv") || b.includes("mpv")) return "suv";
  if (b.includes("bestel") || b.includes("bus") || b.includes("bedrijf")) return "bus";
  return "hatchback";
}

const laad = (src: string) =>
  new Promise<HTMLImageElement>((ok, fout) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => fout(new Error(`Kon ${src} niet laden`));
    i.src = src;
  });

/** Font-familie die next/font aan een CSS-variabele hangt (bv. Playfair Display). */
const font = (variabele: string, terugval: string) =>
  (typeof document !== "undefined" && getComputedStyle(document.body).getPropertyValue(variabele).trim()) || terugval;

/** Tekst met letterafstand, gecentreerd (canvas.letterSpacing is niet overal beschikbaar). Geeft de breedte terug. */
function gespatieerd(g: CanvasRenderingContext2D, tekst: string, cx: number, y: number, ruimte: number) {
  const tekens = [...tekst];
  const breed = tekens.reduce((s, t) => s + g.measureText(t).width, 0) + ruimte * (tekens.length - 1);
  let x = cx - breed / 2;
  g.textAlign = "left";
  for (const t of tekens) {
    g.fillText(t, x, y);
    x += g.measureText(t).width + ruimte;
  }
  return breed;
}

export async function maakDemoFoto(o: { merk: string; model: string; bodytype: string }): Promise<File> {
  const [auto, logo] = await Promise.all([
    laad(`/demo/${silhouetVoor(o.bodytype)}.webp`),
    laad("/JG Mobility Transparant.png"),
  ]);
  const serif = font("--font-playfair", "Georgia, serif");
  const sans = font("--font-inter", "Arial, sans-serif");
  await document.fonts.ready;

  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;

  // Alles staat binnen een veilige middenband (14%–86% van de hoogte): de autokaart op de
  // site snijdt boven en onder een stuk af (object-cover op een bredere verhouding), en daar
  // mag niets belangrijks zitten. Effen wit, geen balken, geen schaduw.
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, W, H);

  // Logo in marineblauw (het bestand is wit).
  const lh = 0.12 * H;
  const ll = document.createElement("canvas");
  ll.width = Math.round(lh);
  ll.height = Math.round(lh);
  const lc = ll.getContext("2d")!;
  lc.drawImage(logo, 0, 0, ll.width, ll.height);
  lc.globalCompositeOperation = "source-in";
  lc.fillStyle = NAVY;
  lc.fillRect(0, 0, ll.width, ll.height);
  g.drawImage(ll, (W - lh) / 2, 0.15 * H);

  // Kopjes.
  g.textBaseline = "alphabetic";
  g.fillStyle = "rgba(0,19,55,0.55)";
  g.font = `600 22px ${sans}`;
  gespatieerd(g, "BINNENKORT BIJ JG MOBILITY", W / 2, 0.315 * H, 8);
  const titel = `${o.merk} ${o.model}`.trim();
  let grootte = 72;
  g.font = `700 ${grootte}px ${serif}`;
  while (g.measureText(titel).width > 0.8 * W && grootte > 30) g.font = `700 ${(grootte -= 4)}px ${serif}`;
  g.fillStyle = NAVY;
  if (titel) gespatieerd(g, titel, W / 2, 0.375 * H, 1.5);

  // Auto als marineblauw silhouet, onderkant op 76%.
  const s = Math.min((0.5 * W) / auto.width, (0.28 * H) / auto.height);
  const aw = auto.width * s, ah = auto.height * s;
  const l = document.createElement("canvas");
  l.width = W;
  l.height = H;
  const lg = l.getContext("2d")!;
  lg.drawImage(auto, (W - aw) / 2, 0.76 * H - ah, aw, ah);
  lg.globalCompositeOperation = "source-in";
  lg.fillStyle = NAVY;
  lg.fillRect(0, 0, W, H);
  g.drawImage(l, 0, 0);

  // FOTO'S VOLGEN met dunne lijntjes.
  g.fillStyle = NAVY;
  g.font = `600 36px ${sans}`;
  const y = 0.835 * H;
  const breed = gespatieerd(g, "FOTO’S VOLGEN", W / 2, y, 12);
  g.fillStyle = "rgba(0,19,55,0.35)";
  const lijn = 80, gat = 32;
  g.fillRect(W / 2 - breed / 2 - gat - lijn, y - 11, lijn, 2);
  g.fillRect(W / 2 + breed / 2 + gat, y - 11, lijn, 2);

  const blob = await new Promise<Blob>((ok, fout) => c.toBlob((b) => (b ? ok(b) : fout(new Error("Afbeelding maken mislukt"))), "image/jpeg", 0.92));
  return new File([blob], "fotos-volgen.jpg", { type: "image/jpeg" });
}
