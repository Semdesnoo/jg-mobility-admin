"use client";

import { verkleinFoto } from "@/lib/foto-verkleinen";
import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, Camera, Check, ChevronLeft, ChevronRight, Circle, Plus, Search, Sparkles, Star, Upload, X } from "lucide-react";
import type { Auto } from "@/lib/autos";
import { zonderBtw, metBtw } from "@/lib/prijs";
import { isBedrijfswagen, normaliseerBodytype } from "@/lib/voertuig";
import { useAiTaak } from "@/app/admin/dashboard/AiTaken";
import { useDialoog } from "@/app/admin/dashboard/Dialoog";
import Dropdown from "@/app/admin/dashboard/Dropdown";
import { Blok, IcoonKnop, Segment, euro } from "@/app/admin/dashboard/Administratie";
import { T, micro, klein, Field, Foutmelding, Spinner, inputStijl } from "@/app/admin/dashboard/inkoop/ui";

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

  const set = (key: keyof FormState, value: string | boolean) => {
    setError("");
    setForm((prev) => pasPrijsModusToe({ ...prev, [key]: value }));
  };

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

    const res = await fetch(`/api/admin/rdw-lookup?kenteken=${encodeURIComponent(form.kenteken)}`).catch(() => null);
    const data = await res?.json().catch(() => null);

    if (!res?.ok || !data) {
      setRdwError(data?.error ?? "De RDW is niet bereikbaar. Probeer het opnieuw of vul de gegevens zelf in.");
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
      apk: data.apk && data.apk !== "Onbekend" ? data.apk : form.apk,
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
    const nieuw = Array.from(files).filter((file) => file.type.startsWith("image/"));
    // Reset de input meteen (de File-objecten zitten al in `nieuw`), anders vuurt onChange
    // niet wanneer je later exact hetzelfde bestand opnieuw kiest — dan lijkt de upload kapot.
    if (fotoInputRef.current) fotoInputRef.current.value = "";
    setFotos((prev) => [...prev, ...nieuw.map((file) => ({ kind: "nieuw" as const, file, preview: URL.createObjectURL(file) }))]);
  };

  const verwijderFoto = (index: number) => {
    setFotos((prev) => prev.filter((_, i) => i !== index));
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

    if (!form.merk || !form.model || !form.prijs || !form.km) {
      setError("Vul minimaal merk, model, prijs en kilometerstand in.");
      springNaar(!form.merk || !form.model ? "kenmerken" : "prijs");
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
        prijs: form.prijsExclBtw ? metBtw(Number(form.prijs)) : Number(form.prijs),
        km: Number(form.km),
        bouwjaar: Number(form.bouwjaar),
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

      router.push(VOORRAAD);
      router.refresh();
    } catch (err) {
      setError(`De auto is niet opgeslagen: ${err instanceof Error ? err.message : String(err)}`);
      setOpslaan(false);
    }
  };

  // Wat er nog moet gebeuren; een klik brengt je naar het juiste blok.
  const punten = [
    { label: "Kenteken", klaar: !!form.kenteken, naar: "kenteken" },
    { label: "Merk en model", klaar: !!form.merk && !!form.model, naar: "kenmerken", verplicht: true },
    { label: "Vraagprijs", klaar: !!form.prijs, naar: "prijs", verplicht: true },
    { label: "Kilometerstand", klaar: !!form.km, naar: "prijs", verplicht: true },
    { label: "Foto's", klaar: fotos.length > 0, naar: "fotos" },
    { label: "APK", klaar: !!form.apk && form.apk !== "Onbekend", naar: "kenmerken" },
    { label: "Omschrijving", klaar: !!form.omschrijving, naar: "omschrijving" },
    { label: "Uitrusting", klaar: opties.some((o) => o.items.length), naar: "uitrusting" },
    { label: "Chassisnummer", klaar: form.vin.length === 17, naar: "kenteken" },
  ];
  const aantalKlaar = punten.filter((p) => p.klaar).length;
  const springNaar = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  type TekstVeld = { [K in keyof FormState]: FormState[K] extends string ? K : never }[keyof FormState];
  const tekst = (veld: TekstVeld, label: string, plaats: string, extra: React.InputHTMLAttributes<HTMLInputElement> & { hint?: React.ReactNode } = {}) => {
    const { hint, ...invoer } = extra;
    return (
      <Field label={label} hint={hint}>
        <input value={form[veld]} onChange={(e) => set(veld, e.target.value)} placeholder={plaats} style={INVOER} {...invoer} />
      </Field>
    );
  };
  // Een waarde die we niet kennen blijft als keuze staan, anders lijkt het veld leeg.
  const keuze = (veld: TekstVeld, label: string, waarden: string[]) => (
    <Groep label={label}>
      <Dropdown value={form[veld]} onChange={(v) => set(veld, v)} style={KIES} options={(!form[veld] || waarden.includes(form[veld]) ? waarden : [...waarden, form[veld]]).map((w) => ({ value: w, label: w }))} />
    </Groep>
  );

  const hoofdfoto = fotos[0] && (fotos[0].kind === "bestaand" ? fotos[0].url : fotos[0].preview);
  const naam = `${form.merk} ${form.model}`.trim();
  const prijs = Number(form.prijs) || 0;
  const opslaanTekst = opslaan ? "Opslaan…" : isBewerken ? "Wijzigingen opslaan" : "Auto opslaan";
  const GRID = "grid grid-cols-1 sm:grid-cols-2 gap-4";

  return (
    <div className="jg-app h-dvh overflow-y-auto jg-scroll">
      <header className="sticky top-0 z-40" style={{ backgroundColor: "#edf3fb", borderBottom: `1px solid ${T.line}` }}>
        <div className="flex items-center gap-3 px-4 md:px-8 py-3" style={BREED}>
          <Link href={VOORRAAD} aria-label="Terug naar de voorraad" className="inline-flex items-center justify-center flex-shrink-0" style={{ width: 44, height: 44, backgroundColor: T.paper, color: T.navy, border: `1px solid ${T.line2}`, borderRadius: "var(--radius-control)" }}><ArrowLeft size={17} /></Link>
          <div className="flex-1 min-w-0">
            <h1 className="text-lg md:text-xl font-semibold tracking-tight truncate" style={{ color: T.navy }}>{naam || (isBewerken ? "Auto bewerken" : "Nieuwe auto")}</h1>
            <p className="truncate" style={klein()}>{isBewerken ? "Auto bewerken" : "Begin met het kenteken, de rest vullen we zoveel mogelijk in"}</p>
          </div>
          <button form="auto-form" type="submit" disabled={opslaan} className="hidden md:inline-flex items-center justify-center gap-2 px-6 text-sm font-semibold disabled:opacity-50" style={OPSLAAN}><Check size={16} /> {opslaanTekst}</button>
        </div>
        {error && <div role="alert" className="px-4 md:px-8 pb-3" style={BREED}><Foutmelding>{error}</Foutmelding></div>}
      </header>

      <form id="auto-form" onSubmit={slaOp} noValidate className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_330px] gap-4 px-4 md:px-8 py-5" style={BREED}>
        <div className="flex flex-col gap-4 min-w-0">
          {aiKlaarstaand && (
            <div className="flex flex-wrap items-center justify-between gap-3 p-4" style={{ backgroundColor: T.tintGroen, borderRadius: "var(--radius-card)" }}>
              <p className="text-sm font-semibold" style={{ color: "#166534" }}>De AI-tekst voor dit kenteken staat klaar.</p>
              <button type="button" onClick={() => pasAiToe(aiKlaarstaand)} className="inline-flex items-center gap-2 px-4 text-sm font-semibold" style={{ minHeight: 42, backgroundColor: "#166534", color: "#ffffff" }}><Sparkles size={15} /> Invullen</button>
            </div>
          )}

          <Deel id="kenteken" titel="Kenteken" sub="De RDW vult de gegevens in, daarna schrijft AI de tekst en de uitrusting.">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="flex flex-1 overflow-hidden" style={{ border: "2px solid #111827", borderRadius: 12, backgroundColor: "#f7c600" }}>
                <span className="flex items-end justify-center pb-1.5 text-[11px] font-bold" style={{ width: 32, backgroundColor: "#1d4ed8", color: "#ffffff" }} aria-hidden>NL</span>
                <input
                  value={form.kenteken}
                  onChange={(e) => set("kenteken", e.target.value.toUpperCase())}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); zoekKenteken(); } }}
                  placeholder="AB-123-C"
                  aria-label="Kenteken"
                  autoComplete="off"
                  className="flex-1 min-w-0 px-3 text-center font-bold outline-none bg-transparent"
                  style={{ minHeight: 52, fontSize: 24, letterSpacing: "0.08em", color: "#111827", borderRadius: 0 }}
                />
              </div>
              <button type="button" onClick={zoekKenteken} disabled={rdwLoading || aiLoading || !form.kenteken.trim()} className="inline-flex items-center justify-center gap-2 px-6 text-sm font-semibold disabled:opacity-40" style={{ minHeight: 52, backgroundColor: T.navy, color: "#ffffff" }}>
                {rdwLoading || aiLoading ? <Spinner size={15} tone="donker" /> : <Search size={16} />} {rdwLoading ? "RDW zoeken…" : aiLoading ? "AI schrijft…" : "Gegevens ophalen"}
              </button>
            </div>
            {(rdwError || aiFout) && <div className="mt-3"><Foutmelding>{rdwError || aiFout}</Foutmelding></div>}
            <div className="mt-4">
              {tekst("vin", "Chassisnummer (VIN)", "WVWZZZAUZFW123456", {
                maxLength: 17,
                autoComplete: "off",
                onChange: (e) => set("vin", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 17)),
                hint: form.vin && form.vin.length !== 17
                  ? <span style={{ color: T.amber }}>Een VIN heeft 17 tekens, dit zijn er {form.vin.length}. Opslaan kan wel.</span>
                  : "Staat op het kentekenbewijs. Alleen voor jou, komt nooit op de website.",
              })}
            </div>
          </Deel>

          <Deel id="fotos" titel={`Foto's (${fotos.length})`} sub="De eerste foto is de hoofdfoto op de website.">
            <button
              type="button"
              onClick={() => fotoInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); handleFotos(e.dataTransfer.files); }}
              className="w-full flex flex-col items-center justify-center gap-1 p-6 transition-colors hover:bg-[#edf2fb]"
              style={{ border: `2px dashed ${T.ink(0.22)}`, borderRadius: 14, color: T.navy }}
            >
              <Upload size={22} />
              <span className="text-sm font-semibold mt-1">Foto&apos;s toevoegen</span>
              <span style={klein()}>Kies er meerdere tegelijk of sleep ze hierheen</span>
            </button>
            <input ref={fotoInputRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => handleFotos(e.target.files)} />
            {fotos.length > 0 && (
              <div className="grid gap-2.5 mt-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))" }}>
                {fotos.map((item, i) => {
                  const src = item.kind === "bestaand" ? item.url : item.preview;
                  return (
                    <div
                      key={src}
                      draggable
                      onDragStart={() => setDragIndex(i)}
                      onDragOver={(e) => { e.preventDefault(); setDragOverIndex(i); }}
                      onDrop={(e) => { e.preventDefault(); if (dragIndex !== null) verplaatsFoto(dragIndex, i); setDragIndex(null); setDragOverIndex(null); }}
                      onDragEnd={() => { setDragIndex(null); setDragOverIndex(null); }}
                      className={`relative overflow-hidden cursor-grab active:cursor-grabbing ${i === 0 ? "col-span-2 row-span-2" : ""}`}
                      style={{ aspectRatio: "4 / 3", borderRadius: 12, backgroundColor: "#dce4f2", opacity: dragIndex === i ? 0.4 : 1, outline: dragOverIndex === i && dragIndex !== null && dragIndex !== i ? `3px solid ${T.blauw}` : undefined }}
                    >
                      {item.kind === "bestaand"
                        ? <Image src={src} alt={`Foto ${i + 1}`} fill sizes={i === 0 ? "400px" : "200px"} className="object-cover pointer-events-none" />
                        // Nieuwe foto = lokaal voorbeeld; dat kan niet via de optimizer.
                        // eslint-disable-next-line @next/next/no-img-element
                        : <img src={src} alt={`Foto ${i + 1}`} className="w-full h-full object-cover pointer-events-none" />}
                      <span className="absolute top-2 left-2 px-2 py-0.5 text-xs font-semibold" style={{ borderRadius: 999, backgroundColor: i === 0 ? T.navy : "rgba(0,19,55,0.65)", color: "#ffffff" }}>{i === 0 ? "Hoofdfoto" : i + 1}</span>
                      <FotoKnop label={`Foto ${i + 1} verwijderen`} plek="top-1.5 right-1.5" onClick={() => verwijderFoto(i)}><X size={15} /></FotoKnop>
                      {/* Slepen werkt niet op een telefoon, deze knoppen wel. */}
                      {i > 0 && <FotoKnop label={`Foto ${i + 1} naar voren`} plek="bottom-1.5 left-1.5" onClick={() => verplaatsFoto(i, i - 1)}><ChevronLeft size={16} /></FotoKnop>}
                      {i > 0 && <FotoKnop label={`Foto ${i + 1} als hoofdfoto`} plek="bottom-1.5 left-1/2 -translate-x-1/2" onClick={() => verplaatsFoto(i, 0)}><Star size={15} /></FotoKnop>}
                      {i < fotos.length - 1 && <FotoKnop label={`Foto ${i + 1} naar achteren`} plek="bottom-1.5 right-1.5" onClick={() => verplaatsFoto(i, i + 1)}><ChevronRight size={16} /></FotoKnop>}
                    </div>
                  );
                })}
              </div>
            )}
          </Deel>

          <Deel id="prijs" titel="Prijs en kilometerstand">
            <div className={GRID}>
              {tekst("prijs", "Vraagprijs in euro (verplicht)", "15000", { type: "number", min: 0, inputMode: "numeric", style: { ...INVOER, fontSize: 20, fontWeight: 600 } })}
              {tekst("km", "Kilometerstand (verplicht)", "85000", { type: "number", min: 0, inputMode: "numeric", style: { ...INVOER, fontSize: 20, fontWeight: 600 } })}
              <Groep label="Soort auto">
                <Segment label="Btw of marge" gekozen={form.btw} kies={(v) => set("btw", v)} opties={[{ id: "Marge", label: "Marge" }, { id: "BTW-auto", label: "Btw-auto" }]} />
              </Groep>
              <Groep label="Prijs op de website">
                <Segment label="Prijs met of zonder btw" gekozen={form.prijsExclBtw ? "excl" : "incl"} kies={(v) => zetPrijsModus(v === "excl")} opties={[{ id: "incl", label: "Inclusief btw" }, { id: "excl", label: "Exclusief btw" }]} />
              </Groep>
            </div>
            <p className="mt-3" style={klein()}>
              {form.btw === "Marge"
                ? "Bij een margeauto is er geen btw om apart te tonen."
                : prijs > 0
                  ? form.prijsExclBtw ? `Dat is ${euro(metBtw(prijs))} inclusief btw.` : `Dat is ${euro(zonderBtw(prijs))} exclusief btw.`
                  : "Kies je Bestelauto als carrosserie, dan gaat de prijs vanzelf op exclusief btw."}
            </p>
          </Deel>

          <Deel id="kenmerken" titel="Kenmerken">
            <div className={GRID}>
              {tekst("merk", "Merk (verplicht)", "Volkswagen")}
              {tekst("model", "Model (verplicht)", "Golf 1.5 TSI")}
              <div className="sm:col-span-2">{tekst("versie", "Uitvoering", "150 pk | Navi | ACC", { hint: "Deze regel staat onder de naam op de website." })}</div>
              {tekst("bouwjaar", "Bouwjaar", "2020", { type: "number", inputMode: "numeric" })}
              {tekst("apk", "APK tot", "06-2027")}
              {keuze("brandstof", "Brandstof", ["Benzine", "Diesel", "Elektrisch", "Hybride", "Hybride (Plug-in)", "LPG"])}
              {keuze("transmissie", "Transmissie", geldigeTransmissies)}
              {keuze("bodytype", "Carrosserie", CARROSSERIEEN)}
              {tekst("vermogen", "Vermogen", "150 pk")}
              {tekst("kleur", "Kleur", "Zwart")}
              {tekst("kleurExterieur", "Volledige kleurnaam", "Sapphire Black metallic")}
              {tekst("bekleding", "Bekleding", "Leder")}
            </div>
            {isBedrijfswagen(form.bodytype) && (
              <div className="mt-5 pt-5" style={{ borderTop: `1px solid ${T.line}` }}>
                <h3 className="text-sm font-semibold" style={{ color: T.navy }}>Bedrijfswagen</h3>
                <p className="mb-3" style={klein()}>Wat je leeg laat, staat op de website als &quot;Op aanvraag&quot;.</p>
                <div className={GRID}>
                  {tekst("laadruimte", "Laadruimte", "L 3,40 × B 1,78 × H 1,90 m")}
                  {tekst("laadvermogen", "Laadvermogen", "1.180 kg")}
                  {tekst("trekgewicht", "Trekgewicht", "2.000 kg geremd")}
                  {tekst("euroklasse", "Euro-emissieklasse", "Euro 6")}
                </div>
              </div>
            )}
          </Deel>

          <Deel id="omschrijving" titel="Omschrijving" sub="Schrijf zelf, of laat AI een voorstel maken." rechts={
            <button type="button" onClick={() => genereerAI()} disabled={aiLoading || !form.merk} className="inline-flex items-center gap-2 px-4 text-[13px] font-semibold disabled:opacity-40" style={{ minHeight: 42, backgroundColor: "#e8eef9", color: T.navy }}>
              {aiLoading ? <Spinner size={14} /> : <Sparkles size={15} />} {aiLoading ? "AI schrijft…" : "Laat AI schrijven"}
            </button>
          }>
            <textarea aria-label="Omschrijving" value={form.omschrijving} onChange={(e) => set("omschrijving", e.target.value)} rows={9} placeholder="Vertel wat deze auto bijzonder maakt." style={{ ...INVOER, lineHeight: 1.65, resize: "vertical", opacity: aiLoading ? 0.5 : 1 }} />
          </Deel>

          <Deel id="uitrusting" titel="Uitrusting" sub="Staat per groep op de autopagina." rechts={
            <button type="button" onClick={voegCategorieToe} className="inline-flex items-center gap-2 px-4 text-[13px] font-semibold" style={{ minHeight: 42, color: T.navy, border: `1px solid ${T.line2}` }}><Plus size={15} /> Groep</button>
          }>
            {aiLoading ? <p className="flex items-center gap-2 py-6" style={klein()}><Spinner size={15} /> AI zoekt de uitrusting van dit model op…</p> : (
              <div className="flex flex-col gap-5">
                {opties.map((o, i) => <Uitrusting key={`${i}-${o.categorie}`} groep={o} voegToe={(item) => voegItemToe(i, item)} verwijder={(j) => verwijderItem(i, j)} />)}
              </div>
            )}
          </Deel>

          <Deel id="extra" titel="Extra informatie" sub="Niet verplicht. Wat je leeg laat, komt niet op de website.">
            <div className={GRID}>
              <Groep label="Tellerstand volgens NAP">
                <Dropdown value={form.nap} onChange={(v) => set("nap", v)} style={KIES} options={[{ value: "", label: "Niet gecontroleerd" }, { value: "Logisch", label: "Logisch" }, { value: "Onlogisch", label: "Onlogisch" }, ...(["", "Logisch", "Onlogisch"].includes(form.nap) ? [] : [{ value: form.nap, label: form.nap }])]} />
              </Groep>
              <Groep label="Financial lease">
                <Segment label="Financial lease" gekozen={form.leaseMogelijk ? "ja" : "nee"} kies={(v) => set("leaseMogelijk", v === "ja")} opties={[{ id: "ja", label: "Mogelijk" }, { id: "nee", label: "Niet tonen" }]} />
              </Groep>
              {tekst("onderhoudshistorie", "Onderhoud", "Dealeronderhouden, boekjes aanwezig")}
              {tekst("video", "Link naar video", "https://….mp4", {
                onChange: (e) => set("video", e.target.value.trim()),
                // De website speelt alleen een videobestand af; een YouTube-pagina blijft zwart.
                hint: /youtube\.com|youtu\.be|vimeo\.com/i.test(form.video)
                  ? <span style={{ color: T.amber }}>YouTube en Vimeo werken hier niet. Gebruik een link die eindigt op .mp4.</span>
                  : "Een directe link naar een .mp4-bestand.",
              })}
              <div className="sm:col-span-2">
                <Field label="Gebruikssporen en bijzonderheden">
                  <textarea value={form.bijzonderheden} onChange={(e) => set("bijzonderheden", e.target.value)} rows={3} placeholder="Krasje op de achterbumper, verder keurig." style={{ ...INVOER, lineHeight: 1.65, resize: "vertical" }} />
                </Field>
              </div>
            </div>
          </Deel>
        </div>

        <aside className="lg:sticky lg:top-[86px] self-start w-full flex flex-col gap-4 lg:max-h-[calc(100dvh-104px)] lg:overflow-y-auto jg-scroll">
          <section className="overflow-hidden flex-shrink-0" style={{ backgroundColor: T.paper, border: `1px solid ${T.line}`, borderRadius: "var(--radius-card)" }}>
            <div className="relative flex items-center justify-center" style={{ height: 176, backgroundColor: "#dce4f2" }}>
              {!hoofdfoto ? <Camera size={26} color={T.navy} style={{ opacity: 0.45 }} />
                : fotos[0].kind === "bestaand" ? <Image src={hoofdfoto} alt="" fill sizes="400px" className="object-cover" />
                // eslint-disable-next-line @next/next/no-img-element
                : <img src={hoofdfoto} alt="" className="w-full h-full object-cover" />}
            </div>
            <div className="p-4">
              <p className="text-base font-semibold truncate" style={{ color: T.navy }}>{naam || "Nog geen auto"}</p>
              <p className="truncate" style={klein()}>{[form.bouwjaar, form.km && `${Number(form.km).toLocaleString("nl-NL")} km`, form.brandstof].filter(Boolean).join(" · ")}</p>
              <p className="text-xl font-semibold mt-1" style={{ color: T.navy }}>{prijs ? `${euro(prijs)}${form.prijsExclBtw ? " excl. btw" : ""}` : "Nog geen prijs"}</p>
            </div>
          </section>
          <div className="flex-shrink-0"><Blok titel="Status">
            <Segment label="Status" gekozen={status} kies={setStatus} opties={[{ id: "beschikbaar", label: "Te koop", kleur: T.groen }, { id: "gereserveerd", label: "Gereserv.", kleur: T.amber }, { id: "verkocht", label: "Verkocht", kleur: T.blauw }]} />
            <p className="mt-4 mb-1.5" style={{ ...klein(), fontWeight: 600 }}>Op de website</p>
            <Segment label="Op de website" gekozen={form.verborgen ? "nee" : "ja"} kies={(v) => set("verborgen", v === "nee")} opties={[{ id: "ja", label: "Zichtbaar" }, { id: "nee", label: "Verborgen" }]} />
          </Blok></div>
          <div className="flex-shrink-0"><Blok titel="Is alles ingevuld?" sub={`${aantalKlaar} van ${punten.length} klaar`}>
            <div className="mb-3" style={{ height: 8, borderRadius: 999, backgroundColor: T.ink(0.07) }}><div style={{ width: `${(aantalKlaar / punten.length) * 100}%`, height: "100%", borderRadius: 999, backgroundColor: T.groen }} /></div>
            {punten.map((p) => (
              <button key={p.label} type="button" onClick={() => springNaar(p.naar)} className="w-full flex items-center gap-2.5 py-1.5 text-left text-[13px]" style={{ color: p.klaar ? T.ink(0.62) : T.navy, fontWeight: p.klaar ? 400 : 600 }}>
                {p.klaar ? <Check size={16} color={T.groen} /> : <Circle size={16} color={p.verplicht ? T.rood : T.ink(0.4)} />}
                {p.label}{!p.klaar && p.verplicht ? " (verplicht)" : ""}
              </button>
            ))}
          </Blok></div>
        </aside>
      </form>

      <div className="md:hidden sticky bottom-0 z-40 flex items-center gap-3 px-4 pt-2" style={{ height: "var(--onderbalk)", paddingBottom: "calc(8px + env(safe-area-inset-bottom, 0px))", backgroundColor: T.paper, borderTop: `1px solid ${T.line2}` }}>
        <span className="flex-shrink-0" style={klein()}>{aantalKlaar} van {punten.length} klaar</span>
        <button form="auto-form" type="submit" disabled={opslaan} className="flex-1 inline-flex items-center justify-center gap-2 text-sm font-semibold disabled:opacity-50" style={OPSLAAN}><Check size={16} /> {opslaanTekst}</button>
      </div>
    </div>
  );
}

// ── Hulpcomponenten ──

const VOORRAAD = "/admin/dashboard?tab=voorraad";
// Inline, want de regel `* { max-width: 100% }` in globals.css wint van de max-w-klassen.
const BREED: React.CSSProperties = { maxWidth: 1280, margin: "0 auto", width: "100%" };
const INVOER: React.CSSProperties = { ...inputStijl, minHeight: 44, fontSize: 14, backgroundColor: T.paper };
const KIES: React.CSSProperties = { minHeight: 44, paddingLeft: 12, borderColor: T.line2 };
const OPSLAAN: React.CSSProperties = { minHeight: 44, backgroundColor: T.navy, color: "#ffffff" };

function Deel({ id, ...blok }: { id: string } & React.ComponentProps<typeof Blok>) {
  return <div id={id} style={{ scrollMarginTop: 84 }}><Blok {...blok} /></div>;
}

/** Zelfde uiterlijk als Field, voor keuzes die geen gewoon invoerveld zijn. */
function Groep({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label} className="min-w-0">
      <span className="block mb-1.5" style={micro()}>{label}</span>
      {children}
    </div>
  );
}

function FotoKnop({ label, plek, onClick, children }: { label: string; plek: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className={`absolute ${plek} inline-flex items-center justify-center transition-opacity hover:opacity-85`} style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: "rgba(255,255,255,0.92)", color: T.navy }}>
      {children}
    </button>
  );
}

function Uitrusting({ groep, voegToe, verwijder }: { groep: Optie; voegToe: (item: string) => void; verwijder: (i: number) => void }) {
  const [nieuw, setNieuw] = useState("");
  const bewaar = () => { voegToe(nieuw); setNieuw(""); };
  return (
    <div>
      <h3 className="text-sm font-semibold mb-2" style={{ color: T.navy }}>{groep.categorie}</h3>
      {groep.items.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-2.5">
          {groep.items.map((item, i) => (
            <span key={i} className="inline-flex items-center gap-1 pl-3 text-[13px]" style={{ backgroundColor: "#e8eef9", color: T.navy, borderRadius: 14 }}>
              <span className="py-1.5">{item}</span>
              <button type="button" aria-label={`${item} verwijderen`} onClick={() => verwijder(i)} className="inline-flex items-center justify-center flex-shrink-0" style={{ width: 36, height: 36 }}><X size={14} /></button>
            </span>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <input value={nieuw} onChange={(e) => setNieuw(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); bewaar(); } }} placeholder="Optie toevoegen" aria-label={`Optie toevoegen bij ${groep.categorie}`} style={INVOER} />
        <IcoonKnop label={`Toevoegen aan ${groep.categorie}`} uit={!nieuw.trim()} onClick={bewaar}><Plus size={16} /></IcoonKnop>
      </div>
    </div>
  );
}
