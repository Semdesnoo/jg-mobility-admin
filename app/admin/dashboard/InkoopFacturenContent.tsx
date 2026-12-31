"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useScrollNaar } from "@/lib/use-scroll-naar";
import { Plus, Upload, Sparkles, Trash2, AlertTriangle, Check, Search, Mail, FileText, Paperclip } from "lucide-react";
import InkoopFacturenOverzicht from "./InkoopFacturenOverzicht";
import Dropdown from "./Dropdown";
import { useDialoog } from "./Dialoog";
import { inKwartaalVan, kwartaalVan, lokaleDatum } from "@/lib/factuur-periode";

type InkoopFactuur = {
  id: string; leverancier: string; factuurnummer: string;
  datum: string; vervaldatum: string;
  bedrag_incl: number; btw_bedrag: number; btw_tarief: number;
  omschrijving: string; categorie: string;
  status: "open" | "betaald"; betaald_op: string | null;
  bron: "handmatig" | "ai" | "email"; gmail_afzender: string;
  gmail_message_id: string | null; dagenOver: number | null;
};

/** Een mail die de scan bekeek, met wat ermee gebeurde. */
type Mail = {
  id: string; onderwerp: string; afzender: string; datum: string; uitslag: string;
  controleren: boolean; facturen: number; open: number;
  voorstel: Partial<InkoopFactuur>[];
};

/** Een bijlage uit de bron-e-mail (meestal de factuur-PDF van de leverancier). */
type Bijlage = { attachmentId: string; filename: string; mimeType: string; size: number };

type Overzicht = {
  facturen: InkoopFactuur[];
  openTotaal: number; openAantal: number;
  teLaatTotaal: number; teLaatAantal: number;
  binnenkortAantal: number; voorbelasting: number;
};

const CATEGORIEEN = [
  "Auto-inkoop", "Onderhoud & reparatie", "Poets & detailing", "Transport",
  "Advertentie & marketing", "Kantoor & software", "Overig",
];

const ROOD = "#b91c1c";
const GROEN = "#15803d";
const AMBER = "#b45309";

const euro = (n: number) => `€${n.toLocaleString("nl-NL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dagMaand = (datum: string) => {
  const d = new Date(datum);
  return isNaN(d.getTime()) ? datum : d.toLocaleDateString("nl-NL", { day: "numeric", month: "short" });
};
const euroKort = (n: number) => `€${Math.round(n).toLocaleString("nl-NL")}`;

const leegFormulier = () => ({
  leverancier: "", factuurnummer: "", datum: new Date().toISOString().slice(0, 10),
  vervaldatum: "", bedrag_incl: "", btw_bedrag: "", btw_tarief: "21",
  omschrijving: "", categorie: "Overig", bron: "handmatig" as InkoopFactuur["bron"],
  gmail_message_id: null as string | null, gmail_afzender: "",
});

const veldStijl: React.CSSProperties = {
  border: "1px solid rgba(0,19,55,0.15)", color: "#001337",
  fontFamily: "var(--font-inter)", backgroundColor: "#fafafa",
};
const labelStijl: React.CSSProperties = { color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" };

export default function InkoopFacturenContent({ onGewijzigd }: { onGewijzigd?: () => void }) {
  const { vraag, melden } = useDialoog();
  const [data, setData] = useState<Overzicht | null>(null);
  const [weergave, setWeergave] = useState<"open" | "betaald" | "mail" | "overzicht">("open");
  const [mails, setMails] = useState<Mail[]>([]);
  const [zoek, setZoek] = useState("");
  const [laden, setLaden] = useState(true);
  const [toonForm, setToonForm] = useState(false);
  const [form, setForm] = useState(leegFormulier);
  const [bezig, setBezig] = useState(false);
  const [aiBezig, setAiBezig] = useState(false);
  const [aiMelding, setAiMelding] = useState<string | null>(null);
  const [onzeker, setOnzeker] = useState<string[]>([]);
  const bestandRef = useRef<HTMLInputElement>(null);
  const formRef = useScrollNaar<HTMLDivElement>(toonForm);
  // Het gekozen bestand blijft hangen, zodat je zelf bepaalt of je het laat
  // uitlezen of de bedragen met de hand invult.
  const [bestand, setBestand] = useState<File | null>(null);
  const [sleep, setSleep] = useState(false);
  const [scanBezig, setScanBezig] = useState(false);
  // Voortgang van de doorlopende scan: hoeveel mails al bekeken en hoeveel er nog
  // wachten, zodat de knop een echte teller kan tonen.
  const [scanVoortgang, setScanVoortgang] = useState<{ bekeken: number; resterend: number } | null>(null);
  const [scanUitslag, setScanUitslag] = useState<{
    verwerkt?: number; nieuw?: number; resterend?: number; klaar?: boolean;
    toegevoegd?: { leverancier: string; bedrag: number; vervaldatum: string; onzeker: string[] }[];
    overgeslagen?: { onderwerp: string; reden: string }[];
    error?: string; blokkades?: string[]; ontbrekendeSleutel?: boolean; geenGmail?: boolean;
  } | null>(null);

  /**
   * `stil` haalt de gegevens op zonder de laadtoestand aan te zetten. Dat is het
   * verschil tussen "de pagina bouwt zich opnieuw op" en "er verandert stilletjes
   * een regel": bij een simpele statuswijziging hoort het scherm niet te knipperen.
   */
  const laad = useCallback(async (stil = false) => {
    if (!stil) setLaden(true);
    try {
      const [r, m] = await Promise.all([fetch("/api/admin/inkoopfacturen"), fetch("/api/admin/inkoopfacturen/mails")]);
      if (r.ok) setData(await r.json());
      if (m.ok) setMails((await m.json()).mails ?? []);
      onGewijzigd?.();
    } finally {
      if (!stil) setLaden(false);
    }
  }, [onGewijzigd]);

  useEffect(() => { laad(); }, [laad]);

  /** Stuurt het bestand naar Claude en vult het formulier met wat eruit komt. */
  const leesUit = async () => {
    if (!bestand) return;
    setAiBezig(true);
    setAiMelding(null);
    setOnzeker([]);
    try {
      const base64 = await new Promise<string>((res, rej) => {
        const lezer = new FileReader();
        lezer.onload = () => res(String(lezer.result).split(",")[1] ?? "");
        lezer.onerror = rej;
        lezer.readAsDataURL(bestand);
      });

      const r = await fetch("/api/admin/inkoopfacturen/uitlezen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bestandBase64: base64, mediaType: bestand.type, bestandsnaam: bestand.name }),
      });
      const uit = await r.json();

      if (uit.error) {
        setAiMelding(uit.ontbrekendeSleutel
          ? "ANTHROPIC_API_KEY is leeg — vul die in om facturen automatisch te laten uitlezen."
          : uit.error);
        return;
      }

      setForm({
        leverancier: uit.leverancier ?? "",
        factuurnummer: uit.factuurnummer ?? "",
        datum: uit.datum ?? "",
        vervaldatum: uit.vervaldatum ?? "",
        bedrag_incl: uit.bedrag_incl ? String(uit.bedrag_incl) : "",
        btw_bedrag: uit.btw_bedrag != null ? String(uit.btw_bedrag) : "",
        btw_tarief: uit.btw_tarief != null ? String(uit.btw_tarief) : "21",
        omschrijving: uit.omschrijving ?? "",
        categorie: uit.categorie ?? "Overig",
        // Kwam het formulier uit een mail, dan blijft die koppeling staan.
        bron: form.gmail_message_id ? "email" : "ai",
        gmail_message_id: form.gmail_message_id,
        gmail_afzender: form.gmail_afzender,
      });
      setOnzeker(Array.isArray(uit.onzeker) ? uit.onzeker : []);
      setToonForm(true);
    } catch (e) {
      setAiMelding(e instanceof Error ? e.message : String(e));
    } finally {
      setAiBezig(false);
    }
  };

  /**
   * Doorzoekt de mailbox op facturen en boekt ze in. De route verwerkt een
   * handvol mails per aanroep (Vercel kapt af op 60s); deze functie rijgt die
   * rondes aaneen tot de mailbox helemaal is nagelopen — één klik, alles erin.
   * Reeds bekeken mails worden server-side onthouden, dus de scan convergeert en
   * kost niets dubbel.
   */
  const scanEmail = async () => {
    setScanBezig(true);
    setScanUitslag(null);
    setScanVoortgang({ bekeken: 0, resterend: 0 });

    const alleToegevoegd: { leverancier: string; bedrag: number; vervaldatum: string; onzeker: string[] }[] = [];
    const alleOvergeslagen: { onderwerp: string; reden: string }[] = [];
    let bekeken = 0;

    try {
      // Harde bovengrens als vangnet: 80 rondes × 4 mails = 320, ruim boven een
      // normale mailbox. Voorkomt een oneindige lus mocht resterend ooit blijven
      // hangen.
      for (let ronde = 0; ronde < 80; ronde++) {
        const r = await fetch("/api/admin/inkoopfacturen/scan-email", { method: "POST" });
        const uit = await r.json();

        if (uit.error) {
          setScanUitslag(uit);
          setScanVoortgang(null);
          return;
        }

        alleToegevoegd.push(...(uit.toegevoegd ?? []));
        alleOvergeslagen.push(...(uit.overgeslagen ?? []));
        bekeken += uit.bekeken ?? 0;

        const resterend = uit.resterend ?? 0;
        setScanVoortgang({ bekeken, resterend });
        // Tussentijds tonen zodat de gebruiker het ziet groeien.
        setScanUitslag({
          verwerkt: alleToegevoegd.length,
          toegevoegd: alleToegevoegd,
          overgeslagen: alleOvergeslagen,
          resterend,
          klaar: false,
        });

        // Niets meer te doen, of deze ronde bekeek niets meer (geen voortgang):
        // dan zijn we klaar.
        if (resterend <= 0 || !uit.bekeken) break;
      }

      setScanUitslag({
        verwerkt: alleToegevoegd.length,
        toegevoegd: alleToegevoegd,
        overgeslagen: alleOvergeslagen,
        resterend: 0,
        klaar: true,
      });
      await laad(true);
    } catch (e) {
      setScanUitslag({ error: e instanceof Error ? e.message : String(e) });
    } finally {
      setScanBezig(false);
      setScanVoortgang(null);
    }
  };

  const bewaar = async () => {
    if (!form.leverancier.trim() || !form.bedrag_incl) return;
    setBezig(true);
    try {
      const r = await fetch("/api/admin/inkoopfacturen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          bedrag_incl: parseFloat(form.bedrag_incl) || 0,
          btw_bedrag: parseFloat(form.btw_bedrag) || 0,
          btw_tarief: parseFloat(form.btw_tarief) || 0,
        }),
      });
      if (!r.ok) throw new Error();
      setForm(leegFormulier());
      setOnzeker([]);
      setToonForm(false);
      await laad();
    } catch {
      await melden({ titel: "Opslaan is niet gelukt", tekst: "Je invoer staat er nog. Probeer het zo opnieuw." });
    } finally {
      setBezig(false);
    }
  };

  /**
   * Status omzetten zonder dat het scherm opnieuw opbouwt.
   *
   * De regel wordt meteen lokaal bijgewerkt en op de juiste plek gezet — betaalde
   * facturen bovenaan hun eigen groep, net als de server ze straks teruggeeft. De
   * server bevestigt daarna in stilte; klopt er iets niet, dan corrigeert die ronde
   * het alsnog. Zo zie je het resultaat direct in plaats van na een laadmoment.
   */
  const zetStatus = async (f: InkoopFactuur, status: "open" | "betaald") => {
    const vandaag = lokaleDatum(new Date());

    setData((vorig) => {
      if (!vorig) return vorig;
      const bijgewerkt: InkoopFactuur = {
        ...f,
        status,
        betaald_op: status === "betaald" ? vandaag : null,
      };
      const rest = vorig.facturen.filter((x) => x.id !== f.id);
      // Open blijft op zijn plek in de betaalvolgorde; betaald gaat vooraan de
      // betaalde groep staan, want dat is wat je zojuist hebt afgehandeld.
      const eersteBetaalde = rest.findIndex((x) => x.status === "betaald");
      const nieuweLijst =
        status === "betaald"
          ? eersteBetaalde === -1
            ? [...rest, bijgewerkt]
            : [...rest.slice(0, eersteBetaalde), bijgewerkt, ...rest.slice(eersteBetaalde)]
          : [bijgewerkt, ...rest];

      const open = nieuweLijst.filter((x) => x.status === "open");
      const teLaat = open.filter((x) => (x.dagenOver ?? -1) > 0);
      const rond = (n: number) => Math.round(n * 100) / 100;
      return {
        ...vorig,
        facturen: nieuweLijst,
        openAantal: open.length,
        openTotaal: rond(open.reduce((s, x) => s + x.bedrag_incl, 0)),
        teLaatAantal: teLaat.length,
        teLaatTotaal: rond(teLaat.reduce((s, x) => s + x.bedrag_incl, 0)),
      };
    });

    try {
      const r = await fetch(`/api/admin/inkoopfacturen/${f.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!r.ok) throw new Error();
      await laad(true);
    } catch {
      // Eerst de echte stand terug op het scherm, dan pas de melding eroverheen.
      await laad(true);
      await melden({ titel: "Niet opgeslagen", tekst: `${f.leverancier || "De factuur"} staat nog op ${f.status === "open" ? "openstaand" : "betaald"}. Probeer het zo opnieuw.` });
    }
  };

  /** Zet een mail alsnog om: het formulier opent met wat de scan al las. */
  const tochFactuur = (m: Mail) => {
    const v = m.voorstel[0] ?? {};
    setForm({
      ...leegFormulier(),
      leverancier: v.leverancier ?? m.afzender.replace(/<.*>/, "").replace(/"/g, "").trim(),
      factuurnummer: v.factuurnummer ?? "",
      datum: v.datum || m.datum.slice(0, 10),
      vervaldatum: v.vervaldatum ?? "",
      bedrag_incl: v.bedrag_incl ? String(v.bedrag_incl) : "",
      btw_bedrag: v.btw_bedrag ? String(v.btw_bedrag) : "",
      btw_tarief: v.btw_tarief != null ? String(v.btw_tarief) : "21",
      omschrijving: v.omschrijving ?? m.onderwerp,
      categorie: v.categorie ?? "Overig",
      bron: "email",
      gmail_message_id: m.id,
      gmail_afzender: m.afzender,
    });
    setOnzeker([]);
    setBestand(null);
    setToonForm(true);
  };

  const slaMailOver = async (m: Mail) => {
    const r = await fetch("/api/admin/inkoopfacturen/mails", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: m.id }),
    }).catch(() => null);
    if (!r?.ok) await melden({ titel: "Overslaan is niet gelukt", tekst: "Probeer het zo opnieuw." });
    await laad(true);
  };

  const verwijder = async (f: InkoopFactuur) => {
    // Factuurnummer erbij als het bekend is: bij dezelfde leverancier is dat het
    // enige waaraan je ziet welke van de twee je weggooit.
    const kenmerk = [f.factuurnummer && `factuurnummer ${f.factuurnummer}`, euro(f.bedrag_incl)]
      .filter(Boolean)
      .join(" · ");
    if (
      !(await vraag({
        titel: `Factuur van ${f.leverancier || "onbekende leverancier"} verwijderen?`,
        tekst: `${kenmerk}\n\nDe factuur verdwijnt uit de lijst en telt niet meer mee in het maand- en kwartaaloverzicht. Dit kun je niet terugdraaien.`,
        bevestig: "Verwijderen",
        gevaar: true,
      }))
    ) return;
    await fetch(`/api/admin/inkoopfacturen/${f.id}`, { method: "DELETE" });
    await laad();
  };

  // ── Bijlagen uit de bron-e-mail ──────────────────────────────────
  // De originele factuur-PDF die de leverancier meestuurde, lazy opgehaald: pas
  // bij het openklappen doen we de Gmail-call, zodat de lijst niet trager laadt.
  const [bijlageOpen, setBijlageOpen] = useState<Set<string>>(new Set());
  const [bijlageState, setBijlageState] = useState<
    Record<string, { status: "laden" | "klaar" | "leeg" | "fout"; items: Bijlage[] }>
  >({});

  const openBijlagen = async (f: InkoopFactuur) => {
    setBijlageOpen((prev) => {
      const n = new Set(prev);
      if (n.has(f.id)) n.delete(f.id);
      else n.add(f.id);
      return n;
    });
    if (!f.gmail_message_id || bijlageState[f.id]) return; // al geladen of geen mail
    setBijlageState((p) => ({ ...p, [f.id]: { status: "laden", items: [] } }));
    try {
      const r = await fetch(`/api/admin/gmail/attachments?messageId=${encodeURIComponent(f.gmail_message_id)}`);
      const uit = await r.json().catch(() => ({}));
      const items: Bijlage[] = Array.isArray(uit.bijlagen) ? uit.bijlagen : [];
      setBijlageState((p) => ({ ...p, [f.id]: { status: items.length ? "klaar" : "leeg", items } }));
    } catch {
      setBijlageState((p) => ({ ...p, [f.id]: { status: "fout", items: [] } }));
    }
  };

  const bijlageUrl = (messageId: string, b: Bijlage) =>
    `/api/admin/gmail/attachment?messageId=${encodeURIComponent(messageId)}` +
    `&attachmentId=${encodeURIComponent(b.attachmentId)}` +
    `&mimeType=${encodeURIComponent(b.mimeType)}&name=${encodeURIComponent(b.filename)}`;

  const invoer = (veld: Exclude<keyof ReturnType<typeof leegFormulier>, "gmail_message_id">) => ({
    value: form[veld] as string,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm((p) => ({ ...p, [veld]: e.target.value })),
  });

  // ── Lijsten ──────────────────────────────────────────────────────
  const term = zoek.trim().toLowerCase();
  const past = (...velden: string[]) => velden.join(" ").toLowerCase().includes(term);
  const gevonden = (data?.facturen ?? []).filter((f) =>
    past(f.leverancier, f.factuurnummer, f.omschrijving, f.categorie, f.bedrag_incl.toFixed(2).replace(".", ","), f.bedrag_incl.toFixed(2))
  );
  const openstaand = gevonden.filter((f) => f.status === "open");
  const betaald = gevonden.filter((f) => f.status === "betaald");
  // Wat je afvinkt blijft onderaan staan tot het kwartaal om is. Daarna staat het alleen nog bij Betaald.
  const nu = new Date();
  const ditKwartaal = betaald.filter((f) => inKwartaalVan(f.betaald_op, nu));
  const gevondenMails = mails
    .filter((m) => past(m.onderwerp, m.afzender, m.uitslag))
    .sort((a, b) => Number(b.controleren) - Number(a.controleren));
  const teControleren = mails.filter((m) => m.controleren).length;
  // dagenOver is positief zodra de vervaldatum voorbij is.
  const groepen: [string, InkoopFactuur[]][] = [
    ["Te laat", openstaand.filter((f) => f.dagenOver !== null && f.dagenOver > 0)],
    ["Komende 7 dagen", openstaand.filter((f) => f.dagenOver !== null && f.dagenOver <= 0 && f.dagenOver >= -7)],
    ["Later of zonder vervaldatum", openstaand.filter((f) => f.dagenOver === null || f.dagenOver < -7)],
    [`Betaald in kwartaal ${kwartaalVan(nu)}`, ditKwartaal],
  ];

  const leeg = (tekst: string) => (
    <p className="py-12 text-sm text-center" style={{ color: "rgba(0,19,55,0.62)" }}>{term ? "Niets gevonden." : tekst}</p>
  );
  const label = (tekst: string, kleur: string, vlak: string) => (
    <span className="px-2.5 py-1 text-xs font-semibold whitespace-nowrap flex-shrink-0" style={{ borderRadius: 999, color: kleur, backgroundColor: vlak }}>{tekst}</span>
  );
  const termijn = (f: InkoopFactuur) => {
    const d = f.dagenOver;
    if (f.status === "betaald") return label(f.betaald_op ? `Betaald ${dagMaand(f.betaald_op)}` : "Betaald", GROEN, "#dff3e8");
    if (d === null) return label("Geen vervaldatum", "#1d4ed8", "#e5ecfd");
    if (d > 0) return label(`${d} ${d === 1 ? "dag" : "dagen"} te laat`, ROOD, "#fde8e6");
    if (d >= -7) return label(d === 0 ? "Vervalt vandaag" : `Nog ${-d} ${d === -1 ? "dag" : "dagen"}`, "#8f4c00", "#fdefd9");
    return label(`Voor ${dagMaand(f.vervaldatum)}`, "#001337", "#e8eef9");
  };

  const factuurRij = (f: InkoopFactuur) => {
    const isBetaald = f.status === "betaald";
    return (
      <div key={f.id} className="px-2 md:px-3 py-3 flex items-center gap-x-3 gap-y-2 flex-wrap" style={{ borderBottom: "1px solid rgba(0,19,55,0.06)" }}>
        <button
          type="button"
          role="checkbox"
          aria-checked={isBetaald}
          aria-label={`${f.leverancier || "Factuur"} betaald`}
          onClick={() => zetStatus(f, isBetaald ? "open" : "betaald")}
          className="flex items-center justify-center flex-shrink-0"
          style={{ width: 44, height: 44, margin: "-6px 0 -6px -6px" }}
        >
          <span className="flex items-center justify-center" style={{ width: 26, height: 26, borderRadius: 8, border: `1.5px solid ${isBetaald ? GROEN : "#7c89a3"}`, backgroundColor: isBetaald ? GROEN : "#ffffff" }}>
            {isBetaald && <Check size={16} strokeWidth={3} color="#ffffff" />}
          </span>
        </button>
        <div className="min-w-0 flex-1 basis-[55%] md:basis-0">
          <p className="text-sm font-semibold truncate" style={{ color: "#001337" }}>{f.leverancier || "Onbekende leverancier"}</p>
          <p className="text-[13px] truncate" style={{ color: "rgba(0,19,55,0.62)" }}>
            {[f.omschrijving, f.factuurnummer, f.categorie].filter(Boolean).join(", ")}
          </p>
        </div>
        {termijn(f)}
        <div className="text-right flex-shrink-0 ml-auto md:min-w-[110px]">
          <p className="text-[15px] font-semibold" style={{ color: "#001337" }}>{euro(f.bedrag_incl)}</p>
          <p className="text-xs" style={{ color: "rgba(0,19,55,0.62)" }}>{f.btw_bedrag > 0 ? `${euro(f.btw_bedrag)} btw` : "geen btw"}</p>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {f.gmail_message_id && (
            <button type="button" onClick={() => openBijlagen(f)} aria-expanded={bijlageOpen.has(f.id)} className="flex items-center gap-1.5 px-3 py-2 text-[13px] font-semibold" style={{ backgroundColor: "#e8eef9", color: "#001337" }}>
              <Paperclip size={14} /> Bekijk
            </button>
          )}
          <button type="button" onClick={() => verwijder(f)} aria-label="Verwijderen" className="flex items-center justify-center" style={{ width: 38, height: 38, border: "1px solid rgba(185,28,28,0.25)", color: ROOD }}>
            <Trash2 size={15} />
          </button>
        </div>
        {/* Uitklap: de originele factuur-bijlage(n) uit de e-mail. w-full
            zodat het onder de regel valt (de regel is flex-wrap). */}
        {f.gmail_message_id && bijlageOpen.has(f.id) && (
          <div className="w-full mt-1.5 sm:pl-8">
            {(() => {
              const st = bijlageState[f.id];
              if (!st || st.status === "laden") {
                return (
                  <p className="text-[11px] flex items-center gap-2" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                    <span className="inline-block w-3 h-3 rounded-full border border-current border-t-transparent animate-spin" />
                    Bijlagen laden…
                  </p>
                );
              }
              if (st.status === "fout") {
                return <p className="text-[11px]" style={{ color: ROOD, fontFamily: "var(--font-inter)" }}>Kon de bijlagen niet ophalen — is Gmail nog gekoppeld?</p>;
              }
              if (st.status === "leeg") {
                return <p className="text-[11px]" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>Geen bijlage in deze e-mail — de factuur stond vermoedelijk in de tekst van de mail zelf.</p>;
              }
              return (
                <div className="flex flex-col gap-1.5">
                  {st.items.map((b) => (
                    <a
                      key={b.attachmentId}
                      href={bijlageUrl(f.gmail_message_id!, b)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-3 py-1.5 text-[11px] font-semibold transition-all hover:opacity-80 w-fit max-w-full"
                      style={{ border: "1px solid rgba(29,78,216,0.25)", color: "#1d4ed8", backgroundColor: "rgba(29,78,216,0.04)", fontFamily: "var(--font-inter)", borderRadius: "var(--radius-control, 10px)" }}
                    >
                      <FileText size={13} style={{ flexShrink: 0 }} />
                      <span className="truncate">{b.filename}</span>
                      {b.size > 0 && <span style={{ color: "rgba(0,19,55,0.62)" }}>· {(b.size / 1024).toFixed(0)} kB</span>}
                    </a>
                  ))}
                </div>
              );
            })()}
          </div>
        )}
      </div>
    );
  };

  const mailRij = (m: Mail) => (
    <div key={m.id} className="px-2 md:px-3 py-3 flex items-center gap-x-3 gap-y-2 flex-wrap" style={{ borderBottom: "1px solid rgba(0,19,55,0.06)" }}>
      <span className="text-[13px] flex-shrink-0" style={{ width: 52, color: "rgba(0,19,55,0.62)" }}>{dagMaand(m.datum)}</span>
      <div className="min-w-0 flex-1 basis-[60%] md:basis-0">
        <p className="text-sm font-semibold truncate" style={{ color: "#001337" }}>{m.onderwerp || "Zonder onderwerp"}</p>
        <p className="text-[13px]" style={{ color: "rgba(0,19,55,0.62)" }}>
          {[m.afzender.replace(/<.*>/, "").replace(/"/g, "").trim(), m.uitslag === "geboekt" ? "" : m.uitslag].filter(Boolean).join(", ")}
        </p>
      </div>
      {m.controleren
        ? label("Controleren", "#8f4c00", "#fdefd9")
        : m.facturen > 0
          ? m.open > 0 ? label("Te betalen", "#1d4ed8", "#e5ecfd") : label("Betaald", GROEN, "#dff3e8")
          : label(m.uitslag === "geboekt" ? "Uit de lijst verwijderd" : "Geen factuur", "#001337", "#e8eef9")}
      <div className="flex items-center gap-1.5 flex-wrap">
        <a href={`https://mail.google.com/mail/u/0/#all/${m.id}`} target="_blank" rel="noopener noreferrer" className="px-3 py-2 text-[13px] font-semibold" style={{ color: "#1d4ed8" }}>Open mail</a>
        {(m.controleren || m.facturen === 0) && (
          <button type="button" onClick={() => tochFactuur(m)} className="px-3 py-2 text-[13px] font-semibold" style={{ backgroundColor: m.controleren ? "#001337" : "#e8eef9", color: m.controleren ? "#ffffff" : "#001337" }}>Toch factuur</button>
        )}
        {m.controleren && (
          <button type="button" onClick={() => slaMailOver(m)} className="px-3 py-2 text-[13px] font-semibold" style={{ backgroundColor: "#e8eef9", color: "#001337" }}>Overslaan</button>
        )}
      </div>
    </div>
  );

  return (
    <div>
      <div className="px-4 md:px-8 py-4 md:py-5 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between sticky top-0 z-10" style={{ backgroundColor: "#ffffff", borderBottom: "1px solid rgba(0,19,55,0.08)", borderRadius: "var(--radius-card, 14px)" }}>
        <div>
          <h2 className="text-xl font-bold" style={{ fontFamily: "var(--font-playfair)", color: "#001337" }}>Te betalen</h2>
          <p className="text-xs mt-0.5" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
            Alles wat via de mail binnenkomt. Vink af wat je hebt betaald.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
          <button
            onClick={scanEmail}
            disabled={scanBezig}
            className="flex items-center gap-2 px-4 py-2.5 text-sm font-semibold transition-all hover:opacity-80 disabled:opacity-50"
            style={{ border: "1px solid rgba(0,19,55,0.15)", color: "#001337", fontFamily: "var(--font-inter)" }}
          >
            <Mail size={14} />
            {scanBezig
              ? scanVoortgang && scanVoortgang.bekeken > 0
                ? `Bezig… ${scanVoortgang.bekeken} bekeken${scanVoortgang.resterend > 0 ? `, nog ${scanVoortgang.resterend}` : ""}`
                : "E-mail doorzoeken…"
              : "Scan e-mail"}
          </button>
          <button
            onClick={() => { setForm(leegFormulier()); setOnzeker([]); setBestand(null); setToonForm(true); }}
            className="flex items-center gap-2 px-4 py-2.5 text-sm font-semibold transition-all hover:opacity-90"
            style={{ backgroundColor: "#001337", color: "#ffffff", fontFamily: "var(--font-inter)" }}
          >
            <Plus size={14} /> Nieuwe factuur
          </button>
        </div>
      </div>

      <div className="px-4 md:px-8 pt-4 flex items-center gap-1.5 overflow-x-auto">
        {([
          ["open", "Te betalen", data?.openAantal],
          ["betaald", "Betaald", data?.facturen.filter((f) => f.status === "betaald").length],
          ["mail", "Alles uit de mail", mails.length],
          ["overzicht", "Maand & kwartaal", undefined],
        ] as const).map(([id, label, aantal]) => (
          <button
            key={id}
            type="button"
            onClick={() => setWeergave(id)}
            className="px-4 py-2 text-[13px] font-semibold whitespace-nowrap transition-all hover:opacity-80"
            style={{
              fontFamily: "var(--font-inter)",
              color: weergave === id ? "#ffffff" : "#001337",
              backgroundColor: weergave === id ? "#001337" : "#ffffff",
              border: `1px solid ${weergave === id ? "#001337" : "rgba(0,19,55,0.15)"}`,
            }}
          >
            {label}{aantal !== undefined && <span style={{ opacity: 0.65 }}> {aantal}</span>}
          </button>
        ))}
      </div>

      {weergave === "overzicht" ? (
        <div className="p-4 md:p-8">
          <InkoopFacturenOverzicht facturen={data?.facturen ?? []} />
        </div>
      ) : (
      <div className="p-4 md:p-8 flex flex-col gap-6">

        {/* ── Bovenaan: wat moet je nog betalen ── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-1 p-6" style={{ backgroundColor: "#001337", borderRadius: "var(--radius-card, 14px)" }}>
            <p className="text-[10px] font-semibold uppercase tracking-wider mb-2" style={{ color: "rgba(255,255,255,0.75)", fontFamily: "var(--font-inter)" }}>
              Nog te betalen
            </p>
            <p className="text-4xl font-bold leading-none text-white" style={{ fontFamily: "var(--font-playfair)" }}>
              {euroKort(data?.openTotaal ?? 0)}
            </p>
            <p className="text-[11px] mt-2" style={{ color: "rgba(255,255,255,0.75)", fontFamily: "var(--font-inter)" }}>
              {data?.openAantal ?? 0} openstaande factu{(data?.openAantal ?? 0) === 1 ? "ur" : "ren"}
            </p>
          </div>
          <div className="lg:col-span-2 grid grid-cols-3 overflow-hidden" style={{ backgroundColor: "#ffffff", border: "1px solid rgba(0,19,55,0.07)", boxShadow: "0 1px 3px rgba(0,19,55,0.05)", borderRadius: "var(--radius-card, 14px)" }}>
            {[
              { label: "Te laat", waarde: euroKort(data?.teLaatTotaal ?? 0), sub: `${data?.teLaatAantal ?? 0} over de vervaldatum`, kleur: (data?.teLaatAantal ?? 0) > 0 ? ROOD : "#001337" },
              { label: "Vervalt deze week", waarde: String(data?.binnenkortAantal ?? 0), sub: "binnen 7 dagen", kleur: "#001337" },
              { label: "Voorbelasting", waarde: euroKort(data?.voorbelasting ?? 0), sub: "BTW terug te vorderen", kleur: "#001337" },
            ].map((c) => (
              <div key={c.label} className="px-3 md:px-5 py-4">
                <p className="text-[10px] font-semibold uppercase tracking-wider mb-1.5" style={labelStijl}>{c.label}</p>
                <p className="text-xl md:text-2xl font-bold leading-none" style={{ fontFamily: "var(--font-playfair)", color: c.kleur }}>{c.waarde}</p>
                <p className="text-[11px] mt-1.5" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>{c.sub}</p>
              </div>
            ))}
          </div>
        </div>

        {/* ── Uitslag van de e-mailscan ── */}
        {scanUitslag && (
          scanUitslag.error ? (
            <div className="flex items-start gap-3 px-4 py-3" style={{ backgroundColor: "#fffbeb", border: "1px solid #fde68a", borderRadius: "var(--radius-control, 10px)" }}>
              <AlertTriangle size={15} style={{ color: AMBER, flexShrink: 0, marginTop: 1 }} />
              <p className="text-[12px]" style={{ color: AMBER, fontFamily: "var(--font-inter)", lineHeight: 1.6 }}>
                {(scanUitslag.blokkades ?? [scanUitslag.error ?? ""]).map((b, i) => (
                  <span key={i} className="block">{b}</span>
                ))}
              </p>
            </div>
          ) : (
            <div className="px-4 py-3.5" style={{ backgroundColor: "#f8fafc", border: "1px solid rgba(0,19,55,0.08)", borderRadius: "var(--radius-control, 10px)" }}>
              <p className="text-[12px] font-bold" style={{ color: "#001337", fontFamily: "var(--font-inter)" }}>
                {scanUitslag.verwerkt === 0
                  ? "Geen nieuwe facturen gevonden"
                  : `${scanUitslag.verwerkt} factu${scanUitslag.verwerkt === 1 ? "ur" : "ren"} toegevoegd`}
              </p>

              {(scanUitslag.toegevoegd ?? []).map((t, i) => (
                <p key={i} className="text-[11px] mt-1.5 flex items-center gap-1.5" style={{ color: GROEN, fontFamily: "var(--font-inter)" }}>
                  <Check size={11} /> {t.leverancier} — {euro(t.bedrag)}
                  {t.vervaldatum ? ` · uiterlijk ${t.vervaldatum}` : " · geen vervaldatum gevonden"}
                  {t.onzeker.length > 0 && (
                    <span style={{ color: AMBER }}>· controleer: {t.onzeker.join(", ")}</span>
                  )}
                </p>
              ))}

              {scanUitslag.klaar && (
                <p className="text-[11px] mt-2" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                  De hele mailbox is nagelopen. Al eerder bekeken mails worden onthouden, dus een
                  volgende scan kijkt alleen naar nieuwe binnengekomen post.
                </p>
              )}

              {(scanUitslag.overgeslagen ?? []).length > 0 && (
                <button type="button" onClick={() => setWeergave("mail")} className="text-[13px] font-semibold mt-2" style={{ color: "#1d4ed8" }}>
                  {scanUitslag.overgeslagen!.length} mails niet geboekt, bekijk waarom
                </button>
              )}
            </div>
          )
        )}

        {aiMelding && (
          <div className="flex items-start gap-3 px-4 py-3" style={{ backgroundColor: "#fffbeb", border: "1px solid #fde68a", borderRadius: "var(--radius-control, 10px)" }}>
            <AlertTriangle size={15} style={{ color: AMBER, flexShrink: 0, marginTop: 1 }} />
            <p className="text-[12px]" style={{ color: AMBER, fontFamily: "var(--font-inter)", lineHeight: 1.6 }}>{aiMelding}</p>
          </div>
        )}

        {/* ── Invoerformulier ── */}
        {toonForm && (
          <div ref={formRef} style={{ backgroundColor: "#ffffff", border: "1px solid rgba(0,19,55,0.07)", boxShadow: "0 1px 3px rgba(0,19,55,0.05)", borderRadius: "var(--radius-card, 14px)", overflow: "hidden" }}>
            <div className="px-5 py-3 flex items-center gap-2" style={{ borderBottom: "1px solid rgba(0,19,55,0.06)", backgroundColor: "rgba(0,19,55,0.02)" }}>
              <p className="text-[10px] font-bold uppercase tracking-wider" style={labelStijl}>Nieuwe inkoopfactuur</p>
              {form.bron === "ai" && (
                <span className="flex items-center gap-1 px-2 py-0.5 text-[9px] font-bold" style={{ backgroundColor: "#dbeafe", color: "#1d4ed8", fontFamily: "var(--font-inter)" }}>
                  <Sparkles size={9} /> UITGELEZEN — CONTROLEER
                </span>
              )}
            </div>

            {/* Bestand importeren — optioneel. Je kunt ook gewoon typen. */}
            <div className="px-5 pt-5">
              <input
                ref={bestandRef}
                type="file"
                accept="application/pdf,image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => { const b = e.target.files?.[0]; if (b) { setBestand(b); setAiMelding(null); } }}
              />

              {!bestand ? (
                <div
                  onClick={() => bestandRef.current?.click()}
                  onDragOver={(e) => { e.preventDefault(); setSleep(true); }}
                  onDragLeave={() => setSleep(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setSleep(false);
                    const b = e.dataTransfer.files?.[0];
                    if (b) { setBestand(b); setAiMelding(null); }
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); bestandRef.current?.click(); } }}
                  className="flex flex-col items-center justify-center gap-2 py-7 cursor-pointer transition-all"
                  style={{
                    border: `1.5px dashed ${sleep ? "#1d4ed8" : "rgba(0,19,55,0.18)"}`,
                    backgroundColor: sleep ? "#eef4ff" : "#fafbfc",
                    borderRadius: "var(--radius-control, 10px)",
                  }}
                >
                  <Upload size={20} style={{ color: sleep ? "#1d4ed8" : "rgba(0,19,55,0.3)" }} />
                  <p className="text-[12px] font-semibold" style={{ color: "#001337", fontFamily: "var(--font-inter)" }}>
                    Sleep een factuur hierheen of klik om te kiezen
                  </p>
                  <p className="text-[11px]" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                    PDF of foto · optioneel — je kunt de velden ook zelf invullen
                  </p>
                </div>
              ) : (
                <div className="flex items-center gap-3 px-4 py-3 flex-wrap" style={{ border: "1px solid rgba(0,19,55,0.12)", backgroundColor: "#f8fafc", borderRadius: "var(--radius-control, 10px)" }}>
                  <FileText size={16} style={{ color: "#1d4ed8", flexShrink: 0 }} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[12px] font-bold truncate" style={{ color: "#001337", fontFamily: "var(--font-inter)" }}>
                      {bestand.name}
                    </p>
                    <p className="text-[10px]" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                      {(bestand.size / 1024).toFixed(0)} kB · geïmporteerd
                    </p>
                  </div>
                  <button
                    onClick={leesUit}
                    disabled={aiBezig}
                    className="flex items-center gap-1.5 px-3.5 py-2 text-[12px] font-semibold transition-all hover:opacity-90 disabled:opacity-50"
                    style={{ backgroundColor: "#001337", color: "#fff", fontFamily: "var(--font-inter)" }}
                  >
                    <Sparkles size={12} />
                    {aiBezig ? "Bezig met uitlezen..." : "Bedragen uitlezen"}
                  </button>
                  <button
                    onClick={() => { setBestand(null); if (bestandRef.current) bestandRef.current.value = ""; }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-[12px] font-semibold transition-all hover:opacity-70"
                    style={{ border: "1px solid rgba(0,19,55,0.12)", color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}
                  >
                    <Trash2 size={12} />
                    Verwijder
                  </button>
                </div>
              )}
            </div>

            {onzeker.length > 0 && (
              <div className="mx-5 mt-4 flex items-start gap-2.5 px-3 py-2.5" style={{ backgroundColor: "#fffbeb", border: "1px solid #fde68a", borderRadius: "var(--radius-control, 10px)" }}>
                <AlertTriangle size={13} style={{ color: AMBER, flexShrink: 0, marginTop: 1 }} />
                <p className="text-[11px]" style={{ color: AMBER, fontFamily: "var(--font-inter)", lineHeight: 1.6 }}>
                  Niet met zekerheid van de factuur af te lezen: <strong>{onzeker.join(", ")}</strong>. Die
                  velden zijn leeg gelaten in plaats van gegokt — vul ze zelf aan.
                </p>
              </div>
            )}

            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {([
                { veld: "leverancier", label: "Leverancier *", type: "text" },
                { veld: "factuurnummer", label: "Factuurnummer", type: "text" },
                { veld: "datum", label: "Factuurdatum", type: "date" },
                { veld: "vervaldatum", label: "Vervaldatum", type: "date" },
                { veld: "bedrag_incl", label: "Bedrag incl. BTW *", type: "number" },
                { veld: "btw_bedrag", label: "Waarvan BTW", type: "number" },
              ] as const).map((v) => (
                <div key={v.veld}>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider mb-1.5" style={labelStijl}>{v.label}</label>
                  <input type={v.type} step={v.type === "number" ? "0.01" : undefined} {...invoer(v.veld)} className="w-full px-3 py-2 text-sm outline-none" style={veldStijl} />
                </div>
              ))}
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider mb-1.5" style={labelStijl}>BTW-tarief</label>
                <Dropdown
                  value={form.btw_tarief}
                  onChange={(v) => setForm((p) => ({ ...p, btw_tarief: v }))}
                  options={[
                    { value: "21", label: "21%" },
                    { value: "9", label: "9%" },
                    { value: "0", label: "0% / geen BTW (marge)" },
                  ]}
                  className="px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider mb-1.5" style={labelStijl}>Categorie</label>
                <Dropdown
                  value={form.categorie}
                  onChange={(v) => setForm((p) => ({ ...p, categorie: v }))}
                  options={CATEGORIEEN.map((c) => ({ value: c, label: c }))}
                  className="px-3 py-2"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-1">
                <label className="block text-[10px] font-semibold uppercase tracking-wider mb-1.5" style={labelStijl}>Omschrijving</label>
                <input {...invoer("omschrijving")} className="w-full px-3 py-2 text-sm outline-none" style={veldStijl} />
              </div>
            </div>

            <div className="px-5 pb-5 flex items-center gap-2">
              <button
                onClick={bewaar}
                disabled={bezig || !form.leverancier.trim() || !form.bedrag_incl}
                className="px-5 py-2.5 text-sm font-semibold transition-all hover:opacity-90 disabled:opacity-40"
                style={{ backgroundColor: "#001337", color: "#ffffff", fontFamily: "var(--font-inter)" }}
              >
                {bezig ? "Opslaan..." : "Opslaan"}
              </button>
              <button
                onClick={() => { setToonForm(false); setOnzeker([]); }}
                className="px-4 py-2.5 text-sm font-semibold transition-all hover:opacity-70"
                style={{ border: "1px solid rgba(0,19,55,0.12)", color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}
              >
                Annuleren
              </button>
            </div>
          </div>
        )}

        {/* ── Mails waar de scan over twijfelt ── */}
        {weergave !== "mail" && teControleren > 0 && (
          <button type="button" onClick={() => setWeergave("mail")} className="flex items-center gap-3 px-4 py-3 text-left text-[13px] font-semibold" style={{ backgroundColor: "#fdefd9", color: "#8f4c00" }}>
            <Mail size={16} style={{ flexShrink: 0 }} />
            {teControleren === 1 ? "1 mail is misschien een factuur" : `${teControleren} mails zijn misschien een factuur`}. Bekijk ze
          </button>
        )}

        <div className="p-3 md:p-4" style={{ backgroundColor: "#ffffff", border: "1px solid rgba(0,19,55,0.07)", borderRadius: "var(--radius-card)" }}>
          <label className="flex items-center gap-2.5 px-4 mb-3" style={{ height: 44, borderRadius: 999, backgroundColor: "#f1f4fa" }}>
            <Search size={16} style={{ color: "rgba(0,19,55,0.62)", flexShrink: 0 }} />
            <input value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder="Leverancier, nummer, omschrijving of bedrag" aria-label="Zoek factuur" className="flex-1 min-w-0 text-sm outline-none bg-transparent" style={{ color: "#001337" }} />
          </label>

          {laden ? (
            <div className="flex items-center justify-center py-16" role="status" aria-label="Laden">
              <div className="w-6 h-6 rounded-full border-2 animate-spin" style={{ borderColor: "rgba(0,19,55,0.1)", borderTopColor: "#001337" }} />
            </div>
          ) : !data ? (
            <p className="py-12 text-sm text-center" style={{ color: ROOD }}>De facturen konden niet worden geladen. Ververs de pagina.</p>
          ) : weergave === "mail" ? (
            gevondenMails.length === 0 ? leeg("Nog geen mails gescand. Klik op Scan e-mail.") : gevondenMails.map(mailRij)
          ) : weergave === "betaald" ? (
            betaald.length === 0 ? leeg("Nog niets afgevinkt.") : betaald.map(factuurRij)
          ) : (
            <>
            {openstaand.length === 0 && (!term || ditKwartaal.length === 0) && leeg("Alles is betaald.")}
            {groepen.map(([titel, lijst]) => lijst.length > 0 && (
              <section key={titel} className="mb-3">
                <h3 className="flex justify-between px-2 py-2 text-sm font-semibold" style={{ color: "#001337" }}>
                  {titel} <span style={{ color: "rgba(0,19,55,0.62)" }}>{euro(lijst.reduce((s, f) => s + f.bedrag_incl, 0))}</span>
                </h3>
                {lijst.map(factuurRij)}
              </section>
            ))}
            </>
          )}
        </div>
      </div>
      )}
    </div>
  );
}
