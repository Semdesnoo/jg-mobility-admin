"use client";

import { useEffect, useRef, useState } from "react";
import JSZip from "jszip";
import { Upload, Download, Loader2, AlertTriangle, ImagePlus, Globe, Undo2, X, FolderOpen, FolderPlus, RefreshCw } from "lucide-react";
import { useDialoog } from "./Dialoog";
import Dropdown from "./Dropdown";

/**
 * Dealerfoto's: zet een gewone autofoto in een witte studio met glanzende vloer.
 * Alles gebeurt in de browser — achtergrond weghalen (@imgly, model via hun CDN,
 * dus geen API-sleutel of kosten) en opnieuw opbouwen op een canvas. Elke uitvoer
 * is exact 1080×1350 (4:5, Instagram-staand) met de auto steeds op dezelfde plek
 * en schaal, zodat een hele reeks foto's er identiek uitziet.
 */

// ponytail: model + wasm komen van jsdelivr/staticimgly; zelf hosten als die CDN ooit wegvalt.
const IMGLY = "https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.7.0/+esm";
type RemoveBg = (src: Blob, cfg: object) => Promise<Blob>;
let _removeBg: Promise<RemoveBg> | null = null;
function laadRemoveBg(): Promise<RemoveBg> {
  // Variabele URL + ignore-commentaar: de bundler laat de CDN-import met rust.
  const url: string = IMGLY;
  _removeBg ??= import(/* webpackIgnore: true */ /* turbopackIgnore: true */ url).then(
    (m: { removeBackground: RemoveBg }) => m.removeBackground
  );
  return _removeBg;
}

const W = 1080;
const H = 1350;
const VLOER = 0.72 * H; // lijn waar de banden de vloer raken
const AUTO_HOOGTE = 0.27 * H; // elke studiofoto: auto even hoog in beeld
const MAX_INVOER = 1600; // kleiner = sneller vrijstaand maken; uitvoer is toch 1080 breed

/**
 * Interieur/details: bijsnijden naar hetzelfde 1080×1350-kader (vult netjes).
 * Boekjes/sleutels/papieren (`heel`): hele foto zichtbaar op een vervaagde vulling,
 * anders vallen juist de randen (sleutels, tweede boekje) weg.
 */
async function kaderFoto(bron: Blob, heel = false): Promise<Blob> {
  const img = await createImageBitmap(bron);
  const c = new OffscreenCanvas(W, H);
  const g = c.getContext("2d")!;
  const vul = Math.max(W / img.width, H / img.height);
  const vulTeken = () => g.drawImage(img, (W - img.width * vul) / 2, (H - img.height * vul) / 2, img.width * vul, img.height * vul);
  if (!heel) {
    vulTeken();
  } else {
    g.filter = "blur(28px) brightness(0.85)";
    vulTeken();
    g.filter = "none";
    const pas = Math.min(W / img.width, H / img.height);
    g.drawImage(img, (W - img.width * pas) / 2, (H - img.height * pas) / 2, img.width * pas, img.height * pas);
  }
  return c.convertToBlob({ type: "image/jpeg", quality: 0.92 });
}

/** Laat Claude Haiku kiezen: buitenkant (studio), interieur (bijsnijden) of overig (heel tonen). */
async function soortVan(bron: Blob): Promise<"studio" | "interieur" | "overig"> {
  try {
    const bmp = await createImageBitmap(bron);
    const s = Math.min(1, 512 / Math.max(bmp.width, bmp.height));
    const c = new OffscreenCanvas(Math.round(bmp.width * s), Math.round(bmp.height * s));
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const b = await c.convertToBlob({ type: "image/jpeg", quality: 0.8 });
    const beeld = await new Promise<string>((r) => {
      const fr = new FileReader();
      fr.onload = () => r(String(fr.result).split(",")[1]);
      fr.readAsDataURL(b);
    });
    const res = await fetch("/api/admin/dealerfotos/soort", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ beeld }),
    });
    const { soort } = (await res.json()) as { soort?: string };
    return soort === "interieur" || soort === "overig" ? soort : "studio";
  } catch {
    return "studio";
  }
}

/** Verkleint de invoer zodat het model en de randdetectie snel blijven. */
async function verklein(bron: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(bron);
  const s = Math.min(1, MAX_INVOER / Math.max(bmp.width, bmp.height));
  const c = new OffscreenCanvas(Math.round(bmp.width * s), Math.round(bmp.height * s));
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return c.convertToBlob({ type: "image/jpeg", quality: 0.9 });
}

/** Bouwt de studiofoto rond een vrijstaande auto (PNG met transparantie). */
async function studioFoto(vrijstaand: Blob): Promise<Blob> {
  const img = await createImageBitmap(vrijstaand);
  const iw = img.width, ih = img.height;
  const schoon = new OffscreenCanvas(iw, ih);
  const t = schoon.getContext("2d")!;
  t.drawImage(img, 0, 0);
  const data = t.getImageData(0, 0, iw, ih);
  const px = data.data;

  // 1) Losse snippers wegpoetsen (stukje gebouw/bord boven het dak): alleen samenhangende
  //    vlakken van minstens 15% van het grootste vlak blijven staan.
  const label = new Int32Array(iw * ih);
  const groottes = [0];
  const stapel: number[] = [];
  for (let p = 0; p < iw * ih; p++) {
    if (label[p] || px[p * 4 + 3] <= 24) continue;
    const id = groottes.length;
    let n = 0;
    label[p] = id;
    stapel.push(p);
    while (stapel.length) {
      const q = stapel.pop()!;
      n++;
      const qx = q % iw;
      for (const r of [q - iw, q + iw, qx > 0 ? q - 1 : -1, qx < iw - 1 ? q + 1 : -1]) {
        if (r >= 0 && r < iw * ih && !label[r] && px[r * 4 + 3] > 24) {
          label[r] = id;
          stapel.push(r);
        }
      }
    }
    groottes.push(n);
  }
  let grootste = 0;
  for (const n of groottes) if (n > grootste) grootste = n; // geen spread: kan tienduizenden snippers zijn
  if (!grootste) throw new Error("Geen auto gevonden op deze foto");
  const rij = new Int32Array(ih);
  for (let p = 0; p < iw * ih; p++) {
    if (!label[p]) continue;
    if (groottes[label[p]] < 0.15 * grootste) px[p * 4 + 3] = 0;
    else rij[(p / iw) | 0]++;
  }
  t.putImageData(data, 0, 0);

  // 2) Kader van de carrosserie: rijen met minder dan 30% van de breedste rij (antenne,
  //    spiegeltje, ruis) tellen niet mee voor de hoogte — anders krimpt de auto per foto.
  const breedste = Math.max(...rij);
  let y0 = 0, y1 = ih - 1;
  while (rij[y0] < 0.3 * breedste) y0++;
  while (rij[y1] < 0.12 * breedste) y1--;
  let x0 = iw, x1 = -1;
  for (let y = y0; y <= y1; y++)
    for (let x = 0; x < iw; x++)
      if (px[(y * iw + x) * 4 + 3] > 24) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
      }
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  // Vaste autohoogte (≈ vaste cameraafstand): voor-, zij- en achteraanzicht staan zo even
  // groot op dezelfde vloerlijn. Alleen een heel lange zijkant wordt op de breedte begrensd.
  const s = Math.min((0.88 * W) / bw, AUTO_HOOGTE / bh);
  const w = bw * s, h = bh * s, x = (W - w) / 2, y = VLOER - h;
  // Uitsnede tekenen vanaf net boven het dak: smalle uitsteeksels erboven (antenne, stuk bord
  // of gebouw dat aan het dak vastplakt) vallen weg — die maken de studiofoto onrustig.
  const top = Math.max(0, Math.round(y0 - 0.02 * bh));
  const teken = (ctx: OffscreenCanvasRenderingContext2D) =>
    ctx.drawImage(schoon, 0, top, iw, ih - top, x - x0 * s, y - (y0 - top) * s, iw * s, (ih - top) * s);

  const c = new OffscreenCanvas(W, H);
  const g = c.getContext("2d")!;

  // Wand en vloer in één verloop: geen harde horizonlijn.
  let gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, "#e3e4e6");
  gr.addColorStop(0.55, "#f7f7f8");
  gr.addColorStop(0.6, "#eeeff0");
  gr.addColorStop(1, "#c8cacd");
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
  gr = g.createRadialGradient(W / 2, 0.58 * H, 0, W / 2, 0.58 * H, W * 0.75);
  gr.addColorStop(0, "rgba(255,255,255,0.75)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);

  // Spiegeling in de glanzende vloer, naar onder uitfadend.
  const r = new OffscreenCanvas(W, H);
  const rc = r.getContext("2d")!;
  rc.translate(0, 2 * VLOER);
  rc.scale(1, -1);
  teken(rc);
  rc.setTransform(1, 0, 0, 1, 0, 0);
  rc.globalCompositeOperation = "destination-in";
  gr = rc.createLinearGradient(0, VLOER, 0, VLOER + h * 0.6);
  gr.addColorStop(0, "rgba(0,0,0,0.22)");
  gr.addColorStop(1, "rgba(0,0,0,0)");
  rc.fillStyle = gr;
  rc.fillRect(0, VLOER, W, H - VLOER);
  g.filter = "blur(3px)";
  g.drawImage(r, 0, 0);

  // Contactschaduw onder de banden.
  g.filter = "blur(14px)";
  g.fillStyle = "rgba(0,0,0,0.35)";
  g.beginPath();
  g.ellipse(W / 2, VLOER - 2, w * 0.46, 10, 0, 0, Math.PI * 2);
  g.fill();
  g.filter = "none";

  teken(g);
  return c.convertToBlob({ type: "image/jpeg", quality: 0.92 });
}

/** Navy schuine VERKOCHT-band over een (opgeslagen) studiofoto — alleen bij downloaden. */
async function metBand(foto: Blob): Promise<Blob> {
  const img = await createImageBitmap(foto);
  const c = new OffscreenCanvas(img.width, img.height);
  const g = c.getContext("2d")!;
  g.drawImage(img, 0, 0);
  g.translate(img.width / 2, 0.17 * img.height);
  g.rotate(-0.27);
  g.fillStyle = "#001337";
  g.fillRect(-img.width, -90, 2 * img.width, 180);
  g.fillStyle = "#ffffff";
  g.font = "700 140px Georgia, 'Times New Roman', serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("VERKOCHT", 0, 8);
  return c.convertToBlob({ type: "image/jpeg", quality: 0.92 });
}

type Status = "upload" | "wacht" | "bezig" | "klaar" | "fout" | "overgeslagen";
type Item = {
  sleutel: string; // "u<tijd>" = geüpload, "v<index>" = voorraadfoto op plek <index>
  naam: string;
  bron?: string; // origineel in Blob (of op de site)
  studio?: string; // uitvoer in Blob (studiofoto of bijgesneden foto)
  modus?: Modus; // studio = vrijstaand in de studio, kader = alleen bijgesneden (interieur, boekjes)
  forceer?: Modus; // handmatig gekozen, slaat de automatische herkenning over
  markering?: string; // "overslaan"-markering in Blob
  status: Status;
  fout?: string;
};
type Modus = "studio" | "kader";

type Auto = { id: number; merk: string; model: string; kenteken?: string; verkocht: boolean; fotos: string[] };

/** Mapnaam = kenteken zonder streepjes, hoofdletters. Zonder kenteken: AUTO-<id>. */
const mapVan = (a: Auto) => (a.kenteken ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "") || `AUTO-${a.id}`;
const schoonKenteken = (k: string) => k.toUpperCase().replace(/[^A-Z0-9]/g, "");
const LAATSTE_MAP = "dealerfotos-map";

/** Upload naar dealerfotos/<map>/<soort>/<sleutel>.<ext> via de bestaande client-upload-route. */
async function bewaar(map: string, soort: "origineel" | Modus | "overslaan", sleutel: string, bestand: Blob) {
  const { upload } = await import("@vercel/blob/client");
  const ext = soort === "overslaan" ? "png" : "jpg";
  const blob = await upload(`dealerfotos/${map}/${soort}/${sleutel}.${ext}`, bestand, {
    access: "public",
    handleUploadUrl: "/api/admin/upload-photos",
  });
  return blob.url;
}

async function verwijder(urls: string[]) {
  if (!urls.length) return;
  await fetch("/api/admin/dealerfotos", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ urls }),
  });
}

// 1×1 PNG als "overslaan"-markering (de upload-route accepteert alleen afbeeldingen).
const leegPng = () =>
  fetch("data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=").then((r) => r.blob());

export default function DealerFotosContent() {
  const { vraag, melden } = useDialoog();
  const [autos, setAutos] = useState<Auto[]>([]);
  const [mappen, setMappen] = useState<string[]>([]);
  const [map, setMap] = useState<string | null>(null);
  const [nieuwKenteken, setNieuwKenteken] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [bestanden, setBestanden] = useState<{ url: string; pathname: string }[]>([]);
  const [laden, setLaden] = useState(false);
  const [verkocht, setVerkocht] = useState(false);
  const [vorige, setVorige] = useState<{ auto: Auto; fotos: string[] } | null>(null);
  const [opslaan, setOpslaan] = useState(false);
  const bezigRef = useRef(false);
  const mapRef = useRef(map);
  mapRef.current = map;

  // De auto die bij de open map hoort (alleen dan kan "Op website zetten").
  const auto = map ? autos.find((a) => mapVan(a) === map) ?? null : null;

  const laadMappen = () =>
    fetch("/api/admin/dealerfotos")
      .then((r) => (r.ok ? r.json() : { mappen: [] }))
      .then((d: { mappen: string[] }) => setMappen(d.mappen ?? []))
      .catch(() => {});

  useEffect(() => {
    fetch("/api/admin/autos")
      .then((r) => (r.ok ? r.json() : []))
      .then((d: Auto[]) => setAutos(d.filter((a) => a.fotos?.length)))
      .catch(() => {});
    laadMappen();
    // Terugkomen = verder waar je was.
    const laatste = localStorage.getItem(LAATSTE_MAP);
    if (laatste) setMap(laatste);
  }, []);

  // Map openen: wat al in Blob staat terughalen; alleen wat nog niet klaar is gaat in de wachtrij.
  useEffect(() => {
    if (!map) return;
    localStorage.setItem(LAATSTE_MAP, map);
    setLaden(true);
    setItems([]);
    fetch(`/api/admin/dealerfotos?map=${encodeURIComponent(map)}`)
      .then((r) => (r.ok ? r.json() : { bestanden: [] }))
      .then((d: { bestanden: { url: string; pathname: string }[] }) => setBestanden(d.bestanden ?? []))
      .catch(() => setBestanden([]))
      .finally(() => setLaden(false));
  }, [map]);

  // Items opbouwen zodra bestanden én voorraad bekend zijn.
  useEffect(() => {
    if (!map || laden) return;
    const per = { origineel: new Map<string, string>(), studio: new Map<string, string>(), kader: new Map<string, string>(), overslaan: new Map<string, string>() };
    for (const b of bestanden) {
      const m = b.pathname.match(/\/(origineel|studio|kader|overslaan)\/([uv]\d+)/);
      if (m) per[m[1] as keyof typeof per].set(m[2], b.url);
    }
    const uit = (k: string): Partial<Item> => {
      const modus: Modus | undefined = per.studio.has(k) ? "studio" : per.kader.has(k) ? "kader" : undefined;
      return {
        studio: modus && per[modus].get(k),
        modus,
        markering: per.overslaan.get(k),
        status: modus ? "klaar" : per.overslaan.has(k) ? "overgeslagen" : "wacht",
      };
    };
    const voorraad: Item[] = (auto?.fotos ?? []).map((url, i) => ({
      sleutel: `v${i}`,
      naam: `${map}-${i + 1}`,
      bron: url,
      status: "wacht",
      ...uit(`v${i}`),
    }));
    const eigen: Item[] = [...per.origineel.entries()]
      .sort(([a], [b]) => Number(a.slice(1)) - Number(b.slice(1)))
      .map(([k, url], n) => ({ sleutel: k, naam: `${map}-upload-${n + 1}`, bron: url, status: "wacht", ...uit(k) }));
    setItems([...voorraad, ...eigen]);
    // Alleen bij het openen van een map/voorraad; latere wijzigingen lopen via setItems.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bestanden, laden, auto?.id]);

  const werkBij = (sleutel: string, p: Partial<Item>) =>
    setItems((l) => l.map((i) => (i.sleutel === sleutel ? { ...i, ...p } : i)));

  // Wachtrij: één foto tegelijk; het resultaat gaat direct de map in, dus weggaan kost niets.
  useEffect(() => {
    const volgende = items.find((i) => i.status === "wacht" && i.bron);
    if (!volgende || bezigRef.current || !map) return;
    bezigRef.current = true;
    const dezeMap = map;
    werkBij(volgende.sleutel, { status: "bezig" });
    (async () => {
      try {
        const bron = await fetch(volgende.bron!).then((r) => {
          if (!r.ok) throw new Error("Foto kon niet geladen worden");
          return r.blob();
        });
        const soort = volgende.forceer ? null : await soortVan(bron);
        const modus: Modus = volgende.forceer ?? (soort === "studio" ? "studio" : "kader");
        let uitvoer: Blob;
        if (modus === "studio") {
          const removeBg = await laadRemoveBg();
          const vrijstaand = await removeBg(await verklein(bron), { model: "isnet_fp16", output: { format: "image/png" } });
          uitvoer = await studioFoto(vrijstaand);
        } else {
          uitvoer = await kaderFoto(bron, soort === "overig");
        }
        const studio = await bewaar(dezeMap, modus, volgende.sleutel, uitvoer);
        if (mapRef.current === dezeMap) werkBij(volgende.sleutel, { studio, modus, forceer: undefined, status: "klaar" });
      } catch (e) {
        if (mapRef.current === dezeMap) werkBij(volgende.sleutel, { status: "fout", fout: e instanceof Error ? e.message : "Mislukt" });
      } finally {
        bezigRef.current = false;
        setItems((l) => [...l]); // volgende oppakken
      }
    })();
  }, [items, map]);

  const openMap = (m: string) => {
    if (!m || m === map) return;
    setVorige(null);
    setMap(m);
    setMappen((l) => (l.includes(m) ? l : [...l, m].sort()));
  };

  const uploaden = async (files: File[]) => {
    if (!map) return;
    const dezeMap = map;
    const nieuw = files.map((f, n) => ({ sleutel: `u${Date.now() + n}`, naam: f.name.replace(/\.[^.]+$/, ""), status: "upload" as const }));
    setItems((l) => [...l, ...nieuw]);
    // Eerst het origineel veiligstellen in de map — dan is niets kwijt als je wegklikt.
    await Promise.all(
      files.map(async (f, n) => {
        const k = nieuw[n].sleutel;
        try {
          const bron = await bewaar(dezeMap, "origineel", k, await verklein(f));
          if (mapRef.current === dezeMap) werkBij(k, { bron, status: "wacht" });
        } catch (e) {
          if (mapRef.current === dezeMap) werkBij(k, { status: "fout", fout: e instanceof Error ? e.message : "Upload mislukt" });
        }
      })
    );
  };

  /** ✕: eigen upload → echt verwijderen. Voorraadfoto → overslaan (origineel blijft op de site). */
  const haalWeg = async (i: Item) => {
    if (!map) return;
    if (i.sleutel.startsWith("u")) {
      if (!(await vraag({ titel: "Foto verwijderen?", tekst: "Origineel en studiofoto worden uit deze map verwijderd.", gevaar: true }))) return;
      setItems((l) => l.filter((x) => x.sleutel !== i.sleutel));
      await verwijder([i.bron, i.studio].filter(Boolean) as string[]);
      return;
    }
    // Staat de studioversie al op de site? Dan niet weggooien, anders breekt de advertentie.
    const opSite = !!i.studio && auto?.fotos.includes(i.studio);
    werkBij(i.sleutel, { status: "overgeslagen", studio: opSite ? i.studio : undefined });
    if (i.studio && !opSite) await verwijder([i.studio]);
    const markering = await bewaar(map, "overslaan", i.sleutel, await leegPng()).catch(() => undefined);
    werkBij(i.sleutel, { markering });
  };

  /** Opnieuw maken in een gekozen modus (studio ↔ bijsnijden, of fout opnieuw proberen). */
  const maakOpnieuw = async (i: Item, modus: Modus) => {
    const opSite = !!i.studio && auto?.fotos.includes(i.studio);
    werkBij(i.sleutel, { status: "wacht", forceer: modus, studio: undefined, modus: undefined, fout: undefined });
    if (i.studio && !opSite) await verwijder([i.studio]);
  };

  /** Alles in de map opnieuw met de huidige instellingen — oude studiofoto's gelijktrekken. */
  const allesOpnieuw = async () => {
    const ok = await vraag({
      titel: "Alle foto's in deze map opnieuw maken?",
      tekst: "Handig als oudere studiofoto's er net anders uitzien. Interieur/boekjes blijven bijgesneden, de rest gaat opnieuw de studio in.",
      bevestig: "Opnieuw maken",
    });
    if (!ok) return;
    for (const i of items) if (i.status === "klaar" || i.status === "fout") await maakOpnieuw(i, i.modus ?? "studio");
  };

  const tochBewerken = async (i: Item) => {
    werkBij(i.sleutel, { status: "wacht", markering: undefined });
    if (i.markering) await verwijder([i.markering]);
  };

  const klaar = items.filter((i) => i.status === "klaar" && i.studio);
  const nogBezig = items.some((i) => i.status === "wacht" || i.status === "bezig" || i.status === "upload");

  const studioBlob = async (i: Item) => {
    const b = await fetch(i.studio!).then((r) => r.blob());
    return verkocht ? metBand(b) : b;
  };
  const opslaanAls = (b: Blob, naam: string) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(b);
    a.download = naam;
    a.click();
  };
  const downloadAlles = async () => {
    const zip = new JSZip();
    for (const i of klaar) zip.file(`${i.naam}-studio.jpg`, await studioBlob(i));
    opslaanAls(await zip.generateAsync({ type: "blob" }), `dealerfotos-${map}.zip`);
  };

  /** Studiofoto's staan al in Blob: alleen de fotolijst van de auto omzetten. Overgeslagen = origineel. */
  const zetOpWebsite = async () => {
    if (!auto || opslaan) return;
    const nieuw = auto.fotos.map((u, i) => {
      const it = items.find((x) => x.sleutel === `v${i}`);
      return it?.status === "klaar" && it.studio ? it.studio : u;
    });
    const aantal = nieuw.filter((u, i) => u !== auto.fotos[i]).length;
    if (!aantal) return void melden({ titel: "Er staat al niets nieuws klaar voor de website" });
    const ok = await vraag({
      titel: `${aantal} studiofoto's op de website zetten?`,
      tekst: `De foto's van de ${auto.merk} ${auto.model} worden vervangen. Overgeslagen foto's (bv. interieur) blijven het origineel. Je kunt dit direct daarna ongedaan maken.`,
      bevestig: "Op website zetten",
    });
    if (!ok) return;
    setOpslaan(true);
    try {
      await bewaarFotos(auto, nieuw);
      setVorige({ auto, fotos: auto.fotos });
      await melden({ titel: "Staat op de website", tekst: "De website ververst binnen een minuut." });
    } catch (e) {
      await melden({ titel: "Niet gelukt", tekst: e instanceof Error ? e.message : "Onbekende fout" });
    } finally {
      setOpslaan(false);
    }
  };

  const bewaarFotos = async (a: Auto, fotos: string[]) => {
    const res = await fetch(`/api/admin/autos/${a.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fotos }),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `Opslaan mislukt (${res.status})`);
    setAutos((l) => l.map((x) => (x.id === a.id ? { ...a, fotos } : x)));
  };

  const ongedaan = async () => {
    if (!vorige) return;
    try {
      await bewaarFotos(vorige.auto, vorige.fotos);
      setVorige(null);
      await melden({ titel: "Originele foto's staan weer op de website" });
    } catch (e) {
      await melden({ titel: "Niet gelukt", tekst: e instanceof Error ? e.message : "Onbekende fout" });
    }
  };

  const knop = { borderRadius: "var(--radius-control, 10px)", fontFamily: "var(--font-inter)" } as const;
  const veld = { ...knop, border: "1px solid rgba(0,19,55,0.15)", backgroundColor: "#fafbfc", color: "#001337" } as const;
  const voorraadZonderMap = autos.filter((a) => !mappen.includes(mapVan(a)));

  return (
    <div className="px-4 md:px-8 py-5 flex flex-col gap-5">
      {/* Map kiezen of aanmaken */}
      <div
        className="flex flex-wrap items-center gap-3 p-4"
        style={{ backgroundColor: "#ffffff", border: "1px solid rgba(0,19,55,0.07)", borderRadius: "var(--radius-card, 14px)" }}
      >
        <FolderOpen size={16} style={{ color: "#001337" }} />
        {/* Afgeronde huisstijl-keuzelijst: een native <select> is open niet af te ronden. */}
        <div className="w-full sm:w-[320px]">
          <Dropdown
            value={map ?? ""}
            onChange={openMap}
            placeholder="Kies een map (kenteken)…"
            className="px-3 py-2.5 text-[13px]"
            options={[
              ...mappen.map((m) => {
                const a = autos.find((x) => mapVan(x) === m);
                return { value: m, label: a ? `${m} — ${a.merk} ${a.model}` : m };
              }),
              ...voorraadZonderMap.map((a) => ({ value: mapVan(a), label: `+ ${mapVan(a)} — ${a.merk} ${a.model} (nieuwe map)` })),
            ]}
          />
        </div>
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const k = schoonKenteken(nieuwKenteken);
            if (k.length < 4) return void melden({ titel: "Vul een geldig kenteken in" });
            openMap(k);
            setNieuwKenteken("");
          }}
        >
          <input
            value={nieuwKenteken}
            onChange={(e) => setNieuwKenteken(e.target.value)}
            placeholder="Nieuw kenteken, bv. AB-123-C"
            className="px-3 py-2.5 text-[13px] w-[210px] uppercase"
            style={veld}
          />
          <button type="submit" className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-[13px] font-semibold" style={{ ...knop, border: "1px solid #001337", color: "#001337" }}>
            <FolderPlus size={14} /> Nieuwe map
          </button>
        </form>
      </div>

      {map && (
        <div
          className="flex flex-wrap items-center gap-3 p-4"
          style={{ backgroundColor: "#ffffff", border: "1px solid rgba(0,19,55,0.07)", borderRadius: "var(--radius-card, 14px)" }}
        >
          <p className="text-[15px] font-bold" style={{ color: "#001337", fontFamily: "var(--font-inter)" }}>
            {map}
            {auto && <span className="font-normal" style={{ color: "rgba(0,19,55,0.55)" }}> · {auto.merk} {auto.model}</span>}
          </p>
          <label className="inline-flex items-center gap-1.5 px-4 py-2.5 text-[13px] font-semibold cursor-pointer" style={{ ...knop, backgroundColor: "#001337", color: "#ffffff" }}>
            <Upload size={14} /> Foto&apos;s uploaden
            <input
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                uploaden(Array.from(e.target.files ?? []));
                e.target.value = "";
              }}
            />
          </label>
          <label className="inline-flex items-center gap-2 text-[13px] font-semibold cursor-pointer" style={{ color: "#001337", fontFamily: "var(--font-inter)" }}>
            <input type="checkbox" checked={verkocht} onChange={(e) => setVerkocht(e.target.checked)} />
            VERKOCHT-band bij downloaden
          </label>
          <div className="flex-1" />
          <button
            type="button"
            disabled={!klaar.length || nogBezig}
            onClick={allesOpnieuw}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-[13px] font-semibold disabled:opacity-40"
            style={{ ...knop, border: "1px solid rgba(0,19,55,0.15)", color: "#001337" }}
          >
            <RefreshCw size={14} /> Alles opnieuw
          </button>
          <button
            type="button"
            disabled={!klaar.length}
            onClick={downloadAlles}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-[13px] font-semibold disabled:opacity-40"
            style={{ ...knop, backgroundColor: "#001337", color: "#ffffff" }}
          >
            <Download size={14} /> Alles downloaden ({klaar.length})
          </button>
          {auto && (
            <button
              type="button"
              disabled={!klaar.length || nogBezig || opslaan}
              onClick={zetOpWebsite}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-[13px] font-semibold disabled:opacity-40"
              style={{ ...knop, backgroundColor: "#15803d", color: "#ffffff" }}
            >
              {opslaan ? <Loader2 size={14} className="animate-spin" /> : <Globe size={14} />} Op website zetten
            </button>
          )}
        </div>
      )}

      {map && (
        <p className="text-xs -mt-2 px-1" style={{ color: "rgba(0,19,55,0.55)", fontFamily: "var(--font-inter)" }}>
          Alles wordt direct in deze map bewaard — je kunt gerust weggaan, de rest gaat verder als je terugkomt.
          {" Buitenfoto's gaan automatisch de studio in; interieur, boekjes en details worden herkend en alleen bijgesneden naar hetzelfde formaat. Klopt de keuze niet, klik dan onder de foto op \"Toch in studio\" of \"Alleen bijsnijden\"."}
          {auto && " Met ✕ houd je het origineel op de website."}
        </p>
      )}
      {vorige && (
        <div
          className="flex flex-wrap items-center gap-3 px-4 py-3 text-[13px]"
          style={{ backgroundColor: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: "var(--radius-control, 10px)", color: "#15803d", fontFamily: "var(--font-inter)" }}
        >
          Studiofoto&apos;s van de {vorige.auto.merk} {vorige.auto.model} staan op de website.
          <button type="button" onClick={ongedaan} className="inline-flex items-center gap-1.5 font-semibold underline">
            <Undo2 size={13} /> Ongedaan maken
          </button>
        </div>
      )}

      {!map || (!laden && items.length === 0) ? (
        <div
          className="flex flex-col items-center justify-center gap-2 py-16 text-center"
          style={{ border: "1.5px dashed rgba(0,19,55,0.15)", borderRadius: "var(--radius-card, 14px)", color: "rgba(0,19,55,0.45)", fontFamily: "var(--font-inter)" }}
        >
          <ImagePlus size={28} />
          <p className="text-sm font-semibold" style={{ color: "#001337" }}>
            {map ? "Deze map is nog leeg — upload foto's" : "Kies een map of maak een nieuwe aan met het kenteken"}
          </p>
          <p className="text-xs max-w-sm">
            Elke foto wordt vrijstaand gemaakt en in een witte studio gezet — altijd 1080×1350 (4:5), auto op dezelfde plek.
            De eerste keer laadt het model even (±40 MB).
          </p>
        </div>
      ) : laden ? (
        <div className="flex items-center gap-2 py-10 justify-center text-sm" style={{ color: "rgba(0,19,55,0.5)" }}>
          <Loader2 size={16} className="animate-spin" /> Map openen…
        </div>
      ) : (
        <div className="grid gap-4 grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
          {items.map((i) => {
            const toon = i.studio ?? (i.status === "overgeslagen" ? i.bron : undefined);
            return (
              <div
                key={i.sleutel}
                style={{ backgroundColor: "#ffffff", border: "1px solid rgba(0,19,55,0.07)", borderRadius: "var(--radius-card, 14px)", overflow: "hidden", opacity: i.status === "overgeslagen" ? 0.55 : 1 }}
              >
                <div className="relative flex items-center justify-center overflow-hidden" style={{ aspectRatio: "4 / 5", backgroundColor: "#f1f2f4" }}>
                  {toon ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={toon} alt={i.naam} className="w-full h-full object-cover" />
                  ) : i.status === "fout" ? (
                    <div className="flex flex-col items-center gap-1 px-3 text-center text-xs" style={{ color: "#b91c1c" }}>
                      <AlertTriangle size={18} /> {i.fout}
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-1 text-xs" style={{ color: "rgba(0,19,55,0.5)" }}>
                      <Loader2 size={18} className={i.status === "wacht" ? "" : "animate-spin"} />
                      {i.status === "upload" ? "Uploaden…" : i.status === "bezig" ? "Bezig…" : "In de wachtrij"}
                    </div>
                  )}
                  {verkocht && i.studio && (
                    <div
                      className="absolute left-[-20%] right-[-20%] text-center font-bold text-white pointer-events-none"
                      style={{ top: "11%", transform: "rotate(-15deg)", backgroundColor: "#001337", fontFamily: "Georgia, serif", fontSize: "clamp(14px, 3vw, 26px)", padding: "4px 0" }}
                    >
                      VERKOCHT
                    </div>
                  )}
                  {i.status === "klaar" && i.modus && (
                    <span
                      className="absolute top-2 left-2 px-2 py-0.5 text-[10px] font-semibold"
                      style={{ borderRadius: 999, backgroundColor: i.modus === "studio" ? "#001337" : "#ffffff", color: i.modus === "studio" ? "#ffffff" : "#001337", border: "1px solid rgba(0,19,55,0.2)", fontFamily: "var(--font-inter)" }}
                    >
                      {i.modus === "studio" ? "Studio" : "Interieur/overig — bijgesneden"}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-[12px] truncate" style={{ color: "#001337", fontFamily: "var(--font-inter)" }}>
                      {i.status === "overgeslagen" ? "Origineel (overgeslagen)" : i.naam}
                    </p>
                    {(i.status === "klaar" || i.status === "fout") && (
                      <button
                        type="button"
                        onClick={() => maakOpnieuw(i, i.status === "fout" ? i.modus ?? "studio" : i.modus === "studio" ? "kader" : "studio")}
                        className="text-[11px] font-semibold underline"
                        style={{ color: "rgba(0,19,55,0.6)" }}
                      >
                        {i.status === "fout" ? "Opnieuw proberen" : i.modus === "studio" ? "Alleen bijsnijden" : "Toch in studio"}
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    {i.status === "overgeslagen" ? (
                      <button type="button" onClick={() => tochBewerken(i)} className="text-[11px] font-semibold underline" style={{ color: "#001337" }}>
                        Toch bewerken
                      </button>
                    ) : (
                      <>
                        {i.studio && (
                          <button
                            type="button"
                            onClick={async () => opslaanAls(await studioBlob(i), `${i.naam}-studio.jpg`)}
                            aria-label="Download"
                            className="inline-flex items-center justify-center"
                            style={{ width: 32, height: 32, backgroundColor: "#001337", color: "#ffffff" }}
                          >
                            <Download size={14} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => haalWeg(i)}
                          aria-label={i.sleutel.startsWith("u") ? "Verwijderen" : "Overslaan (origineel houden)"}
                          title={i.sleutel.startsWith("u") ? "Verwijderen" : "Overslaan — origineel houden"}
                          className="inline-flex items-center justify-center"
                          style={{ width: 32, height: 32, border: "1px solid rgba(0,19,55,0.15)", color: "#001337" }}
                        >
                          <X size={14} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
