"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Archive, ArchiveRestore, ArrowLeft, ArrowLeftRight, AtSign, Calculator, Check, ChevronLeft, ChevronRight, Copy, Globe,
  Mail, MessageCircle, Pencil, Phone, Plus, SlidersHorizontal, Sparkles, Store, Trash2, Users,
} from "lucide-react";
import { T, body, klein, Panel, Btn, Field, inputStijl, Spinner, Empty, Foutmelding } from "./inkoop/ui";
import { Autofoto, IcoonKnop, Keuzes, Kop, KopKnop, Lijst, Segment, Status, Zoekveld } from "./Administratie";
import { useAiTaak } from "./AiTaken";
import { useDialoog } from "./Dialoog";
import Dropdown, { autoOptie } from "./Dropdown";
import AutoAntwoord from "./AutoAntwoord";
import WebsiteAanvraag, { SOORT, cijfers } from "./WebsiteAanvraag";
import { GEEN_FILTERS, autoVan, bedragTekst, dagenGeleden, groepeer, inBlad, periodeVan, soortVan, voldoet } from "@/lib/aanvragen-filter";
import { isTaxatieAanvraag } from "@/lib/taxatie-aanvragen";

/**
 * Alle aanvragen, van de website, mail, WhatsApp, telefoon en balie.
 * Eerst een overzicht over de volle breedte; een aanvraag opent op het hele scherm.
 */

type Aanvraag = {
  id: string;
  naam: string; telefoon: string; email: string;
  bron: string; interesse: string; budget: string; notitie: string;
  status: string; aangemaakt: string;
  onderwerp: string; kenteken: string;
  auto_id: number | null; auto_naam: string; bod: string; ons_bod: string; inruil: string;
  advertentie_titel: string; advertentie_url: string; bericht: string;
  antwoord: string; antwoord_verstuurd_op: string | null; afgehandeld_op: string | null;
  soort: string; gegevens: { regels: [string, string][]; dag: string; tijd: string } | null; fotos: string[];
  taxatie_resultaat: unknown; auto_taxatie: string;
};

type Auto = { id: number; merk?: string; model?: string; kenteken?: string; prijs?: number; verkocht?: boolean; fotos?: string[] };

/** Welke kanalen er bestaan komt van de server; een onbekend kanaal krijgt de weergave van Overig. */
const KANAAL: Record<string, { label: string; Icon: typeof Mail }> = {
  mail: { label: "Mail", Icon: Mail },
  whatsapp: { label: "WhatsApp", Icon: MessageCircle },
  instagram: { label: "Instagram", Icon: AtSign },
  telefoon: { label: "Telefoon", Icon: Phone },
  balie: { label: "Balie", Icon: Store },
  website: { label: "Website", Icon: Globe },
  marktplaats: { label: "Marktplaats", Icon: Globe },
  autoscout: { label: "AutoScout24", Icon: Globe },
  overig: { label: "Overig", Icon: Globe },
};
const VIA: Record<string, string> = { website: "de website", telefoon: "de telefoon", balie: "de balie", mail: "mail", overig: "een ander kanaal" };

const STATUS: Record<string, { label: string; kleur: string; vlak: string }> = {
  nieuw: { label: "Nieuw", kleur: "#92400e", vlak: T.tintAmber },
  contact_gehad: { label: "Contact gehad", kleur: T.blauw, vlak: T.tintBlauw },
  afspraak: { label: "Afspraak", kleur: "#6d28d9", vlak: "#ede9fe" },
  deal: { label: "Deal", kleur: "#166534", vlak: T.tintGroen },
  verloren: { label: "Verloren", kleur: T.rood, vlak: T.tintRood },
};

const KIES: React.CSSProperties = { minHeight: 42, paddingLeft: 14, borderColor: T.line2 };
const wieVan = (a: Aanvraag) => a.naam || a.email || a.telefoon || "Naamloos";
const dagTekst = (n: number) => `${n} ${n === 1 ? "dag" : "dagen"}`;
const wanneer = (iso: string) => {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return dagenGeleden(iso) <= 1 ? d.toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString("nl-NL", { day: "numeric", month: "short" });
};
const wachtOpAkkoord = (a: Aanvraag) => a.auto_taxatie === "jimi" && !a.antwoord_verstuurd_op && !a.afgehandeld_op;

export default function AanvragenContent({ onNaarTaxatie, onNaarInruil, onOpenTaxatie }: {
  /** Naar de taxatietool met dit kenteken al ingevuld. */
  onNaarTaxatie: (kenteken: string) => void;
  /** Naar de inruilpagina met zijn auto én onze auto al ingevuld. */
  onNaarInruil: (kenteken: string, autoId: number | null) => void;
  /** Naar deze aanvraag bij Taxatieaanvragen, waar het bod en de mail staan. */
  onOpenTaxatie: (id: string) => void;
}) {
  const [aanvragen, setAanvragen] = useState<Aanvraag[] | null>(null);
  const [autos, setAutos] = useState<Auto[]>([]);
  const [kanalen, setKanalen] = useState<string[]>(Object.keys(KANAAL));
  const [fout, setFout] = useState("");
  const [blad, setBlad] = useState("open");
  const [filters, setFilters] = useState(GEEN_FILTERS);
  const [oudste, setOudste] = useState(false);
  const [groep, setGroep] = useState<"datum" | "auto">("datum");
  // Op een telefoon staan de keuzelijsten achter een knop, zodat de lijst bovenaan begint.
  const [toonFilters, setToonFilters] = useState(false);
  const [nieuw, setNieuw] = useState(false);
  // De volgorde ligt vast bij het openen. Verandert een status, dan blijft Volgende kloppen.
  const [open, setOpen] = useState<{ id: string; rij: string[] } | null>(null);
  const vak = useRef<HTMLDivElement>(null);
  const plek = useRef(0);

  const herlaad = async () => {
    try {
      const r = await fetch("/api/admin/aanvragen");
      const d = await r.json();
      if (!r.ok || !Array.isArray(d.aanvragen)) throw new Error();
      setAanvragen(d.aanvragen);
      if (Array.isArray(d.kanalen) && d.kanalen.length) setKanalen(d.kanalen);
    } catch {
      // Geen lege lijst tonen: dat leest als een rustige dag.
      setFout("De aanvragen konden niet worden opgehaald. Ververs de pagina.");
    }
  };
  useEffect(() => {
    void herlaad();
    fetch("/api/admin/autos").then((r) => (r.ok ? r.json() : [])).then((d) => setAutos(Array.isArray(d) ? d : [])).catch(() => {});
  }, []);

  const openId = open?.id;
  useEffect(() => {
    vak.current?.closest("main")?.scrollTo(0, openId ? 0 : plek.current);
  }, [openId]);

  const alle = useMemo(() => aanvragen ?? [], [aanvragen]);
  const gefilterd = useMemo(() => alle.filter((a) => voldoet(a, filters)), [alle, filters]);
  const zichtbaar = useMemo(() => {
    const rijen = gefilterd.filter((a) => inBlad(a, blad));
    return oudste ? rijen.reverse() : rijen;
  }, [gefilterd, blad, oudste]);
  const groepen = useMemo(() => {
    if (groep === "datum") return groepeer(zichtbaar, (a) => periodeVan(a.aangemaakt));
    // Drukste auto eerst: bel je er een, dan zie je wie er nog meer wacht.
    return groepeer(zichtbaar, (a) => autoVan(a) || a.kenteken || "Zonder auto").sort((x, y) => y[1].length - x[1].length);
  }, [zichtbaar, groep]);

  const actief = alle.find((a) => a.id === openId);
  const kies = (id: string) => {
    if (!open) plek.current = vak.current?.closest("main")?.scrollTop ?? 0;
    setOpen({ id, rij: open?.rij.includes(id) ? open.rij : groepen.flatMap(([, r]) => r.map((a) => a.id)) });
  };

  if (open && actief) {
    // Wat intussen is verwijderd telt niet meer mee.
    const rij = open.rij.filter((id) => alle.some((a) => a.id === id));
    const nr = rij.indexOf(actief.id);
    return (
      <div ref={vak} className="px-4 md:px-8 py-4 flex flex-col gap-4">
        {fout && <Foutmelding>{fout}</Foutmelding>}
        <Detail
          key={actief.id}
          a={actief}
          autos={autos}
          kanalen={kanalen}
          anderen={alle.filter((x) => x.id !== actief.id && !x.afgehandeld_op && ((actief.auto_id != null && x.auto_id === actief.auto_id) || (!!actief.auto_naam && x.auto_naam === actief.auto_naam)))}
          herlaad={herlaad}
          onFout={setFout}
          onSluit={() => setOpen(null)}
          onKies={kies}
          onNaarTaxatie={onNaarTaxatie}
          onNaarInruil={onNaarInruil}
          onOpenTaxatie={onOpenTaxatie}
          bladeren={nr >= 0 && rij.length > 1 && (
            <>
              <IcoonKnop label="Vorige aanvraag" uit={nr === 0} onClick={() => kies(rij[nr - 1])}><ChevronLeft size={18} /></IcoonKnop>
              <span className="px-1 whitespace-nowrap" style={klein()}>{nr + 1} van {rij.length}</span>
              <IcoonKnop label="Volgende aanvraag" uit={nr === rij.length - 1} onClick={() => kies(rij[nr + 1])}><ChevronRight size={18} /></IcoonKnop>
            </>
          )}
        />
      </div>
    );
  }

  const aantal = (id: string) => gefilterd.filter((a) => inBlad(a, id)).length;
  const nieuwe = alle.filter((a) => inBlad(a, "nieuw"));
  const langst = Math.max(0, ...nieuwe.map((a) => dagenGeleden(a.aangemaakt) || 0));
  const filterAan = Object.values(filters).some(Boolean);
  const zet = (f: Partial<typeof filters>) => setFilters((h) => ({ ...h, ...f }));
  const elders = blad === "archief" ? aantal("open") : aantal(blad === "open" ? "archief" : "open");
  /** Alleen wat voorkomt, met aantallen binnen het gekozen tabblad. */
  const keuzes = (leeg: string, waarden: string[], label: (w: string) => string, van: (a: Aanvraag) => string) => [
    { value: "", label: leeg },
    ...waarden.filter((w) => alle.some((a) => van(a) === w)).map((w) => ({ value: w, label: `${label(w)} (${alle.filter((a) => van(a) === w && inBlad(a, blad)).length})` })),
  ];
  const soortOf = (a: Aanvraag) => soortVan(a) || "overig";

  return (
    <div ref={vak}>
      <Kop
        titel="Aanvragen"
        sub={aanvragen === null ? "Laden…" : nieuwe.length === 0 ? "Alles is opgepakt" : `${nieuwe.length} nieuw${langst > 0 ? `, de langste wacht ${dagTekst(langst)}` : ""}`}
      >
        <AutoAntwoord onNieuw={herlaad} />
        <KopKnop onClick={() => setNieuw((v) => !v)}><Plus size={16} /> Nieuwe aanvraag</KopKnop>
      </Kop>

      <div className="px-4 md:px-8 py-5 flex flex-col gap-4">
        {fout && <Foutmelding>{fout}</Foutmelding>}
        {nieuw && <NieuweAanvraag autos={autos} kanalen={kanalen} onKlaar={async () => { setNieuw(false); await herlaad(); }} onFout={setFout} />}

        <Keuzes gekozen={blad} kies={setBlad} opties={[
          { id: "open", label: "Alles open", aantal: aantal("open") },
          ...Object.entries(STATUS).map(([id, s]) => ({ id, label: s.label, aantal: aantal(id) })),
          { id: "archief", label: "Archief", aantal: aantal("archief") },
        ]} />

        <div className="flex flex-col md:flex-row md:flex-wrap 2xl:flex-nowrap gap-2 md:items-center">
          <div className="flex gap-2">
            <div className="flex-1 min-w-0"><Zoekveld waarde={filters.zoek} zet={(zoek) => zet({ zoek })} plaats="Zoek naam, auto of kenteken" /></div>
            <span className="md:hidden"><IcoonKnop label={toonFilters ? "Filters verbergen" : "Filters tonen"} actief={toonFilters} onClick={() => setToonFilters((v) => !v)}><SlidersHorizontal size={17} /></IcoonKnop></span>
          </div>
          <div className={`${toonFilters ? "grid" : "hidden"} md:grid grid-cols-2 md:grid-cols-4 gap-2 min-w-0 w-full md:order-last 2xl:order-none 2xl:w-auto 2xl:flex-1`}>
            <Dropdown style={KIES} value={filters.soort} onChange={(soort) => zet({ soort })} options={keuzes("Elke soort", [...Object.keys(SOORT), "overig"], (w) => SOORT[w]?.label ?? "Overig", soortOf)} />
            <Dropdown style={KIES} value={filters.kanaal} onChange={(kanaal) => zet({ kanaal })} options={keuzes("Elk kanaal", kanalen, (w) => KANAAL[w]?.label ?? w, (a) => a.bron)} />
            <Dropdown style={KIES} value={filters.dagen} onChange={(dagen) => zet({ dagen })} options={[{ value: "", label: "Elke periode" }, { value: "7", label: "Laatste 7 dagen" }, { value: "30", label: "Laatste 30 dagen" }, { value: "90", label: "Laatste 90 dagen" }]} />
            <Dropdown style={KIES} value={oudste ? "oud" : "nieuw"} onChange={(v) => setOudste(v === "oud")} options={[{ value: "nieuw", label: "Nieuwste eerst" }, { value: "oud", label: "Oudste eerst" }]} />
          </div>
          <div className={`${toonFilters ? "" : "hidden"} md:block md:w-[210px] md:ml-auto 2xl:ml-0`}>
            <Segment label="Groeperen" gekozen={groep} kies={setGroep} opties={[{ id: "datum", label: "Per datum" }, { id: "auto", label: "Per auto" }]} />
          </div>
        </div>

        {filterAan && (
          <p style={klein()}>
            {zichtbaar.length} gevonden{elders > 0 && `, en ${elders} in ${blad === "open" ? "Archief" : "Alles open"}`}.{" "}
            <button type="button" onClick={() => setFilters(GEEN_FILTERS)} className="font-semibold underline" style={{ color: T.blauw }}>Wis filters</button>
          </p>
        )}

        {aanvragen === null ? (
          !fout && <div className="flex justify-center py-16"><Spinner size={22} /></div>
        ) : zichtbaar.length === 0 ? (
          <Empty
            icon={<Users size={30} color={T.ink(0.3)} />}
            title={filterAan ? "Geen aanvragen gevonden" : blad === "archief" ? "Het archief is leeg" : "Hier staat niets open"}
            body={filterAan ? "Pas de filters aan of kies een ander tabblad." : blad === "archief" ? "Wat je archiveert blijft hier bewaard. Je kunt het altijd terughalen." : "Nieuwe aanvragen komen hier vanzelf te staan."}
          />
        ) : (
          groepen.map(([kop, rijen]) => (
            <section key={kop}>
              <h3 className="mb-2 px-1 flex items-baseline gap-2 text-[13px] font-semibold" style={{ color: T.navy }}>{kop} <span style={klein()}>{rijen.length}</span></h3>
              <Lijst>
                {rijen.map((a) => <Regel key={a.id} a={a} auto={autos.find((x) => x.id === a.auto_id)} onOpen={() => kies(a.id)} />)}
              </Lijst>
            </section>
          ))
        )}
      </div>
    </div>
  );
}

function StatusLabel({ a }: { a: Aanvraag }) {
  const s = STATUS[a.status] ?? STATUS.nieuw;
  if (wachtOpAkkoord(a)) return <Status kleur={T.rood} vlak={T.tintRood}>Jouw akkoord nodig</Status>;
  return <Status kleur={s.kleur} vlak={s.vlak}>{s.label}</Status>;
}

/** Eén aanvraag in het overzicht. Op een breed scherm in kolommen, anders onder elkaar. */
function Regel({ a, auto, onOpen }: { a: Aanvraag; auto?: Auto; onOpen: () => void }) {
  const soort = SOORT[soortVan(a)];
  const kanaal = KANAAL[a.bron] ?? KANAAL.overig;
  const Icon = soort?.Icon ?? kanaal.Icon;
  const foto = a.fotos[0] ?? auto?.fotos?.[0];
  const over = autoVan(a);
  const wacht = a.status === "nieuw" && !a.afgehandeld_op ? dagenGeleden(a.aangemaakt) : 0;
  const bedragen = [["Klant", bedragTekst(a.bod)], ["Wij", bedragTekst(a.ons_bod)]].filter(([, w]) => w);
  const knop = "hidden sm:inline-flex items-center justify-center flex-shrink-0 transition-opacity hover:opacity-75";
  const knopStijl = { width: 42, height: 42, color: T.navy, border: `1px solid ${T.line2}`, borderRadius: "var(--radius-control)" };
  return (
    <div className="flex items-center gap-2 pr-3 md:pr-4 transition-colors hover:bg-[#f5f8fd]" style={{ borderBottom: `1px solid ${T.line}` }}>
      <button type="button" onClick={onOpen} className="flex-1 min-w-0 flex items-center gap-3 md:gap-4 pl-3 md:pl-4 py-3 text-left" style={{ borderRadius: 0 }}>
        {foto ? <Autofoto src={foto} breedte={84} hoogte={62} sizes="84px" /> : (
          <span className="flex-shrink-0 flex items-center justify-center" style={{ width: 84, height: 62, borderRadius: 10, backgroundColor: "#e8eef9" }}><Icon size={20} color={T.navy} /></span>
        )}
        <span className="flex-1 min-w-0 grid gap-x-5 gap-y-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_112px_136px] 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_150px_150px] xl:items-center">
          <span className="min-w-0">
            <span className="flex items-baseline gap-2">
              <span className="min-w-0 truncate text-sm font-semibold" style={{ color: T.navy }}>{wieVan(a)}</span>
              <span className="ml-auto flex-shrink-0 xl:hidden" style={klein()}>{wanneer(a.aangemaakt)}</span>
            </span>
            <span className="hidden xl:block truncate" style={klein()}>{[wanneer(a.aangemaakt), soort?.label, kanaal.label].filter(Boolean).join(" · ")}</span>
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-medium" style={{ color: T.navy }}>{[over || soort?.label || a.onderwerp || kanaal.label, a.kenteken].filter((x, i, l) => x && l.indexOf(x) === i).join(" · ")}</span>
            {a.bericht && <span className="hidden xl:block truncate" style={klein()}>{a.bericht}</span>}
          </span>
          <span className={bedragen.length ? "flex flex-wrap gap-x-3 xl:block" : "hidden xl:block"}>
            {bedragen.map(([l, w]) => <span key={l} className="block truncate" style={klein()}>{l} <strong className="font-semibold" style={{ color: T.navy }}>{w}</strong></span>)}
          </span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 xl:flex-col xl:items-start">
            <StatusLabel a={a} />
            {wacht > 0 && <span style={klein(wacht > 1 ? "#92400e" : undefined)}>wacht {dagTekst(wacht)}</span>}
          </span>
        </span>
      </button>
      {a.telefoon && <a href={`tel:+${cijfers(a.telefoon)}`} aria-label={`${wieVan(a)} bellen`} title="Bellen" className={knop} style={knopStijl}><Phone size={16} /></a>}
      {a.telefoon && <a href={`https://wa.me/${cijfers(a.telefoon)}`} target="_blank" rel="noopener noreferrer" aria-label={`${wieVan(a)} een WhatsApp sturen`} title="WhatsApp" className={knop} style={knopStijl}><MessageCircle size={16} /></a>}
      <ChevronRight size={18} color={T.ink(0.4)} className="flex-shrink-0" aria-hidden />
    </div>
  );
}

/** Handmatig een aanvraag vastleggen — Instagram, WhatsApp, telefoon of aan de balie. */
function NieuweAanvraag({
  autos, kanalen, onKlaar, onFout,
}: {
  autos: Auto[];
  /** Welke kanalen de server accepteert. Zo lopen scherm en database nooit uit de pas. */
  kanalen: string[];
  onKlaar: () => Promise<void>;
  onFout: (s: string) => void;
}) {
  const leeg = {
    naam: "", telefoon: "", email: "", bron: "whatsapp",
    onderwerp: "", autoId: "", bod: "", onsBod: "", inruil: "", notitie: "",
    advertentieTitel: "", advertentieUrl: "", bericht: "",
  };
  const [f, setF] = useState(leeg);
  const [bezig, setBezig] = useState(false);
  const zet = (k: keyof typeof leeg, v: string) => setF((p) => ({ ...p, [k]: v }));

  const bewaar = async () => {
    if (bezig) return;
    if (!f.naam.trim() && !f.telefoon.trim() && !f.email.trim() && !f.onderwerp.trim()) {
      onFout("Vul minstens een naam, telefoonnummer, e-mailadres of onderwerp in.");
      return;
    }
    setBezig(true);
    onFout("");
    try {
      const auto = autos.find((x) => String(x.id) === f.autoId);
      const res = await fetch("/api/admin/aanvragen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...f,
          autoId: auto ? auto.id : null,
          autoNaam: auto ? `${auto.merk ?? ""} ${auto.model ?? ""}`.trim() : "",
          kenteken: auto?.kenteken ?? "",
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { onFout(d.error || "Opslaan mislukt"); return; }
      setF(leeg);
      await onKlaar();
    } catch (e) {
      onFout(e instanceof Error ? e.message : String(e));
    } finally {
      setBezig(false);
    }
  };

  return (
    <Panel title="Nieuwe aanvraag">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <Field label="Naam">
          <input style={inputStijl} value={f.naam} onChange={(e) => zet("naam", e.target.value)} placeholder="Jan de Vries" />
        </Field>
        <Field label="Telefoon">
          <input style={inputStijl} value={f.telefoon} onChange={(e) => zet("telefoon", e.target.value)} placeholder="06 12345678" />
        </Field>
        <Field label="E-mail">
          <input style={inputStijl} value={f.email} onChange={(e) => zet("email", e.target.value)} placeholder="jan@voorbeeld.nl" />
        </Field>
        <Field label="Waar kwam het binnen">
          <Dropdown
            value={f.bron}
            onChange={(v) => zet("bron", v)}
            options={kanalen.map((w) => ({ value: w, label: KANAAL[w]?.label ?? w }))}
            className="px-2.5 py-[7px]"
            style={{ fontSize: 12.5 }}
          />
        </Field>
        <Field label="Over welke auto">
          <Dropdown
            value={f.autoId}
            onChange={(v) => zet("autoId", v)}
            options={[
              { value: "", label: "— geen / andere auto —" },
              ...autos.filter((x) => !x.verkocht).map(autoOptie),
            ]}
            placeholder="— geen / andere auto —"
            className="px-2.5 py-[7px]"
            style={{ fontSize: 12.5 }}
          />
        </Field>
        <Field label="Waar gaat het over">
          <input style={inputStijl} value={f.onderwerp} onChange={(e) => zet("onderwerp", e.target.value)} placeholder="Vraagt of de prijs kan zakken" />
        </Field>
        <Field label="Wat bood hij">
          <input style={inputStijl} value={f.bod} onChange={(e) => zet("bod", e.target.value)} placeholder="17.500" />
        </Field>
        <Field label="Wat wij bieden">
          <input style={inputStijl} value={f.onsBod} onChange={(e) => zet("onsBod", e.target.value)} placeholder="18.000" />
        </Field>
        <Field label="Wil inruilen">
          <input style={inputStijl} value={f.inruil} onChange={(e) => zet("inruil", e.target.value)} placeholder="Polo 2014, 160.000 km" />
        </Field>
        <Field label="Notitie">
          <input style={inputStijl} value={f.notitie} onChange={(e) => zet("notitie", e.target.value)} placeholder="Belt maandag terug" />
        </Field>
        <Field label="Auto uit zijn advertentie">
          <input style={inputStijl} value={f.advertentieTitel} onChange={(e) => zet("advertentieTitel", e.target.value)} placeholder="Mercedes-Benz CLA 250 uit 2020" />
        </Field>
        <Field label="Link naar zijn advertentie">
          <input style={inputStijl} value={f.advertentieUrl} onChange={(e) => zet("advertentieUrl", e.target.value)} placeholder="https://www.marktplaats.nl/v/..." />
        </Field>
      </div>
      <div className="mt-3">
        <Field label="Wat hij zei">
          <textarea
            style={{ ...inputStijl, minHeight: 70, resize: "vertical", lineHeight: 1.55 }}
            value={f.bericht} onChange={(e) => zet("bericht", e.target.value)}
            placeholder="Plak hier zijn bericht, in zijn eigen woorden."
          />
        </Field>
      </div>
      <div className="flex justify-end mt-3">
        <Btn onClick={bewaar} disabled={bezig}>
          {bezig ? <Spinner size={12} /> : <Check size={12} />} Vastleggen
        </Btn>
      </div>
    </Panel>
  );
}

/**
 * Eén veld dat opslaat zodra je eruit klikt. Bewust zonder eigen state: `key={huidig}` laat het
 * opnieuw beginnen als de opgeslagen waarde verandert, zodat een oude waarde nooit terugkomt.
 */
function Bewerk({ label, huidig, veld, patch, plaats, regels }: {
  label: string; huidig: string; veld: string; patch: (velden: Record<string, unknown>) => Promise<boolean>; plaats?: string; regels?: number;
}) {
  const gedeeld = {
    defaultValue: huidig,
    placeholder: plaats,
    onBlur: (e: { target: { value: string } }) => { if (e.target.value !== huidig) patch({ [veld]: e.target.value }); },
  };
  return (
    <Field label={label}>
      {regels
        ? <textarea key={huidig} {...gedeeld} rows={regels} style={{ ...inputStijl, resize: "vertical", lineHeight: 1.55 }} />
        : <input key={huidig} {...gedeeld} style={{ ...inputStijl, minHeight: 42 }} />}
    </Field>
  );
}

/** Eén aanvraag op het hele scherm: links wat de klant wil, rechts wat jij ermee doet. */
function Detail({ a, autos, kanalen, anderen, herlaad, onFout, onSluit, onKies, onNaarTaxatie, onNaarInruil, onOpenTaxatie, bladeren }: {
  a: Aanvraag;
  autos: Auto[];
  kanalen: string[];
  /** Andere open aanvragen op dezelfde auto. */
  anderen: Aanvraag[];
  herlaad: () => Promise<void>;
  onFout: (s: string) => void;
  onSluit: () => void;
  onKies: (id: string) => void;
  onNaarTaxatie: (kenteken: string) => void;
  onNaarInruil: (kenteken: string, autoId: number | null) => void;
  onOpenTaxatie: (id: string) => void;
  bladeren: ReactNode;
}) {
  const [bewerken, setBewerken] = useState(false);
  const [antwoord, setAntwoord] = useState(a.antwoord);
  const [gekopieerd, setGekopieerd] = useState(false);
  const [bezig, setBezig] = useState(false);
  const { vraag } = useDialoog();
  const { taak, start } = useAiTaak<{ id: string }>("aanvraag-antwoord");

  const patch = async (velden: Record<string, unknown>) => {
    onFout("");
    try {
      const res = await fetch(`/api/admin/aanvragen/${a.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(velden),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error);
      await herlaad();
      return true;
    } catch (e) {
      onFout((e instanceof Error && e.message) || "Opslaan is niet gelukt. Probeer het opnieuw.");
      return false;
    }
  };

  const schrijfAntwoord = () => {
    if (taak?.bezig) return;
    onFout("");
    start(`Antwoord voor ${a.naam || "klant"}`, async (stap) => {
      stap("Antwoord schrijven");
      const res = await fetch(`/api/admin/aanvragen/${a.id}/antwoord`, { method: "POST" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Antwoord schrijven mislukt");
      setAntwoord(d.bericht ?? "");
      await herlaad();
      return { id: a.id };
    });
  };

  const archiveer = async () => {
    if (!a.afgehandeld_op && !(await vraag({
      titel: "Deze aanvraag archiveren?",
      tekst: `${a.naam || "Deze aanvraag"} verdwijnt uit je open lijst en komt in het archief. Daar kun je hem altijd terughalen.`,
      bevestig: "Archiveren",
    }))) return;
    setBezig(true);
    if (await patch({ afgehandeld: !a.afgehandeld_op })) onSluit();
    else setBezig(false);
  };

  const verwijder = async () => {
    const waarover = autoVan(a) || a.kenteken;
    if (!(await vraag({
      titel: `Aanvraag van ${wieVan(a)} verwijderen?`,
      tekst: `${waarover ? `Het gaat over ${waarover}. ` : ""}Zijn bericht, de notitie en het geschreven antwoord gaan mee. Dit is niet terug te draaien.`,
      bevestig: "Verwijderen",
      gevaar: true,
    }))) return;
    const res = await fetch(`/api/admin/aanvragen/${a.id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) return onFout("Verwijderen is niet gelukt. Probeer het opnieuw.");
    onSluit();
    await herlaad();
  };

  const auto = autos.find((x) => x.id === a.auto_id);
  const kenteken = a.kenteken || auto?.kenteken || "";
  const taxatie = isTaxatieAanvraag(a);
  // Het bod loopt dan via Taxatieaanvragen. Hier ook een mail aanbieden geeft kans op twee biedingen.
  const bodElders = taxatie && (!!a.taxatie_resultaat || !!a.antwoord_verstuurd_op);
  const bod = bedragTekst(a.ons_bod);

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <KopKnop licht onClick={onSluit}><ArrowLeft size={16} /> Terug</KopKnop>
        {bladeren}
        <div className="ml-auto flex items-center gap-2">
          <IcoonKnop label={bewerken ? "Klaar met bewerken" : "Bewerken"} actief={bewerken} onClick={() => setBewerken((v) => !v)}>{bewerken ? <Check size={16} /> : <Pencil size={16} />}</IcoonKnop>
          <IcoonKnop label="Verwijderen" rood onClick={verwijder}><Trash2 size={16} /></IcoonKnop>
          <KopKnop licht uit={bezig} onClick={archiveer}>{a.afgehandeld_op ? <><ArchiveRestore size={16} /> Terughalen</> : <><Archive size={16} /> Archiveren</>}</KopKnop>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px] gap-4 items-start">
        {bewerken ? (
          <Panel title="Gegevens wijzigen" meta="slaat vanzelf op">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Bewerk patch={patch} label="Naam" huidig={a.naam} veld="naam" />
              <Bewerk patch={patch} label="Telefoon" huidig={a.telefoon} veld="telefoon" plaats="06 12345678" />
              <Bewerk patch={patch} label="E-mail" huidig={a.email} veld="email" />
              <Field label="Waar kwam het binnen">
                <Dropdown style={KIES} value={a.bron} onChange={(bron) => patch({ bron })} options={kanalen.map((w) => ({ value: w, label: KANAAL[w]?.label ?? w }))} />
              </Field>
              <Field label="Onze auto waar hij op reageert">
                <Dropdown
                  style={KIES}
                  value={a.auto_id != null ? String(a.auto_id) : ""}
                  onChange={(waarde) => {
                    const gekozen = autos.find((x) => String(x.id) === waarde);
                    // Het kenteken alleen invullen als het leeg is: bij inruil staat daar de auto van de klant.
                    patch({
                      auto_id: gekozen ? gekozen.id : null,
                      auto_naam: gekozen ? `${gekozen.merk ?? ""} ${gekozen.model ?? ""}`.trim() : "",
                      ...(a.kenteken ? {} : { kenteken: gekozen?.kenteken ?? "" }),
                    });
                  }}
                  options={[{ value: "", label: "Geen of andere auto" }, ...autos.map(autoOptie)]}
                />
              </Field>
              <Bewerk patch={patch} label="Kenteken" huidig={a.kenteken} veld="kenteken" plaats="AB-123-C" />
              <Bewerk patch={patch} label="Waar het over gaat" huidig={a.interesse} veld="interesse" plaats="Vraagt of de prijs kan zakken" />
              <Bewerk patch={patch} label="Auto van de klant" huidig={a.inruil} veld="inruil" plaats="Polo 2014, 160.000 km" />
              <Bewerk patch={patch} label="Bedrag van de klant" huidig={a.bod} veld="bod" plaats="17.500" />
              <Bewerk patch={patch} label="Ons bod" huidig={a.ons_bod} veld="ons_bod" plaats="18.000 of 19.500 in consignatie" />
              <Bewerk patch={patch} label="Auto uit zijn advertentie" huidig={a.advertentie_titel} veld="advertentie_titel" plaats="Mercedes-Benz CLA 250 uit 2020" />
              <Bewerk patch={patch} label="Link naar de advertentie" huidig={a.advertentie_url} veld="advertentie_url" plaats="https://www.marktplaats.nl/v/..." />
            </div>
            <div className="mt-3"><Bewerk patch={patch} label="Wat hij zei" huidig={a.bericht} veld="bericht" regels={5} plaats="Plak hier zijn bericht, in zijn eigen woorden." /></div>
          </Panel>
        ) : (
          <WebsiteAanvraag a={a} auto={auto} patch={patch} onFout={onFout} kanaal={VIA[a.bron] ?? KANAAL[a.bron]?.label ?? a.bron} />
        )}

        <div className="flex flex-col gap-4 min-w-0">
          <Panel title="Status">
            <div role="group" aria-label="Status" className="grid grid-cols-2 gap-2">
              {Object.entries(STATUS).map(([id, s]) => {
                const aan = a.status === id;
                return (
                  <button key={id} type="button" aria-pressed={aan} onClick={() => !aan && patch({ status: id })} className="flex items-center gap-2 px-3 text-[13px] font-semibold transition-opacity hover:opacity-80" style={{ minHeight: 42, color: aan ? s.kleur : T.navy, backgroundColor: aan ? s.vlak : T.paper, border: `1px solid ${aan ? s.kleur : T.line2}` }}>
                    {aan ? <Check size={14} className="flex-shrink-0" /> : <span className="flex-shrink-0" style={{ width: 8, height: 8, margin: 3, borderRadius: 999, backgroundColor: s.kleur }} />}
                    {s.label}
                  </button>
                );
              })}
            </div>
            <textarea key={a.notitie} aria-label="Notitie" defaultValue={a.notitie} rows={3} placeholder="Notitie voor jezelf, bijvoorbeeld: belt maandag terug" onBlur={(e) => { if (e.target.value !== a.notitie) patch({ notitie: e.target.value }); }} className="mt-3" style={{ ...inputStijl, resize: "vertical", lineHeight: 1.55 }} />
          </Panel>

          <Panel title={taxatie ? "Taxatie" : "Rekenen"}>
            {bod && <p className="text-2xl font-semibold tracking-tight" style={{ color: T.navy, overflowWrap: "anywhere" }}>{bod}</p>}
            {(taxatie || bod) && (
              <p className="mb-3" style={body(13, wachtOpAkkoord(a) ? T.rood : undefined)}>
                {a.antwoord_verstuurd_op
                  ? `${bod ? "Ons bod, " : ""}verstuurd op ${new Date(a.antwoord_verstuurd_op).toLocaleDateString("nl-NL", { day: "numeric", month: "long" })}`
                  : wachtOpAkkoord(a) ? "Nog niet verstuurd. Dit wacht op jouw akkoord."
                    : bod ? "Ons bod" : "Nog niet getaxeerd"}
              </p>
            )}
            <div className="flex flex-col gap-2">
              {taxatie && <KopKnop onClick={() => onOpenTaxatie(a.id)}><Calculator size={16} /> Open taxatie</KopKnop>}
              {!taxatie && kenteken && <KopKnop licht onClick={() => onNaarTaxatie(kenteken)}><Calculator size={16} /> Taxeer {kenteken}</KopKnop>}
              {/* Alleen zijn eigen kenteken meesturen: anders taxeert de inruilpagina onze auto. */}
              {(a.kenteken || a.auto_id != null) && <KopKnop licht onClick={() => onNaarInruil(a.kenteken, a.auto_id)}><ArrowLeftRight size={16} /> Inruil berekenen</KopKnop>}
              {!taxatie && !kenteken && a.auto_id == null && <p style={klein()}>Vul met Bewerken een kenteken in om te kunnen taxeren.</p>}
            </div>
          </Panel>

          {!bodElders && (
            <Panel title="Antwoord">
              <div className="flex flex-col gap-3">
                {antwoord && (
                  <>
                    <textarea aria-label="Antwoord aan de klant" value={antwoord} onChange={(e) => setAntwoord(e.target.value)} onBlur={() => antwoord !== a.antwoord && patch({ antwoord })} rows={12} style={{ ...inputStijl, resize: "vertical", lineHeight: 1.6 }} />
                    <div className="grid grid-cols-2 gap-2">
                      <KopKnop licht onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(antwoord);
                          setGekopieerd(true);
                          setTimeout(() => setGekopieerd(false), 2000);
                        } catch {
                          onFout("Kopiëren is niet gelukt. Selecteer de tekst en kopieer hem zelf.");
                        }
                      }}>
                        {gekopieerd ? <Check size={16} /> : <Copy size={16} />} {gekopieerd ? "Gekopieerd" : "Kopieer"}
                      </KopKnop>
                      {a.email && (
                        <a href={`mailto:${a.email}?subject=${encodeURIComponent(a.onderwerp || "Uw vraag")}&body=${encodeURIComponent(antwoord)}`} className="inline-flex items-center justify-center gap-2 px-4 text-sm font-semibold text-white transition-opacity hover:opacity-85" style={{ minHeight: 42, backgroundColor: T.navy, borderRadius: "var(--radius-control)" }}><Mail size={16} /> Open in mail</a>
                      )}
                    </div>
                  </>
                )}
                <KopKnop licht={!!antwoord} uit={!!taak?.bezig} onClick={schrijfAntwoord}><Sparkles size={16} /> {taak?.bezig ? "Bezig…" : antwoord ? "Opnieuw schrijven" : "Schrijf een antwoord"}</KopKnop>
                <p style={klein()}>Er gaat niets vanzelf weg. Lees de tekst na en verstuur hem zelf.</p>
              </div>
            </Panel>
          )}

          {anderen.length > 0 && (
            <Panel title="Ook op deze auto" meta={String(anderen.length)} flush>
              {anderen.map((x) => (
                <button key={x.id} type="button" onClick={() => onKies(x.id)} className="w-full flex items-center justify-between gap-3 px-4 md:px-5 py-3 text-left transition-colors hover:bg-[#f5f8fd]" style={{ borderRadius: 0, borderBottom: `1px solid ${T.line}` }}>
                  <span className="min-w-0 truncate text-[13px] font-semibold" style={{ color: T.navy }}>{wieVan(x)}</span>
                  <span className="flex-shrink-0" style={klein()}>{[bedragTekst(x.bod), wanneer(x.aangemaakt)].filter(Boolean).join(" · ")}</span>
                </button>
              ))}
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}
