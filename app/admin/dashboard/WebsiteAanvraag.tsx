"use client";

import { useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import {
  ArrowLeftRight, CalendarCheck, CalendarDays, Calculator, Check, ChevronLeft, ChevronRight, CircleHelp, Download,
  Handshake, Mail, MessageCircle, Phone, Search, X,
} from "lucide-react";
import { T, klein, body, Panel } from "./inkoop/ui";
import { Autofoto, Gegevens, euro } from "./Administratie";

/** Een aanvraag die iemand zelf op de website invulde: wie, wat, alle antwoorden en de foto's. */

export const SOORT: Record<string, { label: string; Icon: typeof Mail; kleur: string }> = {
  afspraak: { label: "Afspraak", Icon: CalendarDays, kleur: "#7c3aed" },
  taxatie: { label: "Taxatie", Icon: Calculator, kleur: "#0d9488" },
  inruil: { label: "Inruil", Icon: ArrowLeftRight, kleur: "#1d4ed8" },
  consignatie: { label: "Consignatie", Icon: Handshake, kleur: "#b45309" },
  zoekopdracht: { label: "Zoekopdracht", Icon: Search, kleur: "#be185d" },
  vraag: { label: "Vraag", Icon: CircleHelp, kleur: "#475569" },
};

type Bron = {
  naam: string; telefoon: string; email: string; onderwerp: string; aangemaakt: string; status: string;
  kenteken: string; auto_naam: string; inruil: string; bod: string; bericht: string; interesse: string; notitie: string;
  soort: string; gegevens: { regels: [string, string][]; dag: string; tijd: string } | null; fotos: string[];
};

/** Aanvragen van voor de vernieuwing hebben geen soort. Dan zegt het onderwerp genoeg. */
export function soortVan(a: { soort: string; onderwerp: string }): string {
  if (a.soort) return a.soort;
  return /taxatieaanvraag/i.test(a.onderwerp) ? "taxatie" : /inruilaanvraag/i.test(a.onderwerp) ? "inruil" : "";
}

const cijfers = (tel: string) => tel.replace(/\D/g, "").replace(/^00/, "").replace(/^0/, "31");
const dagTekst = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long" });

export function FotoRaster({ fotos, naam }: { fotos: string[]; naam: string }) {
  const venster = useRef<HTMLDialogElement>(null);
  const [nr, setNr] = useState(0);
  if (!fotos.length) return null;
  const stap = (n: number) => setNr((i) => (i + n + fotos.length) % fotos.length);
  const knop = "flex items-center justify-center flex-shrink-0 transition-opacity hover:opacity-80";
  const wit = { width: 44, height: 44, backgroundColor: "#ffffff", color: T.navy };
  return (
    <>
      <div className="grid gap-2" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(120px, 1fr))" }}>
        {fotos.map((u, i) => (
          <button key={u} type="button" aria-label={`Foto ${i + 1} groot bekijken`} onClick={() => { setNr(i); venster.current?.showModal(); }} className="relative overflow-hidden transition-opacity hover:opacity-85" style={{ aspectRatio: "4 / 3", backgroundColor: "#dce4f2" }}>
            <Image src={u} alt="" fill sizes="200px" className="object-cover" />
          </button>
        ))}
      </div>
      <dialog
        ref={venster}
        aria-label={`Foto's van ${naam}`}
        onKeyDown={(e) => { if (e.key === "ArrowLeft") stap(-1); if (e.key === "ArrowRight") stap(1); }}
        className="m-auto p-0 backdrop:bg-black/80"
        style={{ width: "min(1200px, 96vw)", height: "min(860px, 92dvh)", maxHeight: "none", backgroundColor: "transparent" }}
      >
        <div className="flex h-full flex-col gap-3">
          <div className="relative flex-1 min-h-0">
            <Image src={fotos[nr]} alt={`Foto ${nr + 1} van ${naam}`} fill unoptimized className="object-contain" />
          </div>
          <div className="flex items-center justify-center gap-2">
            <button type="button" aria-label="Vorige foto" onClick={() => stap(-1)} className={knop} style={wit}><ChevronLeft size={20} /></button>
            <span className="px-2 text-sm font-semibold text-white" aria-live="polite">{nr + 1} van {fotos.length}</span>
            <button type="button" aria-label="Volgende foto" onClick={() => stap(1)} className={knop} style={wit}><ChevronRight size={20} /></button>
            <a href={fotos[nr]} target="_blank" rel="noopener noreferrer" aria-label="Foto op ware grootte openen" className={knop} style={{ ...wit, borderRadius: "var(--radius-control, 10px)" }}><Download size={18} /></a>
            <button type="button" aria-label="Sluiten" onClick={() => venster.current?.close()} className={knop} style={wit}><X size={20} /></button>
          </div>
        </div>
      </dialog>
    </>
  );
}

export default function WebsiteAanvraag({ a, auto, patch, onFout, children }: {
  a: Bron;
  /** De auto uit onze voorraad waar het over gaat. */
  auto?: { merk?: string; model?: string; kenteken?: string; prijs?: number; verkocht?: boolean; fotos?: string[] };
  patch: (velden: Record<string, unknown>) => Promise<boolean>;
  onFout: (s: string) => void;
  /** De statusknoppen. */
  children: ReactNode;
}) {
  const [bezig, setBezig] = useState(false);
  // Lukt de afspraak wel maar de status niet, dan mag een tweede klik hem niet dubbel in de agenda zetten.
  const staatErin = useRef(false);
  const s = SOORT[soortVan(a)] ?? { label: "Website", Icon: Mail, kleur: T.navy };
  const wie = a.naam || a.email || a.telefoon || "Naamloos";
  const regels: [string, string][] = a.gegevens?.regels ?? [
    ["Kenteken", a.kenteken], ["Auto", a.inruil], ["Bedrag in gedachten", a.bod], ["Interesse in", a.auto_naam || a.interesse], ["Bericht", a.bericht],
  ];
  const lang = ["Vraag", "Bijzonderheden", "Extra wensen", "Bericht"];
  const kort = regels.filter(([l]) => !lang.includes(l) && !["Naam", "Telefoon", "E-mail"].includes(l));
  const teksten = regels.filter(([l, w]) => lang.includes(l) && w);
  const { dag = "", tijd = "" } = a.gegevens ?? {};
  const moment = dag ? `${dagTekst(dag)} om ${tijd}` : "";
  const waarvoor = regels.find(([l]) => l === "Waarvoor")?.[1] ?? "";

  const inAgenda = async () => {
    setBezig(true);
    try {
      const res = staatErin.current ? null : await fetch("/api/admin/afspraken", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          datum: dag, tijd, type: waarvoor || "Afspraak", klant_naam: a.naam, klant_telefoon: a.telefoon, klant_email: a.email,
          auto_naam: a.auto_naam, notitie: [`${tijd} ${wie}`, waarvoor, a.auto_naam || a.kenteken, a.telefoon].filter(Boolean).join(", "), status: "gepland",
        }),
      });
      if (res && !res.ok) throw new Error();
      staatErin.current = true;
      await patch({ status: "afspraak" });
    } catch {
      onFout("De afspraak kon niet in de agenda worden gezet. Probeer het nog eens.");
    } finally {
      setBezig(false);
    }
  };

  const actie = "inline-flex items-center justify-center gap-2 px-4 text-sm font-semibold transition-opacity hover:opacity-85 disabled:opacity-50";
  const vol = { minHeight: 46, borderRadius: "var(--radius-control, 10px)", backgroundColor: "#ffffff", color: T.navy };
  const rand = { ...vol, backgroundColor: "transparent", color: "#ffffff", border: "1px solid rgba(255,255,255,0.4)" };
  return (
    <div className="flex flex-col gap-3">
      <section className="p-5 md:p-6" style={{ backgroundColor: T.navy, borderRadius: "var(--radius-card, 14px)" }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-white"><s.Icon size={16} /> {s.label} via de website</span>
          <span className="text-[13px]" style={{ color: "rgba(255,255,255,0.72)" }}>{new Date(a.aangemaakt).toLocaleString("nl-NL", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</span>
        </div>
        <h2 className="mt-4 text-2xl md:text-[30px] font-semibold tracking-tight text-white" style={{ lineHeight: 1.15, overflowWrap: "anywhere" }}>{wie}</h2>
        <p className="mt-1.5 text-sm" style={{ color: "rgba(255,255,255,0.8)", overflowWrap: "anywhere" }}>{[a.telefoon, a.email].filter((x) => x && x !== wie).join("  ·  ")}</p>
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 mt-5">
          {a.telefoon && <a href={`tel:+${cijfers(a.telefoon)}`} className={actie} style={vol}><Phone size={16} /> Bellen</a>}
          {a.telefoon && <a href={`https://wa.me/${cijfers(a.telefoon)}`} target="_blank" rel="noopener noreferrer" className={actie} style={rand}><MessageCircle size={16} /> WhatsApp</a>}
          {a.email && <a href={`mailto:${a.email}`} className={actie} style={rand}><Mail size={16} /> E-mailen</a>}
        </div>
      </section>

      {moment && (
        <Panel title="Gewenst moment">
          <p className="text-xl font-semibold tracking-tight first-letter:uppercase" style={{ color: T.navy }}>{moment}</p>
          <div className="flex flex-wrap items-center gap-2 mt-4">
            {a.status === "afspraak" ? (
              <span className="inline-flex items-center gap-2 text-sm font-semibold" style={{ color: T.groen }}><Check size={16} /> Bevestigd</span>
            ) : (
              <button type="button" onClick={inAgenda} disabled={bezig} className={actie} style={{ ...vol, backgroundColor: T.navy, color: "#ffffff" }}><CalendarCheck size={16} /> {bezig ? "Bezig…" : "Zet in agenda"}</button>
            )}
            {a.telefoon && (
              <a href={`https://wa.me/${cijfers(a.telefoon)}?text=${encodeURIComponent(`Hoi ${a.naam}, je afspraak bij JG Mobility op ${moment} staat vast. Je vindt ons op Arnhemseweg 10a in Barendrecht. Tot dan! Groet, Jimi`)}`} target="_blank" rel="noopener noreferrer" className={actie} style={{ ...vol, border: `1px solid ${T.line2}` }}><MessageCircle size={16} /> Bevestig aan klant</a>
            )}
          </div>
        </Panel>
      )}

      {auto && (
        <Panel title="Interesse in">
          <div className="flex items-center gap-4">
            <Autofoto src={auto.fotos?.[0]} breedte={112} hoogte={78} sizes="128px" />
            <div className="min-w-0">
              <p className="text-base font-semibold" style={{ color: T.navy }}>{auto.merk} {auto.model}</p>
              <p style={body(13)}>{[auto.kenteken, auto.prijs ? euro(auto.prijs) : "", auto.verkocht ? "Verkocht" : ""].filter(Boolean).join("  ·  ")}</p>
            </div>
          </div>
        </Panel>
      )}

      <Panel title="Wat de klant invulde">
        <Gegevens rijen={kort} />
        {teksten.map(([l, w]) => (
          <div key={l} className="mt-4 p-4" style={{ backgroundColor: "#f5f8fd", borderRadius: "var(--radius-control, 10px)" }}>
            <p style={klein()}>{l}</p>
            <p className="mt-1" style={{ ...body(14, T.navy), whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{w}</p>
          </div>
        ))}
      </Panel>

      {a.fotos.length > 0 && <Panel title="Foto's" meta={String(a.fotos.length)}><FotoRaster fotos={a.fotos} naam={wie} /></Panel>}

      <Panel title="Opvolging">
        {children}
        <textarea key={a.notitie} aria-label="Notitie" defaultValue={a.notitie} rows={2} placeholder="Notitie voor jezelf, bijvoorbeeld: belt maandag terug" onBlur={(e) => { if (e.target.value !== a.notitie) patch({ notitie: e.target.value }); }} className="mt-3 w-full px-3 py-2.5 text-sm" style={{ border: `1px solid ${T.line2}`, color: T.navy, resize: "vertical" }} />
      </Panel>
    </div>
  );
}
