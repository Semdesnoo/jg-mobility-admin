/**
 * "Foto's volgen"-afbeelding voor een auto die binnenkort binnenkomt (demo-auto).
 * Donker JG Mobility-decor met logo, merk + model, een donker silhouet van het juiste
 * carrosserietype (geen echte auto, geen kenteken) en "FOTO'S VOLGEN". 1600×1200, net als
 * de rest van de site. Silhouetten staan in /public/demo/*.webp.
 */
const W = 1600;
const H = 1200;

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

/** Tekst met letterafstand, gecentreerd (canvas.letterSpacing is niet overal beschikbaar). */
function gespatieerd(g: CanvasRenderingContext2D, tekst: string, cx: number, y: number, ruimte: number) {
  const tekens = [...tekst];
  const breed = tekens.reduce((s, t) => s + g.measureText(t).width, 0) + ruimte * (tekens.length - 1);
  let x = cx - breed / 2;
  g.textAlign = "left";
  for (const t of tekens) {
    g.fillText(t, x, y);
    x += g.measureText(t).width + ruimte;
  }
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
  const HZ = 0.74 * H; // waar de vloer begint

  // Achtergrond: diep marineblauw, in het midden een zweem licht (mist achter de auto).
  g.fillStyle = "#000915";
  g.fillRect(0, 0, W, H);
  let gr = g.createRadialGradient(W / 2, 0.55 * H, 0, W / 2, 0.55 * H, W * 0.62);
  gr.addColorStop(0, "rgba(120,140,175,0.55)");
  gr.addColorStop(0.35, "rgba(40,62,105,0.45)");
  gr.addColorStop(1, "rgba(0,19,55,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);

  // Vloer: iets donkerder, met een dunne lichtlijn op de horizon (zoals een studiorand).
  gr = g.createLinearGradient(0, HZ, 0, H);
  gr.addColorStop(0, "rgba(0,0,0,0.25)");
  gr.addColorStop(1, "rgba(0,0,0,0.7)");
  g.fillStyle = gr;
  g.fillRect(0, HZ, W, H - HZ);
  gr = g.createLinearGradient(0, 0, W, 0);
  gr.addColorStop(0, "rgba(255,255,255,0)");
  gr.addColorStop(0.5, "rgba(255,255,255,0.55)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr;
  g.fillRect(0, HZ - 1, W, 2);

  // Auto: max 70% breed, banden op de vloerlijn.
  const s = Math.min((0.64 * W) / auto.width, (0.38 * H) / auto.height);
  const aw = auto.width * s, ah = auto.height * s;
  const ax = (W - aw) / 2, ay = HZ + 0.035 * H - ah;

  // Spiegeling in de vloer.
  g.save();
  g.translate(0, 2 * (ay + ah));
  g.scale(1, -1);
  g.globalAlpha = 0.22;
  g.drawImage(auto, ax, ay, aw, ah);
  g.restore();
  gr = g.createLinearGradient(0, ay + ah, 0, ay + ah + ah * 0.5);
  gr.addColorStop(0, "rgba(0,9,21,0)");
  gr.addColorStop(1, "rgba(0,9,21,1)");
  g.fillStyle = gr;
  g.fillRect(0, ay + ah, W, H - ay - ah);

  // Contactschaduw.
  g.save();
  g.filter = "blur(18px)";
  g.fillStyle = "rgba(0,0,0,0.8)";
  g.beginPath();
  g.ellipse(W / 2, ay + ah - 6, aw * 0.47, 16, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();

  g.drawImage(auto, ax, ay, aw, ah);

  // Randlicht langs de bovenkant van de auto (tegenlicht uit de mist).
  const rand = document.createElement("canvas");
  rand.width = W;
  rand.height = H;
  const rg = rand.getContext("2d")!;
  rg.filter = "brightness(0) invert(1) blur(1.5px)";
  rg.drawImage(auto, ax, ay, aw, ah);
  rg.filter = "none";
  rg.globalCompositeOperation = "destination-out";
  rg.filter = "blur(3px)";
  rg.drawImage(auto, ax, ay + 9, aw, ah);
  // Alleen de bovenkant: onderaan verloopt het randlicht naar niets.
  rg.filter = "none";
  const verloop = rg.createLinearGradient(0, ay, 0, ay + ah * 0.6);
  verloop.addColorStop(0, "rgba(0,0,0,0)");
  verloop.addColorStop(1, "rgba(0,0,0,1)");
  rg.fillStyle = verloop;
  rg.fillRect(0, ay, W, H - ay);
  g.globalAlpha = 0.6;
  g.drawImage(rand, 0, 0);
  g.globalAlpha = 1;

  // Logo bovenaan.
  const lh = 0.2 * H;
  g.drawImage(logo, (W - lh) / 2, 0.015 * H, lh, lh);

  // Merk + model.
  g.fillStyle = "#ffffff";
  g.textBaseline = "alphabetic";
  const titel = `${o.merk} ${o.model}`.trim().toUpperCase();
  let grootte = 64;
  g.font = `700 ${grootte}px ${serif}`;
  while (g.measureText(titel).width > 0.8 * W && grootte > 30) g.font = `700 ${(grootte -= 4)}px ${serif}`;
  if (titel) gespatieerd(g, titel, W / 2, 0.27 * H, 4);
  g.font = `500 22px ${sans}`;
  g.fillStyle = "rgba(255,255,255,0.65)";
  gespatieerd(g, "BINNENKORT BIJ JG MOBILITY", W / 2, 0.315 * H, 7);

  // FOTO'S VOLGEN + dunne lijn.
  g.fillStyle = "#ffffff";
  g.font = `700 96px ${serif}`;
  gespatieerd(g, "FOTO\u2019S VOLGEN", W / 2, 0.925 * H, 10);
  gr = g.createLinearGradient(0.12 * W, 0, 0.88 * W, 0);
  gr.addColorStop(0, "rgba(255,255,255,0)");
  gr.addColorStop(0.5, "rgba(255,255,255,0.9)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr;
  g.fillRect(0.12 * W, 0.955 * H, 0.76 * W, 2);

  const blob = await new Promise<Blob>((ok, fout) => c.toBlob((b) => (b ? ok(b) : fout(new Error("Afbeelding maken mislukt"))), "image/jpeg", 0.92));
  return new File([blob], "fotos-volgen.jpg", { type: "image/jpeg" });
}
