/**
 * "Foto's volgen"-afbeelding voor een auto die binnenkort binnenkomt (demo-auto).
 * Blauw en wit, in de huisstijl van de site: marineblauwe balk boven (wit logo),
 * een lichte witte studio met merk + model en de auto als marineblauw silhouet (geen merk,
 * geen kenteken), en onderin een marineblauwe balk met "FOTO'S VOLGEN".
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
  const BOVEN = 0.22 * H; // marineblauwe balk boven
  const ONDER = 0.86 * H; // marineblauwe balk onder begint hier
  const VLOER = 0.78 * H;

  // Witte studio: wit, met een zachte overgang naar een heel licht grijsblauwe vloer.
  const gr = g.createLinearGradient(0, BOVEN, 0, ONDER);
  gr.addColorStop(0, "#ffffff");
  gr.addColorStop(0.6, "#f4f6f9");
  gr.addColorStop(0.66, "#e8ecf1");
  gr.addColorStop(1, "#f3f5f8");
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);

  // Plaatsing: auto ±56% breed, banden op de vloer.
  const s = Math.min((0.56 * W) / auto.width, (0.32 * H) / auto.height);
  const aw = auto.width * s, ah = auto.height * s;
  const ax = (W - aw) / 2, ay = VLOER - ah;

  // Zachte schaduw onder de auto.
  g.save();
  g.filter = "blur(18px)";
  g.fillStyle = "rgba(0,19,55,0.3)";
  g.beginPath();
  g.ellipse(W / 2, VLOER - 2, aw * 0.5, 14, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();

  // Auto als marineblauw silhouet + vage spiegeling.
  const l = document.createElement("canvas");
  l.width = W;
  l.height = H;
  const lg = l.getContext("2d")!;
  lg.drawImage(auto, ax, ay, aw, ah);
  lg.globalCompositeOperation = "source-in";
  lg.fillStyle = NAVY;
  lg.fillRect(0, 0, W, H);
  g.save();
  g.translate(0, 2 * VLOER);
  g.scale(1, -1);
  g.globalAlpha = 0.07;
  g.drawImage(l, 0, 0);
  g.restore();
  g.drawImage(l, 0, 0);

  // Balk boven met wit logo.
  g.fillStyle = NAVY;
  g.fillRect(0, 0, W, BOVEN);
  const lh = 0.18 * H;
  g.drawImage(logo, (W - lh) / 2, (BOVEN - lh) / 2, lh, lh);

  // Merk + model in de witte studio, boven de auto.
  g.textBaseline = "alphabetic";
  g.fillStyle = "rgba(0,19,55,0.5)";
  g.font = `600 18px ${sans}`;
  gespatieerd(g, "BINNENKORT BIJ JG MOBILITY", W / 2, BOVEN + 0.075 * H, 8);
  const titel = `${o.merk} ${o.model}`.trim();
  let grootte = 60;
  g.font = `700 ${grootte}px ${serif}`;
  while (g.measureText(titel).width > 0.8 * W && grootte > 30) g.font = `700 ${(grootte -= 4)}px ${serif}`;
  g.fillStyle = NAVY;
  if (titel) gespatieerd(g, titel, W / 2, BOVEN + 0.14 * H, 1.5);

  // Balk onder: FOTO'S VOLGEN in wit.
  g.fillStyle = NAVY;
  g.fillRect(0, ONDER, W, H - ONDER);
  g.fillStyle = "#ffffff";
  g.font = `600 40px ${sans}`;
  const y = ONDER + (H - ONDER) / 2 + 14;
  const breed = gespatieerd(g, "FOTO\u2019S VOLGEN", W / 2, y, 14);
  g.fillStyle = "rgba(255,255,255,0.4)";
  const lijn = 90, gat = 36;
  g.fillRect(W / 2 - breed / 2 - gat - lijn, y - 14, lijn, 2);
  g.fillRect(W / 2 + breed / 2 + gat, y - 14, lijn, 2);

  const blob = await new Promise<Blob>((ok, fout) => c.toBlob((b) => (b ? ok(b) : fout(new Error("Afbeelding maken mislukt"))), "image/jpeg", 0.92));
  return new File([blob], "fotos-volgen.jpg", { type: "image/jpeg" });
}
