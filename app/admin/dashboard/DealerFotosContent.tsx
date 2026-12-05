"use client";

import { useEffect, useRef, useState } from "react";
import JSZip from "jszip";
import { Upload, Download, Trash2, Loader2, AlertTriangle, ImagePlus, Globe, Undo2, X } from "lucide-react";
import { useDialoog } from "./Dialoog";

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
const MAX_INVOER = 1600; // kleiner = sneller vrijstaand maken; uitvoer is toch 1080 breed

/** Verkleint de invoer zodat het model en de randdetectie snel blijven. */
async function verklein(bron: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(bron);
  const s = Math.min(1, MAX_INVOER / Math.max(bmp.width, bmp.height));
  const c = new OffscreenCanvas(Math.round(bmp.width * s), Math.round(bmp.height * s));
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return c.convertToBlob({ type: "image/png" });
}

/** Bouwt de studiofoto rond een vrijstaande auto (PNG met transparantie). */
async function studioFoto(vrijstaand: Blob, verkocht: boolean): Promise<Blob> {
  const img = await createImageBitmap(vrijstaand);

  // Strakke kader rond de auto zelf, zodat elke foto op dezelfde schaal staat.
  const t = new OffscreenCanvas(img.width, img.height).getContext("2d")!;
  t.drawImage(img, 0, 0);
  const px = t.getImageData(0, 0, img.width, img.height).data;
  let x0 = img.width, y0 = img.height, x1 = -1, y1 = -1;
  for (let y = 0; y < img.height; y++)
    for (let x = 0; x < img.width; x++)
      if (px[(y * img.width + x) * 4 + 3] > 24) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) throw new Error("Geen auto gevonden op deze foto");
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const s = Math.min((0.88 * W) / bw, (0.42 * H) / bh);
  const w = bw * s, h = bh * s, x = (W - w) / 2, y = VLOER - h;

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
  rc.drawImage(img, x0, y0, bw, bh, x, y, w, h);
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

  g.drawImage(img, x0, y0, bw, bh, x, y, w, h);

  if (verkocht) {
    // Navy schuine band, zoals de bestaande VERKOCHT-posts.
    g.save();
    g.translate(W / 2, 0.17 * H);
    g.rotate(-0.27);
    g.fillStyle = "#001337";
    g.fillRect(-W, -90, 2 * W, 180);
    g.fillStyle = "#ffffff";
    g.font = "700 140px Georgia, 'Times New Roman', serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("VERKOCHT", 0, 8);
    g.restore();
  }
  return c.convertToBlob({ type: "image/jpeg", quality: 0.92 });
}

type Item = {
  id: number;
  naam: string;
  bron: Blob | string; // upload of voorraad-URL
  index?: number; // plek in auto.fotos (alleen bij een voorraadauto)
  vrijstaand?: Blob;
  uitvoer?: string; // object-URL van de studiofoto
  status: "wacht" | "bezig" | "klaar" | "fout";
  fout?: string;
};

type Auto = { id: number; merk: string; model: string; kenteken?: string; verkocht: boolean; fotos: string[] };

let volgnummer = 0;

export default function DealerFotosContent() {
  const { vraag, melden } = useDialoog();
  const [items, setItems] = useState<Item[]>([]);
  const [verkocht, setVerkocht] = useState(false);
  const [autos, setAutos] = useState<Auto[]>([]);
  const [gekozen, setGekozen] = useState<Auto | null>(null);
  const [vorige, setVorige] = useState<{ auto: Auto; fotos: string[] } | null>(null);
  const [opslaan, setOpslaan] = useState(false);
  const bezigRef = useRef(false);
  const verkochtRef = useRef(verkocht);
  verkochtRef.current = verkocht;

  useEffect(() => {
    fetch("/api/admin/autos")
      .then((r) => (r.ok ? r.json() : []))
      .then((d: Auto[]) => setAutos(d.filter((a) => a.fotos?.length)))
      .catch(() => {});
  }, []);

  const werkBij = (id: number, p: Partial<Item>) =>
    setItems((l) => l.map((i) => (i.id === id ? { ...i, ...p } : i)));

  // Wachtrij: één foto tegelijk, anders loopt de browser vast.
  useEffect(() => {
    const volgende = items.find((i) => i.status === "wacht");
    if (!volgende || bezigRef.current) return;
    bezigRef.current = true;
    werkBij(volgende.id, { status: "bezig" });
    (async () => {
      try {
        const bron =
          typeof volgende.bron === "string"
            ? await fetch(volgende.bron).then((r) => {
                if (!r.ok) throw new Error("Foto kon niet geladen worden");
                return r.blob();
              })
            : volgende.bron;
        const removeBg = await laadRemoveBg();
        const vrijstaand = await removeBg(await verklein(bron), {
          model: "isnet_fp16",
          output: { format: "image/png" },
        });
        const uit = await studioFoto(vrijstaand, verkochtRef.current);
        werkBij(volgende.id, { vrijstaand, uitvoer: URL.createObjectURL(uit), status: "klaar" });
      } catch (e) {
        werkBij(volgende.id, { status: "fout", fout: e instanceof Error ? e.message : "Mislukt" });
      } finally {
        bezigRef.current = false;
        setItems((l) => [...l]); // volgende uit de wachtrij oppakken
      }
    })();
  }, [items]);

  // VERKOCHT aan/uit: opnieuw opbouwen uit de bewaarde uitsnede, zonder model.
  useEffect(() => {
    let weg = false;
    (async () => {
      for (const i of items) {
        if (!i.vrijstaand || i.status !== "klaar") continue;
        const uit = await studioFoto(i.vrijstaand, verkocht);
        if (weg) return;
        werkBij(i.id, { uitvoer: URL.createObjectURL(uit) });
      }
    })();
    return () => {
      weg = true;
    };
    // Alleen reageren op de schakelaar, niet op elke wachtrij-update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verkocht]);

  const voegToe = (bronnen: { naam: string; bron: Blob | string; index?: number }[]) =>
    setItems((l) => [...l, ...bronnen.map((b) => ({ ...b, id: ++volgnummer, status: "wacht" as const }))]);

  const kiesAuto = (id: string) => {
    const a = autos.find((x) => String(x.id) === id);
    if (!a) return;
    // Eén auto tegelijk: anders is niet duidelijk welke foto's bij welke advertentie horen.
    setItems([]);
    setGekozen(a);
    const naam = `${a.merk}-${a.model}`.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    voegToe(a.fotos.map((url, n) => ({ naam: `${naam}-${n + 1}`, bron: url, index: n })));
  };

  const wis = () => {
    setItems([]);
    setGekozen(null);
  };

  const klaar = items.filter((i) => i.status === "klaar" && i.uitvoer);
  const nogBezig = items.some((i) => i.status === "wacht" || i.status === "bezig");

  /** Studiofoto's naar Blob en de fotolijst van de auto vervangen. Weggehaalde foto's houden hun origineel. */
  const zetOpWebsite = async () => {
    if (!gekozen || opslaan) return;
    const omTeZetten = klaar.filter((i) => i.index != null);
    const ok = await vraag({
      titel: `${omTeZetten.length} studiofoto's op de website zetten?`,
      tekst: `De foto's van de ${gekozen.merk} ${gekozen.model} worden vervangen. Foto's die je hebt weggehaald (bv. interieur) blijven het origineel. Je kunt dit direct daarna ongedaan maken.`,
      bevestig: "Op website zetten",
    });
    if (!ok) return;
    setOpslaan(true);
    try {
      const { upload } = await import("@vercel/blob/client");
      const map = (gekozen.kenteken ?? "").replace(/-/g, "").toUpperCase() || `auto-${gekozen.id}`;
      const nieuw = [...gekozen.fotos];
      await Promise.all(
        omTeZetten.map(async (i) => {
          const bestand = await fetch(i.uitvoer!).then((r) => r.blob());
          const pad = `autos/${map}/studio-${String(i.index! + 1).padStart(2, "0")}.jpg`;
          const blob = await upload(pad, bestand, { access: "public", handleUploadUrl: "/api/admin/upload-photos" });
          nieuw[i.index!] = blob.url;
        })
      );
      await bewaarFotos(gekozen, nieuw);
      setVorige({ auto: gekozen, fotos: gekozen.fotos });
      await melden({ titel: "Staat op de website", tekst: "De website ververst binnen een minuut." });
    } catch (e) {
      await melden({ titel: "Niet gelukt", tekst: e instanceof Error ? e.message : "Onbekende fout" });
    } finally {
      setOpslaan(false);
    }
  };

  const bewaarFotos = async (auto: Auto, fotos: string[]) => {
    const res = await fetch(`/api/admin/autos/${auto.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fotos }),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `Opslaan mislukt (${res.status})`);
    const bijgewerkt = { ...auto, fotos };
    setAutos((l) => l.map((a) => (a.id === auto.id ? bijgewerkt : a)));
    setGekozen((g) => (g?.id === auto.id ? bijgewerkt : g));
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

  const downloadAlles = async () => {
    const zip = new JSZip();
    for (const i of klaar) zip.file(`${i.naam}-studio.jpg`, (await fetch(i.uitvoer!).then((r) => r.blob())) as Blob);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(await zip.generateAsync({ type: "blob" }));
    a.download = "dealerfotos.zip";
    a.click();
  };

  const knop = {
    borderRadius: "var(--radius-control, 10px)",
    fontFamily: "var(--font-inter)",
  } as const;

  return (
    <div className="px-4 md:px-8 py-5 flex flex-col gap-5">
      {/* Bediening */}
      <div
        className="flex flex-wrap items-center gap-3 p-4"
        style={{ backgroundColor: "#ffffff", border: "1px solid rgba(0,19,55,0.07)", borderRadius: "var(--radius-card, 14px)" }}
      >
        <label
          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-[13px] font-semibold cursor-pointer"
          style={{ ...knop, backgroundColor: "#001337", color: "#ffffff" }}
        >
          <Upload size={14} /> Foto&apos;s uploaden
          <input
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              voegToe(files.map((f) => ({ naam: f.name.replace(/\.[^.]+$/, ""), bron: f })));
              e.target.value = "";
            }}
          />
        </label>

        <select
          value=""
          onChange={(e) => kiesAuto(e.target.value)}
          className="px-3 py-2.5 text-[13px]"
          style={{ ...knop, border: "1px solid rgba(0,19,55,0.15)", backgroundColor: "#fafbfc", color: "#001337" }}
        >
          <option value="">Of kies een auto uit de voorraad…</option>
          {autos.map((a) => (
            <option key={a.id} value={a.id}>
              {a.merk} {a.model} — {a.fotos.length} foto&apos;s{a.verkocht ? " (verkocht)" : ""}
            </option>
          ))}
        </select>

        <label className="inline-flex items-center gap-2 text-[13px] font-semibold cursor-pointer" style={{ color: "#001337", fontFamily: "var(--font-inter)" }}>
          <input type="checkbox" checked={verkocht} onChange={(e) => setVerkocht(e.target.checked)} />
          VERKOCHT-band
        </label>

        <div className="flex-1" />

        {items.length > 0 && (
          <button
            type="button"
            onClick={wis}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-[13px] font-semibold"
            style={{ ...knop, border: "1px solid rgba(0,19,55,0.15)", color: "#001337" }}
          >
            <Trash2 size={14} /> Wissen
          </button>
        )}
        <button
          type="button"
          disabled={!klaar.length || nogBezig}
          onClick={downloadAlles}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-[13px] font-semibold disabled:opacity-40"
          style={{ ...knop, backgroundColor: "#001337", color: "#ffffff" }}
        >
          <Download size={14} /> Alles downloaden ({klaar.length})
        </button>
        {gekozen && (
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

      {gekozen && items.length > 0 && (
        <p className="text-xs -mt-2 px-1" style={{ color: "rgba(0,19,55,0.55)", fontFamily: "var(--font-inter)" }}>
          {gekozen.merk} {gekozen.model}: haal met het kruisje de foto&apos;s weg die je níet in de studio wilt (bv. interieur) — die blijven op de website zoals ze zijn.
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

      {items.length === 0 ? (
        <div
          className="flex flex-col items-center justify-center gap-2 py-16 text-center"
          style={{ border: "1.5px dashed rgba(0,19,55,0.15)", borderRadius: "var(--radius-card, 14px)", color: "rgba(0,19,55,0.45)", fontFamily: "var(--font-inter)" }}
        >
          <ImagePlus size={28} />
          <p className="text-sm font-semibold" style={{ color: "#001337" }}>Upload foto&apos;s of kies een auto</p>
          <p className="text-xs max-w-sm">
            Elke foto wordt vrijstaand gemaakt en in een witte studio gezet — altijd 1080×1350 (4:5), auto op dezelfde plek.
            De eerste keer laadt het model even (±40 MB).
          </p>
        </div>
      ) : (
        <div className="grid gap-4 grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
          {items.map((i) => (
            <div
              key={i.id}
              style={{ backgroundColor: "#ffffff", border: "1px solid rgba(0,19,55,0.07)", borderRadius: "var(--radius-card, 14px)", overflow: "hidden" }}
            >
              <div className="relative flex items-center justify-center" style={{ aspectRatio: "4 / 5", backgroundColor: "#f1f2f4" }}>
                {i.uitvoer ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={i.uitvoer} alt={i.naam} className="w-full h-full object-cover" />
                ) : i.status === "fout" ? (
                  <div className="flex flex-col items-center gap-1 px-3 text-center text-xs" style={{ color: "#b91c1c" }}>
                    <AlertTriangle size={18} /> {i.fout}
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-1 text-xs" style={{ color: "rgba(0,19,55,0.5)" }}>
                    <Loader2 size={18} className={i.status === "bezig" ? "animate-spin" : ""} />
                    {i.status === "bezig" ? "Bezig…" : "In de wachtrij"}
                  </div>
                )}
              </div>
              <div className="flex items-center justify-between gap-2 px-3 py-2">
                <p className="text-[12px] truncate" style={{ color: "#001337", fontFamily: "var(--font-inter)" }}>{i.naam}</p>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                {i.uitvoer && (
                  <a
                    href={i.uitvoer}
                    download={`${i.naam}-studio.jpg`}
                    aria-label="Download"
                    className="inline-flex items-center justify-center flex-shrink-0"
                    style={{ width: 32, height: 32, borderRadius: "var(--radius-control, 10px)", backgroundColor: "#001337", color: "#ffffff" }}
                  >
                    <Download size={14} />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setItems((l) => l.filter((x) => x.id !== i.id))}
                  aria-label="Weghalen (origineel houden)"
                  title="Weghalen — origineel houden"
                  className="inline-flex items-center justify-center"
                  style={{ width: 32, height: 32, border: "1px solid rgba(0,19,55,0.15)", color: "#001337" }}
                >
                  <X size={14} />
                </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
