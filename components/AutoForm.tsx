"use client";

import { verkleinFoto } from "@/lib/foto-verkleinen";
import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { X, Plus, ArrowLeft, Search, Upload, Sparkles, ImagePlus } from "lucide-react";
import type { Auto } from "@/lib/autos";
import { zonderBtw, metBtw } from "@/lib/prijs";
import { isBedrijfswagen, normaliseerBodytype } from "@/lib/voertuig";
import { useAiTaak } from "@/app/admin/dashboard/AiTaken";
import { useDialoog } from "@/app/admin/dashboard/Dialoog";
import Dropdown from "@/app/admin/dashboard/Dropdown";

type Optie = { categorie: string; items: string[] };

/** Wat de AI oplevert, met het kenteken erbij zodat we weten bij welke auto het hoort. */
type AiTekst = {
  kenteken: string;
  omschrijving: string;
  versie: string;
  transmissie: string;
  opties: Optie[];
};

/** Kentekens vergelijken zonder gedoe over streepjes, spaties en hoofdletters. */
const kentekenSleutel = (k: string) => k.replace(/[^a-z0-9]/gi, "").toUpperCase();

// Eén foto is óf een bestaande (al opgeslagen) URL, óf een nieuw te uploaden bestand.
// Zo kun je bij het bewerken bestaande foto's behouden, verwijderen en herschikken,
// terwijl nieuwe foto's pas bij opslaan naar Vercel Blob gaan.
type FotoItem =
  | { kind: "bestaand"; url: string }
  | { kind: "nieuw"; file: File; preview: string };

type FormState = {
  kenteken: string;
  vin: string;
  merk: string;
  model: string;
  versie: string;
  bouwjaar: string;
  bodytype: string;
  prijs: string;
  /** Staat de switch op "excl. btw"? Dan is het veld hierboven het bedrag zonder btw. */
  prijsExclBtw: boolean;
  km: string;
  brandstof: string;
  transmissie: string;
  vermogen: string;
  kleur: string;
  apk: string;
  btw: string;
  bekleding: string;
  kleurExterieur: string;
  omschrijving: string;
  verkocht: boolean;
  gereserveerd: boolean;
  verborgen: boolean;
  demo: boolean;
  cilinderinhoud: string;
  aantalDeuren: string;
  aantalCilinders: string;
  // ── Advertentie-details ──
  // Allemaal optioneel; de website laat een blok weg zodra het veld leeg is. Zie het
  // Auto-type in lib/autos.ts en de sectie "Advertentie-details" onderaan dit formulier.
  video: string;
  onderhoudshistorie: string;
  nap: string;
  garantie: string;
  bijzonderheden: string;
  // Alleen gevraagd bij een bedrijfswagen (de sub-sectie verschijnt dan).
  laadruimte: string;
  laadvermogen: string;
  trekgewicht: string;
  euroklasse: string;
  /** Staat standaard aan; uit betekent "deze auto niet als lease aanbieden". */
  leaseMogelijk: boolean;
};

const STANDAARD_CATEGORIEEN = ["Exterieur", "Interieur", "Technologie", "Aandrijving"];

const CARROSSERIEEN = [
  "Hatchback", "Sedan", "Stationwagen", "SUV", "MPV", "Coupe", "Cabriolet", "Bestelauto",
];

const leegFormulier = (): FormState => ({
  kenteken: "",
  vin: "",
  merk: "",
  model: "",
  versie: "",
  bouwjaar: "",
  bodytype: "Hatchback",
  prijs: "",
  prijsExclBtw: false,
  km: "",
  brandstof: "Benzine",
  transmissie: "Handgeschakeld",
  vermogen: "",
  kleur: "",
  apk: "Onbekend",
  btw: "Marge",
  bekleding: "Stof",
  kleurExterieur: "",
  omschrijving: "",
  verkocht: false,
  gereserveerd: false,
  verborgen: false,
  demo: false,
  cilinderinhoud: "",
  aantalDeuren: "",
  aantalCilinders: "",
  video: "",
  onderhoudshistorie: "",
  nap: "",
  garantie: "",
  bijzonderheden: "",
  laadruimte: "",
  laadvermogen: "",
  trekgewicht: "",
  euroklasse: "",
  leaseMogelijk: true,
});

// Zet een bestaande auto (uit de database) om naar de formulier-velden (alles als string).
const formulierVanAuto = (a: Auto): FormState => ({
  kenteken: a.kenteken ?? "",
  vin: a.vin ?? "",
  merk: a.merk ?? "",
  model: a.model ?? "",
  versie: a.versie ?? "",
  bouwjaar: a.bouwjaar ? String(a.bouwjaar) : "",
  // Auto's van vóór de RDW-vertaling kunnen "Gesloten opbouw" bevatten. Zonder deze
  // omzetting toont de keuzelijst "Hatchback" terwijl er iets anders is opgeslagen.
  bodytype: normaliseerBodytype(a.bodytype, CARROSSERIEEN),
  // In de database staat altijd het bedrag inclusief btw; in het veld zetten we het
  // bedrag zoals je het destijds hebt ingevoerd.
  prijs: a.prijs != null ? String(a.prijsExclBtw ? zonderBtw(a.prijs) : a.prijs) : "",
  prijsExclBtw: !!a.prijsExclBtw,
  km: a.km != null ? String(a.km) : "",
  brandstof: a.brandstof || "Benzine",
  transmissie: a.transmissie || "Handgeschakeld",
  vermogen: a.vermogen ?? "",
  kleur: a.kleur ?? "",
  apk: a.apk || "Onbekend",
  btw: a.btw || "Marge",
  bekleding: a.bekleding || "Stof",
  kleurExterieur: a.kleurExterieur ?? "",
  omschrijving: a.omschrijving ?? "",
  verkocht: !!a.verkocht,
  gereserveerd: !!a.gereserveerd,
  verborgen: !!a.verborgen,
  demo: !!a.demo,
  cilinderinhoud: a.cilinderinhoud ?? "",
  aantalDeuren: a.aantalDeuren ?? "",
  aantalCilinders: a.aantalCilinders ?? "",
  video: a.video ?? "",
  onderhoudshistorie: a.onderhoudshistorie ?? "",
  nap: a.nap ?? "",
  garantie: a.garantie ?? "",
  bijzonderheden: a.bijzonderheden ?? "",
  laadruimte: a.laadruimte ?? "",
  laadvermogen: a.laadvermogen ?? "",
  trekgewicht: a.trekgewicht ?? "",
  euroklasse: a.euroklasse ?? "",
  // Niets opgeslagen betekent "lease mogelijk" — alleen een expliciete `false` zet hem uit.
  leaseMogelijk: a.leaseMogelijk !== false,
});

// `initial` aanwezig → bewerkmodus (voorgevuld + behoudt id/slug/standtijd).
// `initial` afwezig → nieuwe auto.
export default function AutoForm({ initial }: { initial?: Auto }) {
  const router = useRouter();
  const fotoInputRef = useRef<HTMLInputElement>(null);
  const { vraagTekst } = useDialoog();
  const isBewerken = !!initial;

  const [form, setForm] = useState<FormState>(
    initial ? formulierVanAuto(initial) : leegFormulier()
  );
  const [opties, setOpties] = useState<Optie[]>(
    initial?.opties?.length
      ? initial.opties.map((o) => ({ categorie: o.categorie, items: [...o.items] }))
      : STANDAARD_CATEGORIEEN.map((c) => ({ categorie: c, items: [] }))
  );
  const [fotos, setFotos] = useState<FotoItem[]>(
    initial?.fotos?.length ? initial.fotos.map((url) => ({ kind: "bestaand", url })) : []
  );
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const [rdwLoading, setRdwLoading] = useState(false);
  const [rdwError, setRdwError] = useState("");
  const [aiError, setAiError] = useState("");
  const [opslaan, setOpslaan] = useState(false);
  const [error, setError] = useState("");

  // Het schrijven van de omschrijving draait in de takenlaag (app/admin/layout.tsx).
  // Die staat boven dit formulier, dus het werk loopt door als je tussendoor naar een
  // ander scherm gaat. Het formulier zelf gaat bij zo'n sprong wél verloren; daarom
  // bewaren we het kenteken bij het antwoord, zodat we het bij terugkomst kunnen
  // herkennen en alsnog kunnen invullen in plaats van opnieuw te laten schrijven.
  const { taak: aiTaak, start: startAi } = useAiTaak<AiTekst>("auto-tekst");
  const aiLoading = aiTaak?.bezig ?? false;
  const aiFout = aiError || (aiLoading ? "" : aiTaak?.fout ?? "");

  const geldigeTransmissies = ["Handgeschakeld", "Automatisch", "Semi-automaat"];

  const pasAiToe = (t: AiTekst) => {
    setForm((prev) => ({
      ...prev,
      omschrijving: t.omschrijving || prev.omschrijving,
      versie: t.versie || prev.versie,
      transmissie: geldigeTransmissies.includes(t.transmissie) ? t.transmissie : prev.transmissie,
    }));
    if (t.opties.length) setOpties(t.opties);
  };

  // Klaargekomen tekst die bij het kenteken in het formulier hoort en er nog niet in staat.
  const aiKlaarstaand =
    !aiLoading &&
    aiTaak?.resultaat &&
    aiTaak.resultaat.kenteken === kentekenSleutel(form.kenteken) &&
    aiTaak.resultaat.omschrijving &&
    aiTaak.resultaat.omschrijving !== form.omschrijving
      ? aiTaak.resultaat
      : null;

  // Personenauto's gaan inclusief btw, bedrijfswagens exclusief. Dat volgt vanzelf uit
  // de carrosserie, zodat je er bij een bestelbus niet aan hoeft te denken. Schuif je de
  // switch zelf om, dan blijft die keuze staan — vanaf dat moment weet jij het beter.
  // Marge is de uitzondering die geen keuze is: daar valt geen btw apart te tonen.
  const prijsModusHandmatig = useRef(false);
  const pasPrijsModusToe = (f: FormState): FormState => {
    if (f.btw === "Marge") return f.prijsExclBtw ? { ...f, prijsExclBtw: false } : f;
    if (prijsModusHandmatig.current) return f;
    const hoort = isBedrijfswagen(f.bodytype);
    return f.prijsExclBtw === hoort ? f : { ...f, prijsExclBtw: hoort };
  };

  const set = (key: keyof FormState, value: string | boolean) =>
    setForm((prev) => pasPrijsModusToe({ ...prev, [key]: value }));

  /** De switch onder de vraagprijs. Wat je hebt getypt blijft staan — alleen de betekenis
   *  verandert, en de regel eronder laat meteen het andere bedrag zien. Kies je "excl."
   *  bij een margeauto, dan is dat geen dode knop: een prijs zonder btw hoort bij een
   *  BTW-auto, dus zetten we het btw-veld daar meteen op — dat is wat je bedoelt. */
  const zetPrijsModus = (excl: boolean) => {
    prijsModusHandmatig.current = true;
    setForm((prev) => ({
      ...prev,
      prijsExclBtw: excl,
      btw: excl && prev.btw === "Marge" ? "BTW-auto" : prev.btw,
    }));
  };

  const status = form.verkocht ? "verkocht" : form.gereserveerd ? "gereserveerd" : "beschikbaar";
  const setStatus = (v: string) =>
    setForm((prev) => ({ ...prev, verkocht: v === "verkocht", gereserveerd: v === "gereserveerd" }));

  // AI omschrijving + versie + opties genereren
  const genereerAI = (huidigForm?: FormState) => {
    const bronForm = huidigForm ?? form;
    if (!bronForm.merk || !bronForm.model) {
      setAiError("Zoek eerst het kenteken op zodat merk en model bekend zijn.");
      return;
    }
    if (aiLoading) return;
    setAiError("");

    const sleutel = kentekenSleutel(bronForm.kenteken);
    const label = `Tekst ${bronForm.merk} ${bronForm.model}`;

    startAi(label, async () => {
      const res = await fetch("/api/admin/generate-description", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bronForm),
      });
      const data = await res.json();

      if (!res.ok) {
        // 503 = geen API key ingesteld → stil overslaan, handmatig invullen
        if (res.status === 503) return { kenteken: sleutel, omschrijving: "", versie: "", transmissie: "", opties: [] };
        throw new Error(data.error ?? "AI genereren mislukt");
      }

      const tekst: AiTekst = {
        kenteken: sleutel,
        omschrijving: data.omschrijving ?? "",
        versie: data.versie ?? "",
        transmissie: data.transmissie ?? "",
        opties: data.opties?.length ? data.opties : [],
      };
      // Sta je nog op dit formulier, dan vult hij zichzelf meteen in. Ben je weg,
      // dan doet deze regel niets en pikt `aiKlaarstaand` het later op.
      pasAiToe(tekst);
      return tekst;
    });
  };

  // RDW opzoeking — daarna automatisch AI aanroepen
  const zoekKenteken = async () => {
    if (!form.kenteken.trim()) return;
    setRdwLoading(true);
    setRdwError("");

    const res = await fetch(
      `/api/admin/rdw-lookup?kenteken=${encodeURIComponent(form.kenteken)}`
    );
    const data = await res.json();

    if (!res.ok) {
      setRdwError(data.error ?? "Kenteken niet gevonden");
      setRdwLoading(false);
      return;
    }

    const updatedForm: FormState = {
      ...form,
      merk: data.merk || form.merk,
      model: data.model || form.model,
      bouwjaar: data.bouwjaar ? String(data.bouwjaar) : form.bouwjaar,
      kleur: data.kleur || form.kleur,
      kleurExterieur: data.kleur || form.kleurExterieur,
      brandstof: data.brandstof || form.brandstof,
      bodytype: data.bodytype || form.bodytype,
      apk: data.apk || form.apk,
      vermogen: data.vermogen || form.vermogen,
      cilinderinhoud: data.cilinderinhoud || form.cilinderinhoud,
      aantalDeuren: data.aantalDeuren ? String(data.aantalDeuren) : form.aantalDeuren,
      aantalCilinders: data.aantalCilinders ? String(data.aantalCilinders) : form.aantalCilinders,
    };

    setForm(pasPrijsModusToe(updatedForm));
    setRdwLoading(false);

    // Ligt de tekst voor dit kenteken al klaar — bijvoorbeeld omdat je tussendoor naar
    // een ander scherm ging terwijl de AI doorwerkte — vul die dan in plaats van
    // opnieuw te laten schrijven.
    const eerder = aiTaak?.resultaat;
    if (!aiLoading && eerder && eerder.kenteken === kentekenSleutel(updatedForm.kenteken) && eerder.omschrijving) {
      setForm({
        ...updatedForm,
        omschrijving: eerder.omschrijving,
        versie: eerder.versie || updatedForm.versie,
        transmissie: geldigeTransmissies.includes(eerder.transmissie) ? eerder.transmissie : updatedForm.transmissie,
      });
      if (eerder.opties.length) setOpties(eerder.opties);
      return;
    }

    // Automatisch AI starten met de verse RDW data
    genereerAI(updatedForm);
  };

  // Foto's selecteren — lees alle bestanden in en voeg ze in de gekozen volgorde toe.
  const handleFotos = (files: FileList | null) => {
    if (!files) return;
    const nieuw = Array.from(files);
    // Reset de input meteen (de File-objecten zitten al in `nieuw`), anders vuurt onChange
    // niet wanneer je later exact hetzelfde bestand opnieuw kiest — dan lijkt de upload kapot.
    if (fotoInputRef.current) fotoInputRef.current.value = "";
    Promise.all(
      nieuw.map(
        (file) =>
          new Promise<FotoItem>((resolve) => {
            const reader = new FileReader();
            reader.onload = (e) =>
              resolve({ kind: "nieuw", file, preview: e.target?.result as string });
            reader.readAsDataURL(file);
          })
      )
    ).then((items) => setFotos((prev) => [...prev, ...items]));
  };

  const verwijderFoto = (index: number) => {
    setFotos((prev) => prev.filter((_, i) => i !== index));
  };

  // Demo-auto: auto komt binnenkort, foto's zijn er nog niet. Eén "Foto's volgen"-afbeelding
  // in huisstijl als hoofdfoto. Komen de echte foto's, dan deze gewoon weghalen.
  const [demoBezig, setDemoBezig] = useState(false);
  const [demoFout, setDemoFout] = useState("");
  const maakDemo = async () => {
    if (!form.merk.trim()) {
      setDemoFout("Zoek eerst het kenteken op (of vul merk en model in) — die komen op de afbeelding.");
      return;
    }
    setDemoFout("");
    setDemoBezig(true);
    try {
      const { maakDemoFoto } = await import("@/lib/demo-foto");
      const file = await maakDemoFoto({ merk: form.merk, model: form.model, bodytype: form.bodytype });
      setFotos((prev) => [{ kind: "nieuw", file, preview: URL.createObjectURL(file) }, ...prev]);
    } catch (e) {
      setDemoFout(e instanceof Error ? e.message : "Demo-afbeelding maken mislukt");
    } finally {
      setDemoBezig(false);
    }
  };

  const verplaatsFoto = (van: number, naar: number) => {
    if (van === naar) return;
    setFotos((prev) => {
      const nieuw = [...prev];
      const [item] = nieuw.splice(van, 1);
      nieuw.splice(naar, 0, item);
      return nieuw;
    });
  };

  // Opties beheer
  const voegItemToe = (catIndex: number, item: string) => {
    if (!item.trim()) return;
    setOpties((prev) =>
      prev.map((o, i) => (i === catIndex ? { ...o, items: [...o.items, item.trim()] } : o))
    );
  };

  const verwijderItem = (catIndex: number, itemIndex: number) => {
    setOpties((prev) =>
      prev.map((o, i) =>
        i === catIndex ? { ...o, items: o.items.filter((_, j) => j !== itemIndex) } : o
      )
    );
  };

  const voegCategorieToe = async () => {
    const naam = await vraagTekst({
      titel: "Categorie toevoegen",
      tekst: "De naam komt als kopje boven de opties die je eronder zet. Een categorie zonder opties wordt niet opgeslagen.",
      plaats: "bijv. Veiligheid",
      bevestig: "Toevoegen",
    });
    if (naam?.trim()) {
      setOpties((prev) => [...prev, { categorie: naam.trim(), items: [] }]);
    }
  };

  // Opslaan — zelfde route voor nieuw én bewerken. Bij bewerken sturen we id/slug/standtijd
  // mee, zodat de bestaande auto wordt bijgewerkt i.p.v. een nieuwe aan te maken.
  const slaOp = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");

    // Demo-auto (komt binnenkort): alleen merk + model verplicht, de rest volgt later.
    if (form.demo ? !form.merk || !form.model : !form.merk || !form.model || !form.prijs || !form.km) {
      setError(
        form.demo
          ? "Vul minimaal merk en model in (zoek het kenteken op)."
          : "Vul minimaal merk, model, prijs en kilometerstand in — of zet \"Demo-auto\" aan als de auto nog binnen moet komen."
      );
      return;
    }

    setOpslaan(true);

    try {
      // Upload nieuwe foto's naar Vercel Blob (gedeelde opslag voor admin + website).
      // Bestaande foto's behouden hun URL; de volgorde in de lijst blijft de toonvolgorde,
      // dus de eerste foto blijft de hoofdfoto.
      const heeftNieuw = fotos.some((f) => f.kind === "nieuw");
      const upload = heeftNieuw ? (await import("@vercel/blob/client")).upload : null;
      const kentekenPad =
        form.kenteken.replace(/-/g, "").toUpperCase() || `auto-${initial?.id ?? Date.now()}`;

      const fotoUrls = await Promise.all(
        fotos.map(async (item, i) => {
          if (item.kind === "bestaand") return item.url;
          // Eerst verkleinen. Een telefoonfoto van 4 MB wordt zo een paar honderd kB, en
          // dat scheelt niet alleen opslag: de beeldoptimalisatie van de website haalt het
          // origineel op voor élke maat die hij maakt, dus een grote foto kost telkens
          // opnieuw dataverkeer. Zie lib/foto-verkleinen.ts.
          const klein = await verkleinFoto(item.file);
          const ext = klein.bestand.name.split(".").pop()?.toLowerCase() || "jpg";
          const pad = `autos/${kentekenPad}/${String(i + 1).padStart(2, "0")}.${ext}`;
          const blob = await upload!(pad, klein.bestand, {
            access: "public",
            handleUploadUrl: "/api/admin/upload-photos",
          });
          return blob.url;
        })
      );

      // verkocht_op: bij verkocht behouden we de bestaande datum of zetten we 'm nu;
      // anders weglaten (zodat de website de auto niet als verkocht toont).
      const verkocht_op = form.verkocht
        ? initial?.verkocht_op || new Date().toISOString()
        : undefined;

      const auto = {
        ...form,
        // De database krijgt altijd het bedrag INCLUSIEF btw — daar rekent de rest van
        // het dashboard mee. Het vlaggetje `prijsExclBtw` gaat mee zodat het formulier
        // en de website weten hoe ze het moeten tonen.
        prijs: form.prijsExclBtw ? metBtw(Number(form.prijs) || 0) : Number(form.prijs) || 0,
        km: Number(form.km) || 0,
        bouwjaar: Number(form.bouwjaar) || 0,
        fotos: fotoUrls,
        opties: opties.filter((o) => o.items.length > 0),
        // Bewerken: behoud identiteit + standtijd van de bestaande auto.
        ...(initial
          ? { id: initial.id, slug: initial.slug, toegevoegd_op: initial.toegevoegd_op }
          : {}),
        ...(verkocht_op ? { verkocht_op } : {}),
      };

      const res = await fetch("/api/admin/save-car", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(auto),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Opslaan mislukt");

      router.push("/admin/dashboard");
      router.refresh();
    } catch (err) {
      setError(String(err));
      setOpslaan(false);
    }
  };

  return (
    <div className="h-screen overflow-y-auto" style={{ backgroundColor: "#f5f5f5" }}>
      {/* Header */}
      <div
        className="px-6 py-5 sticky top-0 z-40"
        style={{ backgroundColor: "#001337", borderBottom: "1px solid rgba(255,255,255,0.08)" }}
      >
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link
              href="/admin/dashboard"
              className="flex items-center gap-1.5 text-xs transition-all hover:opacity-70"
              style={{ color: "rgba(255,255,255,0.5)", fontFamily: "var(--font-inter)" }}
            >
              <ArrowLeft size={12} /> Dashboard
            </Link>
            <span style={{ color: "rgba(255,255,255,0.2)" }}>/</span>
            <h1
              className="text-sm font-semibold text-white"
              style={{ fontFamily: "var(--font-inter)" }}
            >
              {isBewerken
                ? `Bewerken — ${initial?.merk} ${initial?.model}`
                : "Nieuwe auto"}
            </h1>
          </div>
          <button
            form="auto-form"
            type="submit"
            disabled={opslaan}
            className="px-5 py-2 text-xs font-semibold tracking-widest uppercase transition-all hover:opacity-90 disabled:opacity-40"
            style={{ backgroundColor: "#ffffff", color: "#001337", fontFamily: "var(--font-inter)" }}
          >
            {opslaan ? "Opslaan..." : isBewerken ? "Wijzigingen opslaan" : "Auto opslaan"}
          </button>
        </div>
      </div>

      {/* ── AI laad-banner ── */}
      {aiLoading && (
        <div
          className="sticky top-[73px] z-30 px-6 py-3 flex items-center justify-center gap-3"
          style={{ backgroundColor: "#001337", borderBottom: "1px solid rgba(255,255,255,0.08)" }}
        >
          <div
            className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin flex-shrink-0"
          />
          <span className="text-sm text-white font-semibold" style={{ fontFamily: "var(--font-inter)" }}>
            AI zoekt internet af voor uitrusting, trim-niveau en omschrijving…
            <span className="font-normal" style={{ opacity: 0.7 }}> Je kunt gerust doorklikken, hij gaat door.</span>
          </span>
        </div>
      )}

      {/* Tekst die klaar is gekomen terwijl je elders was — één klik en hij staat erin. */}
      {aiKlaarstaand && (
        <div
          className="sticky top-[73px] z-30 px-6 py-3 flex flex-wrap items-center justify-center gap-3"
          style={{ backgroundColor: "#dcfce7", borderBottom: "1px solid rgba(21,128,61,0.2)" }}
        >
          <span className="text-sm font-semibold" style={{ color: "#15803d", fontFamily: "var(--font-inter)" }}>
            De AI-tekst voor dit kenteken staat klaar.
          </span>
          <button
            type="button"
            onClick={() => pasAiToe(aiKlaarstaand)}
            className="flex items-center gap-2 px-4 py-2 text-xs font-semibold tracking-wide transition-all hover:opacity-90"
            style={{ backgroundColor: "#15803d", color: "#ffffff", fontFamily: "var(--font-inter)" }}
          >
            <Sparkles size={12} /> Invullen
          </button>
        </div>
      )}

      <form id="auto-form" onSubmit={slaOp} className="max-w-4xl mx-auto px-6 py-8 flex flex-col gap-8">

        {error && (
          <div
            className="p-4 text-sm"
            style={{ backgroundColor: "#fee2e2", border: "1px solid #fca5a5", color: "#dc2626", fontFamily: "var(--font-inter)" }}
          >
            {error}
          </div>
        )}

        {/* ── KENTEKEN ── */}
        {/* Demo-auto: staat alvast op de site met "Binnenkort", prijs/km/foto's volgen later. */}
        <label
          className="flex items-start gap-3 p-4 cursor-pointer"
          style={{
            backgroundColor: form.demo ? "#eef2ff" : "#ffffff",
            border: `1px solid ${form.demo ? "#001337" : "rgba(0,19,55,0.12)"}`,
            borderRadius: "var(--radius-card, 14px)",
            fontFamily: "var(--font-inter)",
          }}
        >
          <input type="checkbox" className="mt-1" checked={form.demo} onChange={(e) => set("demo", e.target.checked)} />
          <span>
            <span className="block text-sm font-semibold" style={{ color: "#001337" }}>Demo-auto — komt binnenkort binnen</span>
            <span className="block text-xs mt-0.5" style={{ color: "rgba(0,19,55,0.55)" }}>
              Alleen kenteken (merk + model) is nodig. Prijs en kilometerstand mag je leeg laten: de website toont dan
              &quot;Binnenkort&quot; en &quot;Prijs volgt&quot;. Gebruik bij Foto&apos;s de &quot;Foto&apos;s volgen&quot;-afbeelding. Zet het vinkje uit zodra alles compleet is.
            </span>
          </span>
        </label>

        <Sectie titel="Kenteken opzoeken">
          <div className="flex gap-3">
            <input
              type="text"
              value={form.kenteken}
              onChange={(e) => set("kenteken", e.target.value.toUpperCase())}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), zoekKenteken())}
              placeholder="bijv. AB-123-C"
              className="flex-1 px-4 py-3 text-sm outline-none tracking-widest uppercase"
              style={{
                backgroundColor: "#ffffff",
                border: "1px solid rgba(0,19,55,0.15)",
                color: "#001337",
                fontFamily: "var(--font-inter)",
              }}
            />
            <button
              type="button"
              onClick={zoekKenteken}
              disabled={rdwLoading || aiLoading || !form.kenteken.trim()}
              className="flex items-center gap-2 px-5 py-3 text-sm font-semibold tracking-wide transition-all hover:opacity-90 disabled:opacity-40"
              style={{ backgroundColor: "#001337", color: "#ffffff", fontFamily: "var(--font-inter)" }}
            >
              <Search size={14} />
              {rdwLoading ? "RDW zoeken..." : aiLoading ? "AI genereren..." : "Opzoeken"}
            </button>
          </div>
          {rdwError && (
            <p className="text-xs mt-2" style={{ color: "#dc2626", fontFamily: "var(--font-inter)" }}>
              {rdwError}
            </p>
          )}
          {aiFout && (
            <p className="text-xs mt-2" style={{ color: "#dc2626", fontFamily: "var(--font-inter)" }}>
              {aiFout}
            </p>
          )}
          <p className="text-xs mt-2" style={{ color: "rgba(0,19,55,0.4)", fontFamily: "var(--font-inter)" }}>
            Vul het kenteken in — RDW vult de specs automatisch in. Zodra de API key actief is vult AI ook de uitvoering, omschrijving en opties in.
          </p>

          {/* ── VIN ──
              Het chassisnummer zit niet in de open RDW-data, dus dit blijft handwerk:
              overtypen van het kentekenbewijs of de ruitsticker. Staat hier omdat het
              samen met het kenteken de identiteit van de auto is. Alleen voor intern
              gebruik — de website laat dit veld nooit los, zie website/lib/autos-db.ts. */}
          <div className="mt-5 pt-5" style={{ borderTop: "1px solid rgba(0,19,55,0.07)" }}>
            <Veld label="Chassisnummer (VIN) — intern">
              <input
                type="text"
                value={form.vin}
                onChange={(e) => set("vin", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 17))}
                placeholder="bijv. WVWZZZAUZFW123456"
                maxLength={17}
                className="w-full px-4 py-3 text-sm outline-none tracking-widest uppercase"
                style={{
                  backgroundColor: "#ffffff",
                  border: "1px solid rgba(0,19,55,0.15)",
                  color: "#001337",
                  fontFamily: "var(--font-inter)",
                }}
              />
            </Veld>
            {form.vin && form.vin.length !== 17 ? (
              <p className="text-xs mt-2" style={{ color: "#b45309", fontFamily: "var(--font-inter)" }}>
                Een VIN heeft 17 tekens — er staan er nu {form.vin.length}. Je kunt gewoon opslaan, maar controleer het even.
              </p>
            ) : (
              <p className="text-xs mt-2" style={{ color: "rgba(0,19,55,0.4)", fontFamily: "var(--font-inter)" }}>
                Overtypen van het kentekenbewijs of de ruitsticker. Alleen zichtbaar in het dashboard — dit komt nooit op de website te staan.
              </p>
            )}
          </div>
        </Sectie>

        {/* ── BASISGEGEVENS ── */}
        <Sectie titel="Basisgegevens">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Veld label="Merk *">
              <input value={form.merk} onChange={(e) => set("merk", e.target.value)} placeholder="bijv. Volkswagen" {...inputProps} />
            </Veld>
            <Veld label="Model *">
              <input value={form.model} onChange={(e) => set("model", e.target.value)} placeholder="bijv. Golf 1.5 TSI" {...inputProps} />
            </Veld>
            <Veld label="Uitvoering / versie">
              <input value={form.versie} onChange={(e) => set("versie", e.target.value)} placeholder="bijv. 150 pk | Navi | ACC" {...inputProps} />
            </Veld>
            <Veld label="Bouwjaar">
              <input type="number" value={form.bouwjaar} onChange={(e) => set("bouwjaar", e.target.value)} placeholder="bijv. 2020" {...inputProps} />
            </Veld>
            <Veld label={`Vraagprijs (€) * — ${form.prijsExclBtw ? "exclusief btw" : "inclusief btw"}`}>
              <div className="flex gap-2">
                <input
                  type="number"
                  value={form.prijs}
                  onChange={(e) => set("prijs", e.target.value)}
                  placeholder="bijv. 15000"
                  {...inputProps}
                  className="flex-1 min-w-0 px-4 py-2.5 text-sm outline-none"
                />
                <div className="flex flex-shrink-0">
                  {([false, true] as const).map((excl) => {
                    const actief = form.prijsExclBtw === excl;
                    return (
                      <button
                        key={String(excl)}
                        type="button"
                        onClick={() => zetPrijsModus(excl)}
                        title={
                          excl
                            ? "Prijs zonder btw — gebruikelijk bij bedrijfswagens. Zet de auto meteen op BTW-auto."
                            : "Prijs inclusief btw — gebruikelijk bij personenauto's"
                        }
                        className="px-3 py-2.5 text-xs font-semibold transition-all disabled:opacity-30 disabled:cursor-not-allowed"
                        style={{
                          fontFamily: "var(--font-inter)",
                          backgroundColor: actief ? "#001337" : "#ffffff",
                          color: actief ? "#ffffff" : "rgba(0,19,55,0.5)",
                          border: "1px solid rgba(0,19,55,0.15)",
                          borderLeftWidth: excl ? 0 : 1,
                        }}
                      >
                        {excl ? "excl." : "incl."}
                      </button>
                    );
                  })}
                </div>
              </div>
              {/* Het andere bedrag er meteen bij: zo zie je bij het intikken van een
                  bestelbus wat de klant met btw kwijt is, zonder zelf te rekenen. */}
              <p className="text-[11px] mt-1.5" style={{ color: "rgba(0,19,55,0.45)", fontFamily: "var(--font-inter)" }}>
                {form.btw === "Marge"
                  ? "Marge — geen btw om apart te tonen."
                  : Number(form.prijs) > 0
                    ? form.prijsExclBtw
                      ? `= €${metBtw(Number(form.prijs)).toLocaleString("nl-NL")} inclusief btw`
                      : `= €${zonderBtw(Number(form.prijs)).toLocaleString("nl-NL")} exclusief btw`
                    : "Bedrijfswagens zet je op excl.; dat gaat vanzelf zodra je Bestelauto kiest."}
              </p>
            </Veld>
            <Veld label="Kilometerstand *">
              <input type="number" value={form.km} onChange={(e) => set("km", e.target.value)} placeholder="bijv. 85000" {...inputProps} />
            </Veld>
          </div>
        </Sectie>

        {/* ── KENMERKEN ── */}
        <Sectie titel="Kenmerken">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Veld label="Brandstof">
              <Dropdown
                value={form.brandstof}
                onChange={(v) => set("brandstof", v)}
                options={["Benzine", "Diesel", "Elektrisch", "Hybride", "Hybride (Plug-in)", "LPG"].map((b) => ({ value: b, label: b }))}
                className="px-4 py-2.5"
              />
            </Veld>
            <Veld label="Transmissie">
              <Dropdown
                value={form.transmissie}
                onChange={(v) => set("transmissie", v)}
                options={["Handgeschakeld", "Automatisch", "Semi-automaat"].map((t) => ({ value: t, label: t }))}
                className="px-4 py-2.5"
              />
            </Veld>
            <Veld label="Carrosserie">
              {/* Staat er iets in de database wat wij niet kennen, dan zetten we het er
                  als keuze bij. Anders wijst de lijst een andere waarde aan dan er is
                  opgeslagen en verandert de carrosserie zodra je iets anders bewerkt. */}
              <Dropdown
                value={form.bodytype}
                onChange={(v) => set("bodytype", v)}
                options={(CARROSSERIEEN.includes(form.bodytype) || !form.bodytype
                  ? CARROSSERIEEN
                  : [...CARROSSERIEEN, form.bodytype]
                ).map((b) => ({ value: b, label: b }))}
                className="px-4 py-2.5"
              />
            </Veld>
            <Veld label="Vermogen">
              <input value={form.vermogen} onChange={(e) => set("vermogen", e.target.value)} placeholder="bijv. 150 pk" {...inputProps} />
            </Veld>
            <Veld label="Kleur">
              <input value={form.kleur} onChange={(e) => set("kleur", e.target.value)} placeholder="bijv. Zwart" {...inputProps} />
            </Veld>
            <Veld label="Kleur exterieur (volledig)">
              <input value={form.kleurExterieur} onChange={(e) => set("kleurExterieur", e.target.value)} placeholder="bijv. Sapphire Black metallic" {...inputProps} />
            </Veld>
            <Veld label="APK tot">
              <input value={form.apk} onChange={(e) => set("apk", e.target.value)} placeholder="bijv. 06-2026 of Onbekend" {...inputProps} />
            </Veld>
            <Veld label="BTW / Marge">
              <Dropdown
                value={form.btw}
                onChange={(v) => set("btw", v)}
                options={["Marge", "BTW-auto"].map((b) => ({ value: b, label: b }))}
                className="px-4 py-2.5"
              />
            </Veld>
            <Veld label="Bekleding">
              <input value={form.bekleding} onChange={(e) => set("bekleding", e.target.value)} placeholder="bijv. Leder" {...inputProps} />
            </Veld>
            <Veld label="Status">
              <Dropdown
                value={status}
                onChange={(v) => setStatus(v)}
                options={[
                  { value: "beschikbaar", label: "Beschikbaar" },
                  { value: "gereserveerd", label: "Gereserveerd" },
                  { value: "verkocht", label: "Verkocht" },
                ]}
                className="px-4 py-2.5"
              />
            </Veld>
            {/* Losstaand van de status: je kunt een beschikbare auto verbergen zolang de
                foto's nog niet klaar zijn, en een verkochte auto van de site halen zonder
                dat hij uit je administratie verdwijnt. */}
            <Veld label="Op de website">
              <Dropdown
                value={form.verborgen ? "verborgen" : "zichtbaar"}
                onChange={(v) => set("verborgen", v === "verborgen")}
                options={[
                  { value: "zichtbaar", label: "Zichtbaar" },
                  { value: "verborgen", label: "Verborgen — niet op de website" },
                ]}
                className="px-4 py-2.5"
              />
            </Veld>
          </div>
        </Sectie>

        {/* ── FOTO'S ── */}
        <Sectie titel={`Foto's (${fotos.length})`}>
          <div className="flex flex-wrap items-center gap-3 mb-3">
            <button
              type="button"
              onClick={maakDemo}
              disabled={demoBezig}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold disabled:opacity-50"
              style={{ backgroundColor: "#001337", color: "#ffffff", fontFamily: "var(--font-inter)", borderRadius: "var(--radius-control, 10px)" }}
            >
              <ImagePlus size={14} /> {demoBezig ? "Bezig…" : "Demo-auto: “Foto’s volgen”-afbeelding"}
            </button>
            <p className="text-xs" style={{ color: "rgba(0,19,55,0.45)", fontFamily: "var(--font-inter)" }}>
              Auto komt binnenkort? Kenteken opzoeken, klik hier — haal de afbeelding weg zodra de echte foto&apos;s er zijn.
            </p>
            {demoFout && <p className="text-xs w-full" style={{ color: "#b91c1c", fontFamily: "var(--font-inter)" }}>{demoFout}</p>}
          </div>
          <div
            className="border-2 border-dashed p-8 text-center cursor-pointer transition-all hover:opacity-70"
            style={{ borderColor: "rgba(0,19,55,0.2)" }}
            onClick={() => fotoInputRef.current?.click()}
          >
            <Upload size={24} className="mx-auto mb-3" style={{ color: "rgba(0,19,55,0.3)" }} />
            <p className="text-sm font-semibold mb-1" style={{ color: "#001337", fontFamily: "var(--font-inter)" }}>
              Klik om foto&apos;s te uploaden
            </p>
            <p className="text-xs" style={{ color: "rgba(0,19,55,0.4)", fontFamily: "var(--font-inter)" }}>
              JPG, PNG, WEBP — meerdere bestanden tegelijk selecteren
            </p>
            <input
              ref={fotoInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => handleFotos(e.target.files)}
            />
          </div>

          {fotos.length > 0 && (
            <>
              <p className="text-xs mt-3 mb-2" style={{ color: "rgba(0,19,55,0.4)", fontFamily: "var(--font-inter)" }}>
                Sleep foto&apos;s om de volgorde te wijzigen — de eerste foto wordt de hoofdfoto
              </p>
              <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 gap-2">
                {fotos.map((item, i) => {
                  const src = item.kind === "bestaand" ? item.url : item.preview;
                  return (
                    <div
                      key={item.kind === "bestaand" ? `b-${item.url}` : `n-${i}-${item.file.name}`}
                      draggable
                      onDragStart={() => setDragIndex(i)}
                      onDragOver={(e) => { e.preventDefault(); setDragOverIndex(i); }}
                      onDrop={() => {
                        if (dragIndex !== null) verplaatsFoto(dragIndex, i);
                        setDragIndex(null);
                        setDragOverIndex(null);
                      }}
                      onDragEnd={() => { setDragIndex(null); setDragOverIndex(null); }}
                      className="relative aspect-[4/3] overflow-hidden cursor-grab active:cursor-grabbing transition-all"
                      style={{
                        backgroundColor: "#001337",
                        opacity: dragIndex === i ? 0.4 : 1,
                        outline: dragOverIndex === i && dragIndex !== i ? "2px solid #001337" : "none",
                        outlineOffset: "2px",
                      }}
                    >
                      {item.kind === "bestaand" ? (
                        <Image
                          src={src}
                          alt=""
                          fill
                          sizes="(max-width: 768px) 25vw, 12vw"
                          className="object-cover pointer-events-none"
                        />
                      ) : (
                        // Nieuwe foto = lokale data-URL preview; al instant, niet via de optimizer.
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={src} alt="" className="w-full h-full object-cover pointer-events-none" />
                      )}
                      <button
                        type="button"
                        onClick={() => verwijderFoto(i)}
                        className="absolute top-1 right-1 w-5 h-5 flex items-center justify-center transition-all hover:opacity-70"
                        style={{ backgroundColor: "rgba(0,0,0,0.6)" }}
                      >
                        <X size={10} color="white" />
                      </button>
                      <span
                        className="absolute bottom-1 left-1 text-[8px] px-1 py-0.5 tracking-widest uppercase"
                        style={{
                          backgroundColor: i === 0 ? "#ffffff" : "rgba(0,0,0,0.5)",
                          color: i === 0 ? "#001337" : "#ffffff",
                          fontFamily: "var(--font-inter)",
                        }}
                      >
                        {i === 0 ? "Hoofd" : `${i + 1}`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </Sectie>

        {/* ── ADVERTENTIE-DETAILS ──
            De vragen die een koper per WhatsApp alsnog stelt: is er onderhoud bekend, klopt
            de teller, wat moet ik van de staat verwachten? Vul je het
            hier in, dan staat het op de autopagina en hoeft niemand ernaar te vragen. */}
        <Sectie titel="Advertentie-details">
          <p className="text-xs mb-5" style={{ color: "rgba(0,19,55,0.4)", fontFamily: "var(--font-inter)" }}>
            Alles hieronder is optioneel. Laat je een veld leeg, dan blijft dat blok op de
            website gewoon weg — er komt dus nooit een lege regel op de autopagina.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Veld label="Walkaround-video (URL)">
              <input
                value={form.video}
                onChange={(e) => set("video", e.target.value.trim())}
                placeholder="bijv. https://....mp4"
                {...inputProps}
              />
              {/* De website speelt de video zelf af in de galerij. Dat kan alleen met een
                  videobestand; een YouTube- of Vimeo-pagina is een webpagina en blijft
                  zwart. Daarom een waarschuwing in plaats van stil mislukken. */}
              {/youtube\.com|youtu\.be|vimeo\.com/i.test(form.video) ? (
                <p className="text-xs mt-1.5" style={{ color: "#b45309", fontFamily: "var(--font-inter)" }}>
                  Dit is een videopagina, geen videobestand — de speler op de website blijft dan leeg.
                  Gebruik een directe link naar het bestand (.mp4).
                </p>
              ) : (
                <p className="text-xs mt-1.5" style={{ color: "rgba(0,19,55,0.4)", fontFamily: "var(--font-inter)" }}>
                  Directe link naar het bestand (.mp4). De bezoeker kan hem openen vanuit de fotogalerij.
                </p>
              )}
            </Veld>
            <Veld label="NAP-tellerstand">
              <Dropdown
                value={form.nap}
                onChange={(v) => set("nap", v)}
                placeholder="Niet gecontroleerd"
                options={[
                  { value: "", label: "Niet gecontroleerd — niet tonen" },
                  { value: "Logisch", label: "Logisch" },
                  { value: "Onlogisch", label: "Onlogisch" },
                ]}
                className="px-4 py-2.5"
              />
            </Veld>
            <Veld label="Onderhoudshistorie">
              <input
                value={form.onderhoudshistorie}
                onChange={(e) => set("onderhoudshistorie", e.target.value)}
                placeholder="bijv. Volledig dealeronderhouden, boekjes aanwezig"
                {...inputProps}
              />
            </Veld>
            <Veld label="Financial lease">
              <Dropdown
                value={form.leaseMogelijk ? "mogelijk" : "niet"}
                onChange={(v) => set("leaseMogelijk", v === "mogelijk")}
                options={[
                  { value: "mogelijk", label: "Mogelijk" },
                  { value: "niet", label: "Niet vermelden bij deze auto" },
                ]}
                className="px-4 py-2.5"
              />
            </Veld>
          </div>

          <div className="mt-4">
            <Veld label="Gebruikssporen & bijzonderheden">
              <textarea
                value={form.bijzonderheden}
                onChange={(e) => set("bijzonderheden", e.target.value)}
                rows={3}
                placeholder="bijv. Krasje op de achterbumper, verder keurig. Eerlijk vooraf scheelt teleurstelling bij de bezichtiging."
                className="w-full px-4 py-3 text-sm outline-none resize-y"
                style={{
                  backgroundColor: "#ffffff",
                  border: "1px solid rgba(0,19,55,0.15)",
                  color: "#001337",
                  fontFamily: "var(--font-inter)",
                  lineHeight: "1.7",
                }}
              />
            </Veld>
          </div>

          {/* Alleen bij een bedrijfswagen: dezelfde herkenning als de prijsmodus hierboven
              gebruikt, dus zodra je "Bestelauto" kiest staan deze vier er. */}
          {isBedrijfswagen(form.bodytype) && (
            <div className="mt-6 pt-6" style={{ borderTop: "1px solid rgba(0,19,55,0.07)" }}>
              <h3 className="text-sm font-bold mb-1.5" style={{ fontFamily: "var(--font-playfair)", color: "#001337" }}>
                Bedrijfswagen
              </h3>
              <p className="text-xs mb-4" style={{ color: "rgba(0,19,55,0.4)", fontFamily: "var(--font-inter)" }}>
                Waar een zakelijke koper op selecteert. Wat je leeg laat zet de website op
                &quot;Op aanvraag&quot; — daar is het geen gemis, want hij belt er toch over.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Veld label="Laadruimte">
                  <input
                    value={form.laadruimte}
                    onChange={(e) => set("laadruimte", e.target.value)}
                    placeholder="bijv. L 3,40 × B 1,78 × H 1,90 m"
                    {...inputProps}
                  />
                </Veld>
                <Veld label="Laadvermogen">
                  <input
                    value={form.laadvermogen}
                    onChange={(e) => set("laadvermogen", e.target.value)}
                    placeholder="bijv. 1.180 kg"
                    {...inputProps}
                  />
                </Veld>
                <Veld label="Trekgewicht">
                  <input
                    value={form.trekgewicht}
                    onChange={(e) => set("trekgewicht", e.target.value)}
                    placeholder="bijv. 2.000 kg geremd"
                    {...inputProps}
                  />
                </Veld>
                <Veld label="Euro-emissieklasse">
                  <input
                    value={form.euroklasse}
                    onChange={(e) => set("euroklasse", e.target.value)}
                    placeholder="bijv. Euro 6"
                    {...inputProps}
                  />
                </Veld>
              </div>
            </div>
          )}
        </Sectie>

        {/* ── OMSCHRIJVING ── */}
        <Sectie titel="Omschrijving">
          <div className="flex justify-between items-center mb-3">
            <p className="text-xs" style={{ color: "rgba(0,19,55,0.4)", fontFamily: "var(--font-inter)" }}>
              Schrijf zelf of laat AI genereren op basis van de kenmerken
            </p>
            <button
              type="button"
              onClick={() => genereerAI()}
              disabled={aiLoading || !form.merk}
              className="flex items-center gap-2 px-4 py-2 text-xs font-semibold tracking-wide transition-all hover:opacity-90 disabled:opacity-40"
              style={{ backgroundColor: "#001337", color: "#ffffff", fontFamily: "var(--font-inter)" }}
            >
              <Sparkles size={12} />
              {aiLoading ? "Genereren..." : "AI genereren"}
            </button>
          </div>
          {aiFout && (
            <p className="text-xs mb-2" style={{ color: "#dc2626", fontFamily: "var(--font-inter)" }}>
              {aiFout}
            </p>
          )}
          <div className="relative">
            <textarea
              value={form.omschrijving}
              onChange={(e) => set("omschrijving", e.target.value)}
              rows={6}
              placeholder="Schrijf hier de omschrijving van de auto, of klik op AI genereren..."
              className="w-full px-4 py-3 text-sm outline-none resize-y transition-opacity"
              style={{
                backgroundColor: "#ffffff",
                border: "1px solid rgba(0,19,55,0.15)",
                color: "#001337",
                fontFamily: "var(--font-inter)",
                lineHeight: "1.7",
                opacity: aiLoading ? 0.4 : 1,
              }}
            />
            {aiLoading && (
              <div className="absolute inset-0 flex items-center justify-center gap-2">
                <div
                  className="w-5 h-5 rounded-full border-2 animate-spin"
                  style={{ borderColor: "rgba(0,19,55,0.15)", borderTopColor: "#001337" }}
                />
                <span className="text-sm font-semibold" style={{ color: "#001337", fontFamily: "var(--font-inter)" }}>
                  Omschrijving schrijven…
                </span>
              </div>
            )}
          </div>
        </Sectie>

        {/* ── OPTIES ── */}
        <Sectie titel="Opties & uitrusting">
          {aiLoading ? (
            <div
              className="flex flex-col items-center justify-center gap-4 py-16"
              style={{ border: "1px dashed rgba(0,19,55,0.15)" }}
            >
              <div
                className="w-10 h-10 rounded-full border-[3px] animate-spin"
                style={{ borderColor: "rgba(0,19,55,0.15)", borderTopColor: "#001337" }}
              />
              <div className="text-center">
                <p className="text-sm font-semibold mb-1" style={{ color: "#001337", fontFamily: "var(--font-inter)" }}>
                  Opties worden opgezocht…
                </p>
                <p className="text-xs" style={{ color: "rgba(0,19,55,0.4)", fontFamily: "var(--font-inter)" }}>
                  Uitrusting, trim-niveau en opties voor dit model en bouwjaar
                </p>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-6">
              {opties.map((opt, catIdx) => (
                <OptieCategorie
                  key={opt.categorie}
                  categorie={opt}
                  catIdx={catIdx}
                  onVoegToe={voegItemToe}
                  onVerwijder={verwijderItem}
                />
              ))}
              <button
                type="button"
                onClick={voegCategorieToe}
                className="flex items-center gap-2 self-start text-xs font-semibold transition-all hover:opacity-70"
                style={{ color: "#001337", fontFamily: "var(--font-inter)" }}
              >
                <Plus size={12} /> Categorie toevoegen
              </button>
            </div>
          )}
        </Sectie>

        {/* Submit */}
        <div className="flex justify-end gap-3 pb-8">
          <Link
            href="/admin/dashboard"
            className="px-6 py-3 text-sm font-semibold tracking-wide transition-all hover:opacity-70"
            style={{ border: "1px solid rgba(0,19,55,0.2)", color: "#001337", fontFamily: "var(--font-inter)" }}
          >
            Annuleren
          </Link>
          <button
            type="submit"
            disabled={opslaan}
            className="px-8 py-3 text-sm font-semibold tracking-widest uppercase transition-all hover:opacity-90 disabled:opacity-40"
            style={{ backgroundColor: "#001337", color: "#ffffff", fontFamily: "var(--font-inter)" }}
          >
            {opslaan ? "Opslaan..." : isBewerken ? "Wijzigingen opslaan" : "Auto opslaan"}
          </button>
        </div>
      </form>
    </div>
  );
}

// ── Hulpcomponenten ──

const inputProps = {
  className: "w-full px-4 py-2.5 text-sm outline-none",
  style: {
    backgroundColor: "#ffffff",
    border: "1px solid rgba(0,19,55,0.15)",
    color: "#001337",
    fontFamily: "var(--font-inter)",
  } as React.CSSProperties,
};


function Sectie({ titel, children }: { titel: string; children: React.ReactNode }) {
  return (
    <div className="p-6" style={{ backgroundColor: "#ffffff", border: "1px solid rgba(0,19,55,0.07)" }}>
      <h2 className="text-base font-bold mb-5" style={{ fontFamily: "var(--font-playfair)", color: "#001337" }}>
        {titel}
      </h2>
      {children}
    </div>
  );
}

function Veld({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs font-semibold mb-1.5 tracking-wide" style={{ color: "rgba(0,19,55,0.6)", fontFamily: "var(--font-inter)" }}>
        {label}
      </label>
      {children}
    </div>
  );
}

function OptieCategorie({
  categorie,
  catIdx,
  onVoegToe,
  onVerwijder,
}: {
  categorie: Optie;
  catIdx: number;
  onVoegToe: (ci: number, item: string) => void;
  onVerwijder: (ci: number, ii: number) => void;
}) {
  const [nieuw, setNieuw] = useState("");

  const voegToe = () => {
    onVoegToe(catIdx, nieuw);
    setNieuw("");
  };

  return (
    <div>
      <h3
        className="text-sm font-bold mb-3 pb-2"
        style={{ color: "#001337", fontFamily: "var(--font-playfair)", borderBottom: "1px solid rgba(0,19,55,0.08)" }}
      >
        {categorie.categorie}
      </h3>

      <div className="flex flex-col gap-1.5 mb-3">
        {categorie.items.map((item, ii) => (
          <div key={ii} className="flex items-center gap-2 group">
            <div className="w-1.5 h-1.5 flex-shrink-0" style={{ backgroundColor: "#001337" }} />
            <span className="text-sm flex-1" style={{ color: "#374151", fontFamily: "var(--font-inter)" }}>
              {item}
            </span>
            <button
              type="button"
              onClick={() => onVerwijder(catIdx, ii)}
              className="opacity-0 group-hover:opacity-100 transition-opacity"
            >
              <X size={12} style={{ color: "#dc2626" }} />
            </button>
          </div>
        ))}
      </div>

      <div className="flex gap-2">
        <input
          value={nieuw}
          onChange={(e) => setNieuw(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), voegToe())}
          placeholder="Optie toevoegen..."
          className="flex-1 px-3 py-2 text-sm outline-none"
          style={{
            backgroundColor: "rgba(0,19,55,0.03)",
            border: "1px solid rgba(0,19,55,0.1)",
            color: "#001337",
            fontFamily: "var(--font-inter)",
          }}
        />
        <button
          type="button"
          onClick={voegToe}
          disabled={!nieuw.trim()}
          className="px-3 py-2 transition-all hover:opacity-70 disabled:opacity-30"
          style={{ border: "1px solid rgba(0,19,55,0.15)", color: "#001337" }}
        >
          <Plus size={14} />
        </button>
      </div>
    </div>
  );
}
