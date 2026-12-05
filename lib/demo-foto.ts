/**
 * "Foto's volgen"-afbeelding voor een auto die binnenkort binnenkomt (demo-auto).
 * Subtiel en rustig: bijna-zwart marineblauw, zacht licht van boven op de vloer, de auto als
 * puur zwart silhouet met alleen een dunne lichtrand langs het dak (geen merk, geen kenteken),
 * klein logo en ingetogen typografie. 1600×1200, net als de rest van de site.
 * Silhouetten staan in /public/demo/*.webp.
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

/** Losse tekenlaag op beeldgrootte. */
function laag() {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  return { c, g: c.getContext("2d")! };
}

export async function maakDemoFoto(o: { merk: string; model: string; bodytype: string }): Promise<File> {
  const [auto, logo] = await Promise.all([
    laad(`/demo/${silhouetVoor(o.bodytype)}.webp`),
    laad("/JG Mobility Transparant.png"),
  ]);
  const serif = font("--font-playfair", "Georgia, serif");
  const sans = font("--font-inter", "Arial, sans-serif");
  await document.fonts.ready;

  const { c, g } = laag();
  const VLOER = 0.72 * H;

  // Achtergrond: bijna zwart, met een zachte plas marineblauw licht op de vloer.
  g.fillStyle = "#03070f";
  g.fillRect(0, 0, W, H);
  let gr = g.createRadialGradient(W / 2, VLOER, 0, W / 2, VLOER, W * 0.55);
  gr.addColorStop(0, "rgba(70,95,140,0.75)");
  gr.addColorStop(0.45, "rgba(24,38,68,0.45)");
  gr.addColorStop(1, "rgba(3,7,15,0)");
  g.save();
  g.translate(0, VLOER);
  g.scale(1, 0.55);
  g.translate(0, -VLOER);
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H * 2);
  g.restore();
  // Zachte lichtbundel van boven.
  g.save();
  g.filter = "blur(40px)";
  gr = g.createLinearGradient(0, 0, 0, VLOER);
  gr.addColorStop(0, "rgba(120,140,180,0)");
  gr.addColorStop(1, "rgba(120,140,180,0.07)");
  g.fillStyle = gr;
  g.beginPath();
  g.moveTo(W * 0.42, 0);
  g.lineTo(W * 0.58, 0);
  g.lineTo(W * 0.82, VLOER);
  g.lineTo(W * 0.18, VLOER);
  g.closePath();
  g.fill();
  g.restore();

  // Plaatsing: auto ±58% breed, banden op de vloer.
  const s = Math.min((0.58 * W) / auto.width, (0.34 * H) / auto.height);
  const aw = auto.width * s, ah = auto.height * s;
  const ax = (W - aw) / 2, ay = VLOER + 0.02 * H - ah;

  // Tegenlicht achter de auto: houdt het zwarte silhouet los van de achtergrond.
  {
    const { c: l, g: lg } = laag();
    lg.filter = "brightness(0) invert(1) blur(60px)";
    lg.drawImage(auto, ax - aw * 0.04, ay - ah * 0.06, aw * 1.08, ah * 1.08);
    g.globalAlpha = 0.16;
    g.drawImage(l, 0, 0);
    g.globalAlpha = 1;
  }

  // Contactschaduw.
  g.save();
  g.filter = "blur(14px)";
  g.fillStyle = "rgba(0,0,0,0.9)";
  g.beginPath();
  g.ellipse(W / 2, ay + ah - 4, aw * 0.48, 10, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();

  // Auto: puur zwart silhouet + heel zwakke vloerspiegeling.
  {
    const { c: l, g: lg } = laag();
    lg.filter = "brightness(0)";
    lg.drawImage(auto, ax, ay, aw, ah);
    g.save();
    g.translate(0, 2 * (ay + ah));
    g.scale(1, -1);
    g.globalAlpha = 0.5;
    g.drawImage(l, 0, 0);
    g.restore();
    gr = g.createLinearGradient(0, ay + ah, 0, ay + ah + ah * 0.35);
    gr.addColorStop(0, "rgba(3,7,15,0.35)");
    gr.addColorStop(1, "rgba(3,7,15,1)");
    g.fillStyle = gr;
    g.fillRect(0, ay + ah, W, H - ay - ah);
    g.drawImage(l, 0, 0);
  }

  // Dunne lichtrand alleen langs dak en motorkap (licht van boven), midden het sterkst.
  {
    const { c: l, g: lg } = laag();
    lg.filter = "brightness(0) invert(1)";
    lg.drawImage(auto, ax, ay, aw, ah);
    lg.filter = "none";
    lg.globalCompositeOperation = "destination-out";
    lg.drawImage(auto, ax, ay + 3, aw, ah);
    lg.globalCompositeOperation = "destination-in";
    gr = lg.createLinearGradient(0, ay, 0, ay + ah * 0.55);
    gr.addColorStop(0, "rgba(0,0,0,1)");
    gr.addColorStop(1, "rgba(0,0,0,0)");
    lg.fillStyle = gr;
    lg.fillRect(0, 0, W, H);
    gr = lg.createLinearGradient(ax, 0, ax + aw, 0);
    gr.addColorStop(0, "rgba(0,0,0,0.25)");
    gr.addColorStop(0.5, "rgba(0,0,0,1)");
    gr.addColorStop(1, "rgba(0,0,0,0.25)");
    lg.fillStyle = gr;
    lg.fillRect(0, 0, W, H);
    g.save();
    g.globalAlpha = 0.85;
    g.filter = "blur(0.6px)";
    g.drawImage(l, 0, 0);
    g.restore();
  }

  // Lichte vignettering.
  gr = g.createRadialGradient(W / 2, H * 0.55, H * 0.35, W / 2, H * 0.55, W * 0.75);
  gr.addColorStop(0, "rgba(0,0,0,0)");
  gr.addColorStop(1, "rgba(0,0,0,0.55)");
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);

  // Logo: klein, bovenaan.
  const lh = 0.12 * H;
  g.drawImage(logo, (W - lh) / 2, 0.05 * H, lh, lh);

  // Merk + model: rustig, niet schreeuwerig.
  g.textBaseline = "alphabetic";
  g.fillStyle = "rgba(255,255,255,0.5)";
  g.font = `500 17px ${sans}`;
  gespatieerd(g, "BINNENKORT BIJ JG MOBILITY", W / 2, 0.255 * H, 8);
  const titel = `${o.merk} ${o.model}`.trim();
  let grootte = 52;
  g.font = `600 ${grootte}px ${serif}`;
  while (g.measureText(titel).width > 0.7 * W && grootte > 28) g.font = `600 ${(grootte -= 4)}px ${serif}`;
  g.fillStyle = "#ffffff";
  if (titel) gespatieerd(g, titel, W / 2, 0.315 * H, 1.5);

  // Foto's volgen: klein en gespatieerd, met dunne lijntjes ernaast.
  g.font = `500 22px ${sans}`;
  g.fillStyle = "rgba(255,255,255,0.85)";
  const y = 0.89 * H;
  const breed = gespatieerd(g, "FOTO\u2019S VOLGEN", W / 2, y, 10);
  g.fillStyle = "rgba(255,255,255,0.35)";
  const lijn = 70, gat = 28;
  g.fillRect(W / 2 - breed / 2 - gat - lijn, y - 8, lijn, 1);
  g.fillRect(W / 2 + breed / 2 + gat, y - 8, lijn, 1);

  const blob = await new Promise<Blob>((ok, fout) => c.toBlob((b) => (b ? ok(b) : fout(new Error("Afbeelding maken mislukt"))), "image/jpeg", 0.92));
  return new File([blob], "fotos-volgen.jpg", { type: "image/jpeg" });
}
