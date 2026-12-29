"use client";

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { Check, ExternalLink, RotateCcw, Search } from "lucide-react";
import { T, klein, micro, Btn, Field, Foutmelding, Spinner, Waarschuwing, inputStijl } from "./ui";
import { BalkRijen, Blok, Gegevens, KopKnop, Segment, Status, euro } from "../Administratie";
import { berekenKoerslijst } from "./koerslijst";
import { WINST_DOEL, WINST_MIN, maakBod, uitkomst, type BtwType } from "@/lib/inkoopbod";
import { isBedrijfswagen } from "@/lib/voertuig";
import { useAiTaak } from "../AiTaken";
import type { RdwData, TaxatieResultaat, Vergelijkbaar } from "./types";
import Verleden from "./Verleden";

const KOSTEN = [
  { label: "Poetsen", bedrag: 250 },
  { label: "Klein onderhoud", bedrag: 500 },
  { label: "Banden of APK", bedrag: 1000 },
  { label: "Schadeherstel", bedrag: 1500 },
];

/** Alles wat je zelf invult. Gaat met de uitkomst mee, zodat die blijft kloppen als je terugkomt. */
type Invoer = {
  kenteken: string;
  km: string;
  bak: "" | "Handgeschakeld" | "Automatisch";
  btwType: BtwType;
  uitvoering: string;
  posten: string[];
  overig: string;
};
const LEEG: Invoer = { kenteken: "", km: "", bak: "", btwType: "marge", uitvoering: "", posten: [], overig: "" };

type Uitslag = TaxatieResultaat & { invoer: Invoer; auto: RdwData };

const cijfers = (s: string) => parseInt(s.replace(/\D/g, "")) || 0;
const kaal = (s: string) => s.replace(/[^a-z0-9]/gi, "").toUpperCase();
const kostenVan = (i: Invoer) => cijfers(i.overig) + KOSTEN.reduce((s, k) => s + (i.posten.includes(k.label) ? k.bedrag : 0), 0);
/** Verandert hier iets, dan horen er andere advertenties bij. */
const zoekSleutel = (i: Invoer) => [kaal(i.kenteken), cijfers(i.km), i.bak, i.uitvoering].join("|");

const OORDEEL: Record<string, { label: string; kleur: string; vlak: string }> = {
  voorspelbaar: { label: "Markt is het eens", kleur: "#166534", vlak: T.tintGroen },
  wisselvallig: { label: "Prijzen lopen uiteen", kleur: "#92400e", vlak: T.tintAmber },
  grillig: { label: "Prijzen lopen ver uiteen", kleur: T.rood, vlak: T.tintRood },
  verlies: { label: "Niet kopen", kleur: T.rood, vlak: T.tintRood },
  onbekend: { label: "Weinig gegevens", kleur: "#475569", vlak: "#e8ecf2" },
};

const VELD: React.CSSProperties = { ...inputStijl, minHeight: 46, fontSize: 16, backgroundColor: T.paper };
const WIT = "rgba(255,255,255,0.72)";

export default function TaxatieTab({ startKenteken, startKm, aanvraagId, onTaxatieGekoppeld }: {
  /** Vanuit het aanvragenoverzicht doorgestuurd: begin met dit kenteken al opgezocht. */
  startKenteken?: string;
  startKm?: string;
  aanvraagId?: string;
  onTaxatieGekoppeld?: (aanvraagId: string) => void;
}) {
  // De taxatie draait in de takenlaag boven de tabbladen: hij loopt door als je wegklikt en
  // het antwoord staat er nog als je terugkomt.
  const { taak, start, wis } = useAiTaak<Uitslag>("inkoop-taxatie");
  const laden = taak?.bezig ?? false;
  const uitslag = laden ? null : taak?.resultaat ?? null;
  const fout = laden ? null : taak?.fout ?? null;

  const [invoer, setInvoer] = useState<Invoer>(uitslag?.invoer ?? LEEG);
  const [rdw, setRdw] = useState<RdwData | null>(uitslag?.auto ?? null);
  const [rdwLaden, setRdwLaden] = useState(false);
  const [rdwFout, setRdwFout] = useState("");
  // Zelf invullen als de RDW niet antwoordt; anders hangt de taxatie aan één externe bron.
  const [hand, setHand] = useState({ merk: "", model: "", bouwjaar: "", brandstof: "", nieuwprijs: "" });
  /** Het opgezochte kenteken; het invoerveld verandert tijdens het typen. */
  const [verledenVan, setVerledenVan] = useState(kaal(uitslag?.invoer.kenteken ?? ""));
  const [seconden, setSeconden] = useState(0);
  const [uitleg, setUitleg] = useState("");
  const [uitlegBezig, setUitlegBezig] = useState(false);
  const [uitlegFout, setUitlegFout] = useState("");
  const [koppelen, setKoppelen] = useState<"" | "bezig" | "klaar">("");
  const [koppelFout, setKoppelFout] = useState("");
  const [alles, setAlles] = useState(false);

  const zet = (deel: Partial<Invoer>) => setInvoer((v) => ({ ...v, ...deel }));
  const km = cijfers(invoer.km);
  const kosten = kostenVan(invoer);

  useEffect(() => {
    if (!laden) return;
    const t = setInterval(() => setSeconden((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [laden]);

  const zoekAuto = useCallback(async (kenteken: string) => {
    if (!kaal(kenteken)) return;
    setRdwLaden(true);
    setRdwFout("");
    setRdw(null);
    setUitleg("");
    // De vorige uitkomst hoort bij de vorige auto.
    wis();
    setVerledenVan(kaal(kenteken));
    try {
      const res = await fetch(`/api/admin/rdw-lookup?kenteken=${encodeURIComponent(kenteken)}`);
      const d = await res.json().catch(() => ({}));
      if (res.ok && d.merk) setRdw(d);
      else setRdwFout(d.error ?? "De RDW reageert niet. Probeer het zo opnieuw.");
    } catch {
      setRdwFout("De RDW reageert niet. Probeer het zo opnieuw.");
    }
    setRdwLaden(false);
  }, [wis]);

  /** Bij het verlaten van het veld: hetzelfde kenteken opnieuw opzoeken zou de uitkomst wissen. */
  const zoekAlsNieuw = () => { if (!rdw || kaal(invoer.kenteken) !== verledenVan) zoekAuto(invoer.kenteken); };

  const uitkomstRef = useRef<HTMLDivElement>(null);
  const gedaanVoor = useRef(uitslag?.invoer.kenteken);
  useEffect(() => {
    if (!startKenteken || kaal(gedaanVoor.current ?? "") === kaal(startKenteken)) return;
    gedaanVoor.current = startKenteken;
    setInvoer({ ...LEEG, kenteken: startKenteken, km: startKm ?? "" });
    setKoppelen("");
    setKoppelFout("");
    zoekAuto(startKenteken);
  }, [startKenteken, startKm, zoekAuto]);

  const taxeer = () => {
    if (!rdw || !km || laden) return;
    setSeconden(0);
    setUitleg("");
    setAlles(false);
    // Op een telefoon staat de uitkomst onder het formulier.
    if (window.innerWidth < 1024) uitkomstRef.current?.scrollIntoView({ behavior: "smooth" });
    // Nu vastleggen: de opdracht loopt door, ook als je iets anders gaat doen.
    const auto = rdw;
    const met = invoer;
    start(`Taxatie ${auto.merk} ${auto.model}`, async () => {
      const res = await fetch("/api/admin/inkoop/taxeer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          merk: auto.merk, model: auto.model, bouwjaar: auto.bouwjaar, brandstof: auto.brandstof,
          vermogen: auto.vermogen, bodytype: auto.bodytype, catalogusprijs: auto.catalogusprijs,
          cilinderinhoud: auto.cilinderinhoud, datum_eerste_toelating: auto.datumEersteToelating,
          km: String(cijfers(met.km)), transmissie: met.bak, uitvoering: met.uitvoering,
          geschatte_kosten: kostenVan(met), btw_type: met.btwType,
        }),
      });
      const uit = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(uit.error ?? "De taxatie is mislukt. Probeer het opnieuw.");
      const { berekening } = uit as TaxatieResultaat;

      // Elke taxatie gaat het archief in. Mislukt dat, dan mag het de taxatie niet blokkeren.
      fetch("/api/admin/inkoop/archief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kenteken: met.kenteken, merk: auto.merk, model: auto.model, bouwjaar: auto.bouwjaar, km: cijfers(met.km),
          marge: berekening.marge_percentage, kosten: berekening.geschatte_kosten,
          max_inkoop: berekening.max_inkoop, verwachte_verkoop: berekening.verwachte_verkoop,
          betrouwbaarheid: berekening.live ? "live" : "modelkennis", resultaat: uit,
        }),
      }).catch(() => {});
      return { ...uit, invoer: met, auto };
    });
  };

  // Kosten en btw rekenen meteen door. Zonder opgezochte auto (je kwam terug terwijl hij nog
  // bezig was) laten we de uitkomst zoals de server hem gaf.
  const m = uitslag?.markt;
  const basis = uitslag?.berekening;
  const b = basis && rdw
    ? { ...basis, ...maakBod({ verkoop: basis.verwachte_verkoop, kosten, btwType: invoer.btwType, aantal: m?.aantal_gevonden ?? 0, spreiding: basis.spreiding ?? 0 }) }
    : basis;
  const verouderd = !!uitslag && !!rdw && zoekSleutel(uitslag.invoer) !== zoekSleutel(invoer);

  const koers = useMemo(() => berekenKoerslijst(rdw?.bouwjaar, rdw?.catalogusprijs, km), [rdw, km]);
  const voorlopig = !b && koers && km > 0
    ? maakBod({ verkoop: koers.koerslijst, kosten, btwType: invoer.btwType, aantal: 0, spreiding: 0 })
    : null;
  const bod = b ?? voorlopig;
  const verkoop = b?.verwachte_verkoop ?? (voorlopig ? koers!.koerslijst : 0);
  const spreiding = b?.spreiding ?? 0;
  const auto = rdw ?? uitslag?.auto;
  const oordeel = b?.verkoopbaarheid ? OORDEEL[b.verkoopbaarheid] : undefined;

  const maakUitleg = async () => {
    if (!auto || !b || !m || uitlegBezig) return;
    setUitlegBezig(true);
    setUitlegFout("");
    try {
      const res = await fetch("/api/admin/inkoop/uitleg", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...b, merk: auto.merk, model: auto.model, bouwjaar: auto.bouwjaar, km: km || cijfers(uitslag!.invoer.km), aantal: m.aantal_gevonden }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error ?? "De uitleg kon niet worden geschreven.");
      setUitleg(d.uitleg ?? "");
    } catch (e) {
      setUitlegFout(e instanceof Error ? e.message : String(e));
    } finally {
      setUitlegBezig(false);
    }
  };

  const koppel = async () => {
    if (!aanvraagId || !m || !b || koppelen) return;
    setKoppelen("bezig");
    setKoppelFout("");
    try {
      const res = await fetch(`/api/admin/aanvragen/${aanvraagId}/taxatie`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resultaat: { markt: m, berekening: b } }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "De taxatie kon niet aan de aanvraag worden gekoppeld.");
      setKoppelen("klaar");
      onTaxatieGekoppeld?.(aanvraagId);
    } catch (e) {
      setKoppelen("");
      setKoppelFout(e instanceof Error ? e.message : String(e));
    }
  };

  const opnieuw = () => {
    wis(); setInvoer(LEEG); setRdw(null); setVerledenVan(""); setRdwFout(""); setUitleg(""); setKoppelen(""); setKoppelFout("");
  };

  /** De auto's die het meest op deze lijken staan bovenaan. */
  const advertenties = useMemo(() => {
    const eigenKm = cijfers(uitslag?.invoer.km ?? "");
    const eigenJaar = uitslag?.auto.bouwjaar ?? 0;
    const afstand = (v: Vergelijkbaar) => Math.abs((v.km ?? 0) - eigenKm) / 15000 + Math.abs((v.bouwjaar ?? 0) - eigenJaar);
    return [...(m?.vergelijkbare ?? [])].sort((x, y) => afstand(x) - afstand(y));
  }, [m, uitslag]);

  const nogNodig = !rdw ? "Vul eerst een kenteken in" : !km ? "Vul de kilometerstand in" : "";

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] gap-4 items-start">
      {/* ── Invoer ── */}
      <div className="lg:sticky lg:top-4 flex flex-col gap-4 min-w-0">
        <Blok titel="De auto">
          <div className="flex overflow-hidden" style={{ border: "2px solid #111827", borderRadius: 12, backgroundColor: "#f7c600" }}>
            <span className="flex items-end justify-center pb-1.5 text-[11px] font-bold" style={{ width: 30, backgroundColor: T.blauw, color: "#ffffff" }} aria-hidden>NL</span>
            <input
              value={invoer.kenteken}
              onChange={(e) => zet({ kenteken: e.target.value.toUpperCase() })}
              onBlur={zoekAlsNieuw}
              onKeyDown={(e) => { if (e.key === "Enter") zoekAlsNieuw(); }}
              placeholder="AB-123-C"
              aria-label="Kenteken"
              autoComplete="off"
              className="flex-1 min-w-0 px-2 text-center font-bold outline-none bg-transparent"
              style={{ minHeight: 52, fontSize: 24, letterSpacing: "0.08em", color: "#111827", borderRadius: 0 }}
            />
            <button type="button" onClick={() => zoekAuto(invoer.kenteken)} aria-label="Kenteken opzoeken" className="flex items-center justify-center flex-shrink-0" style={{ width: 48, borderRadius: 0, color: "#111827" }}>
              {rdwLaden ? <Spinner size={16} /> : <Search size={18} />}
            </button>
          </div>

          {rdw && (
            <div className="mt-3">
              <p className="text-base font-semibold" style={{ color: T.navy }}>{rdw.merk} {rdw.model}</p>
              <p style={klein()}>{[rdw.bouwjaar, rdw.brandstof, rdw.vermogen, rdw.kleur, rdw.apk && `APK ${rdw.apk}`].filter(Boolean).join(" · ")}</p>
              <p style={klein()}>{rdw.catalogusprijs ? `Nieuwprijs ${euro(rdw.catalogusprijs)}` : "Nieuwprijs onbekend bij de RDW"}</p>
            </div>
          )}

          {rdwFout && !rdw && (
            <div className="mt-3 flex flex-col gap-2.5">
              <Foutmelding>{rdwFout}</Foutmelding>
              <p style={klein()}>Of vul de auto zelf in:</p>
              <div className="grid grid-cols-2 gap-2">
                {([["merk", "Merk"], ["model", "Model"], ["bouwjaar", "Bouwjaar"], ["brandstof", "Brandstof"], ["nieuwprijs", "Nieuwprijs"]] as const).map(([veld, label]) => (
                  <input key={veld} placeholder={label} aria-label={label} inputMode={veld === "bouwjaar" || veld === "nieuwprijs" ? "numeric" : undefined} value={hand[veld]} onChange={(e) => setHand({ ...hand, [veld]: e.target.value })} style={VELD} />
                ))}
              </div>
              <Btn
                variant="ghost"
                full
                disabled={!hand.merk.trim() || !hand.model.trim() || !/^\d{4}$/.test(hand.bouwjaar.trim())}
                onClick={() => {
                  setRdw({ merk: hand.merk.trim(), model: hand.model.trim(), bouwjaar: Number(hand.bouwjaar), brandstof: hand.brandstof.trim(), kleur: "", bodytype: "", apk: "", vermogen: "", catalogusprijs: cijfers(hand.nieuwprijs) });
                  setRdwFout("");
                }}
              >
                Gebruik deze gegevens
              </Btn>
            </div>
          )}

          <div className="flex flex-col gap-4 mt-4">
            <Field label="Kilometerstand" suffix="km" hint={koers && km > 0 ? `${koers.kmPerJaar.toLocaleString("nl-NL")} km per jaar` : undefined}>
              <input inputMode="numeric" value={invoer.km} onChange={(e) => zet({ km: e.target.value })} placeholder="85.000" style={{ ...VELD, paddingRight: 40, fontSize: 18, fontWeight: 600 }} />
            </Field>
            <div>
              <p className="mb-1.5" style={micro()}>Versnellingsbak</p>
              <Segment label="Versnellingsbak" gekozen={invoer.bak} kies={(bak) => zet({ bak })} opties={[{ id: "", label: "Weet niet" }, { id: "Handgeschakeld", label: "Hand" }, { id: "Automatisch", label: "Automaat" }]} />
            </div>
            <div>
              <p className="mb-1.5" style={micro()}>Je koopt van een</p>
              <Segment<BtwType> label="Je koopt van een" gekozen={invoer.btwType} kies={(btwType) => zet({ btwType })} opties={[{ id: "marge", label: "Particulier" }, { id: "btw", label: "Bedrijf met btw" }]} />
            </div>
          </div>
        </Blok>

        <Blok titel="Kosten" sub="Wat je nog aan de auto moet doen" rechts={<span className="text-base font-semibold" style={{ color: T.navy }}>{euro(kosten)}</span>}>
          <div className="flex flex-col gap-1">
            {KOSTEN.map((k) => (
              <label key={k.label} className="flex items-center gap-3 cursor-pointer" style={{ minHeight: 40 }}>
                <input type="checkbox" checked={invoer.posten.includes(k.label)} onChange={(e) => zet({ posten: e.target.checked ? [...invoer.posten, k.label] : invoer.posten.filter((p) => p !== k.label) })} style={{ width: 20, height: 20, accentColor: T.navy }} />
                <span className="flex-1 text-sm" style={{ color: T.navy }}>{k.label}</span>
                <span className="text-sm" style={{ color: T.ink(0.65) }}>{euro(k.bedrag)}</span>
              </label>
            ))}
          </div>
          <div className="mt-2"><Field label="Andere kosten in euro"><input inputMode="numeric" value={invoer.overig} onChange={(e) => zet({ overig: e.target.value })} placeholder="0" style={VELD} /></Field></div>
        </Blok>

        <div>
          <button type="button" onClick={taxeer} disabled={!!nogNodig || laden} className="w-full inline-flex items-center justify-center gap-2 text-[15px] font-semibold disabled:opacity-45" style={{ minHeight: 52, backgroundColor: T.navy, color: "#ffffff" }}>
            {laden ? <><Spinner size={15} tone="donker" /> Markt doorzoeken, {seconden} sec</> : <><Search size={17} /> {uitslag ? "Opnieuw taxeren" : "Taxeer deze auto"}</>}
          </button>
          {nogNodig && !laden && <p className="mt-1.5 text-center" style={klein()}>{nogNodig}</p>}
        </div>
      </div>

      {/* ── Uitkomst ── */}
      <div ref={uitkomstRef} className="flex flex-col gap-4 min-w-0">
        {fout && <Foutmelding>{fout}</Foutmelding>}
        {koppelFout && <Foutmelding>{koppelFout}</Foutmelding>}
        {verouderd && !laden && <Waarschuwing>Je hebt de gegevens veranderd. Klik op Opnieuw taxeren, want dit bedrag hoort nog bij de oude gegevens.</Waarschuwing>}

        <section className="p-5 md:p-7" style={{ backgroundColor: T.navy, borderRadius: "var(--radius-card)", opacity: verouderd ? 0.6 : 1 }} aria-live="polite">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[15px] font-semibold" style={{ color: "#ffffff" }}>Betaal maximaal</p>
            {voorlopig && <Status kleur="#92400e" vlak={T.tintAmber}>Voorlopig, markt nog niet doorzocht</Status>}
            {oordeel && <Status kleur={oordeel.kleur} vlak={oordeel.vlak}>{oordeel.label}</Status>}
          </div>
          <p className="text-[44px] md:text-[60px] font-semibold tracking-tight" style={{ color: bod ? "#ffffff" : "rgba(255,255,255,0.35)", lineHeight: 1.15 }}>{bod ? euro(bod.max_inkoop) : "€ 0"}</p>
          <p className="text-sm" style={{ color: WIT }}>
            {!bod ? `Vul links de auto in. Je ziet dan wat je mag betalen om ${euro(WINST_MIN)} tot ${euro(WINST_DOEL)} over te houden.`
              : bod.max_inkoop > 0 ? `Dan houd je ${euro(WINST_MIN)} over, na btw en kosten.`
              : bod.verkoopbaarheid_reden}
          </p>
          {bod && bod.max_inkoop > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-5">
              {[
                { l: "Begin met bieden op", v: euro(bod.start_bod ?? 0), s: `Dan houd je ${euro(WINST_DOEL)} over` },
                { l: "Verwachte verkoopprijs", v: euro(verkoop), s: spreiding ? `Meestal tussen ${euro(verkoop - spreiding)} en ${euro(verkoop + spreiding)}` : "Geschat uit de nieuwprijs" },
              ].map((k) => (
                <div key={k.l} className="p-4" style={{ backgroundColor: "rgba(255,255,255,0.09)", borderRadius: 14 }}>
                  <p className="text-[13px]" style={{ color: WIT }}>{k.l}</p>
                  <p className="text-[24px] font-semibold tracking-tight" style={{ color: "#ffffff" }}>{k.v}</p>
                  <p className="text-[13px]" style={{ color: WIT }}>{k.s}</p>
                </div>
              ))}
            </div>
          )}
          {(uitslag || rdw) && (
            <div className="flex flex-wrap gap-2 mt-5">
              {aanvraagId && b && (
                <button type="button" onClick={koppel} disabled={!!koppelen || verouderd || b.max_inkoop <= 0} className="inline-flex items-center justify-center gap-2 px-4 text-sm font-semibold disabled:opacity-60" style={{ minHeight: 44, backgroundColor: "#ffffff", color: T.navy }}>
                  <Check size={15} /> {koppelen === "bezig" ? "Koppelen…" : koppelen === "klaar" ? "Gekoppeld" : "Koppel aan aanvraag"}
                </button>
              )}
              <button type="button" onClick={opnieuw} disabled={laden} className="inline-flex items-center justify-center gap-2 px-4 text-sm font-semibold disabled:opacity-60" style={{ minHeight: 44, color: "#ffffff", border: "1px solid rgba(255,255,255,0.3)" }}>
                <RotateCcw size={15} /> Nieuwe taxatie
              </button>
            </div>
          )}
        </section>

        {laden && (
          <Blok titel="De markt wordt doorzocht" sub="AutoScout24 en Marktplaats. Dit duurt meestal 10 tot 30 seconden.">
            <p className="flex items-center gap-2.5" style={klein()}><Spinner size={15} /> {seconden} seconden bezig. Je kunt ondertussen iets anders doen.</p>
          </Blok>
        )}

        {b && m && (
          <>
            {b.markt_afgekeurd && <Waarschuwing>{b.markt_afgekeurd}</Waarschuwing>}
            {!b.live && <Waarschuwing>Er zijn te weinig vergelijkbare advertenties gevonden. Dit bedrag komt alleen uit de nieuwprijs en is dus een ruwe schatting.</Waarschuwing>}
            {isBedrijfswagen(auto?.bodytype) && <Waarschuwing>Bestelauto&apos;s staan soms zonder btw te koop, en dat is in de advertenties niet te zien. Bekijk de advertenties hieronder voor je biedt.</Waarschuwing>}

            {(b.uitvoeringen?.length ?? 0) > 0 && (
              <Blok titel="Weet je de uitvoering?" sub="Kies hem en taxeer opnieuw. Dat maakt de prijs vaak een stuk nauwkeuriger.">
                <div className="flex flex-wrap gap-2">
                  {[{ naam: "", aantal: 0 }, ...b.uitvoeringen!].map((u) => (
                    <button key={u.naam} type="button" className="jg-tab-swatch" data-active={invoer.uitvoering === u.naam} aria-pressed={invoer.uitvoering === u.naam} onClick={() => zet({ uitvoering: u.naam })}>
                      <span className="capitalize">{u.naam || "Alle"}</span>{u.aantal > 0 && <span className="jg-tab-count">{u.aantal}</span>}
                    </button>
                  ))}
                </div>
                {uitslag?.invoer.uitvoering && !b.op_uitvoering && <p className="mt-2" style={klein(T.amber)}>Van deze uitvoering staan er te weinig te koop, dus alle uitvoeringen tellen mee.</p>}
              </Blok>
            )}

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              <Blok titel="Zo is je maximum opgebouwd">
                <BalkRijen rijen={[
                  { label: "Verwachte verkoopprijs", waarde: b.verwachte_verkoop, kleur: "#9db4e0" },
                  { label: "Btw", waarde: b.btw_afdracht ?? 0, tekst: euro(-(b.btw_afdracht ?? 0)), kleur: T.ink(0.4) },
                  { label: "Kosten aan de auto", waarde: b.geschatte_kosten, tekst: euro(-b.geschatte_kosten), kleur: T.amber },
                  { label: "Jouw winst", waarde: b.netto_marge ?? 0, tekst: euro(-(b.netto_marge ?? 0)), kleur: (b.netto_marge ?? 0) < 0 ? T.rood : T.groen },
                  { label: "Betaal maximaal", waarde: b.max_inkoop, kleur: T.navy },
                ]} />
              </Blok>
              <Blok titel="Hoe zeker is dit?" sub={b.verkoopbaarheid_reden}>
                <Gegevens rijen={[
                  ["Gevonden", `${m.aantal_gevonden ?? 0} vergelijkbare auto's`],
                  ["Zoekbereik", b.zoekbereik],
                  ["Vraagprijs", b.vraagprijs ? `${euro(b.vraagprijs)} voor deze auto` : undefined],
                  ["Afdingen", b.ijking ? `${((1 - b.ijking.factor) * 100).toFixed(1).replace(".", ",")}% eraf, ${b.ijking.eigen ? `gemeten over ${b.ijking.aantal} eigen verkopen` : "een aanname"}` : undefined],
                  ["Kilometers", b.per_duizend_km ? `${euro(Math.abs(b.per_duizend_km))} per 1.000 km` : undefined],
                  ["Nieuwprijs", b.koerslijst_waarde ? `komt uit op ${euro(b.koerslijst_waarde)}` : undefined],
                  ["Particulier", b.particulier_gemiddeld ? `vraagt gemiddeld ${euro(b.particulier_gemiddeld)}` : undefined],
                ]} />
                {spreiding > 0 && b.max_inkoop > 0 && (
                  <p className="mt-3 p-3 text-[13px]" style={{ backgroundColor: T.wash, borderRadius: 12, color: T.navy }}>
                    Betaal je het maximum en verkoop je hem voor {euro(verkoop - spreiding)}, dan is je resultaat <strong>{euro(uitkomst(verkoop - spreiding, b.max_inkoop, b.geschatte_kosten, b.btw_type ?? "marge").winst)}</strong>.
                  </p>
                )}
              </Blok>
            </div>

            {advertenties.length > 0 && (
              <Blok titel="Vergelijkbare auto's te koop" sub="Elke stip is een advertentie. Klik erop om hem te openen.">
                <Prijskaart advertenties={advertenties} km={cijfers(uitslag!.invoer.km)} prijs={b.vraagprijs ?? 0} />
                <ul className="mt-4">
                  {advertenties.slice(0, alles ? undefined : 6).map((v, i) => (
                    <li key={v.url || i} style={{ borderTop: `1px solid ${T.line}` }}>
                      <a href={v.url || undefined} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between gap-3 py-2.5">
                        <span className="min-w-0">
                          <span className="block text-[13px] font-semibold truncate" style={{ color: T.navy }}>{v.titel}</span>
                          <span className="block truncate" style={klein()}>{[v.bouwjaar, v.km != null && `${v.km.toLocaleString("nl-NL")} km`, v.platform].filter(Boolean).join(" · ")}</span>
                        </span>
                        <span className="inline-flex items-center gap-2 text-sm font-semibold whitespace-nowrap" style={{ color: T.navy }}>{euro(v.prijs)} {v.url && <ExternalLink size={13} className="flex-shrink-0" style={{ opacity: 0.5 }} />}</span>
                      </a>
                    </li>
                  ))}
                </ul>
                {advertenties.length > 6 && <button type="button" onClick={() => setAlles(!alles)} className="mt-2 text-[13px] font-semibold underline" style={{ color: T.blauw, minHeight: 36 }}>{alles ? "Toon minder" : `Toon alle ${advertenties.length}`}</button>}
              </Blok>
            )}
          </>
        )}

        {verledenVan && <Verleden key={verledenVan} kenteken={verledenVan} km={km} />}

        {b && m && b.max_inkoop > 0 && (
          <Blok titel="Uitleg voor de verkoper" sub={`AI schrijft uit waarom je ${euro(b.max_inkoop)} biedt. Lees het na voor je het verstuurt.`} rechts={
            <KopKnop licht onClick={maakUitleg}>{uitlegBezig ? <Spinner size={14} /> : null} {uitlegBezig ? "Schrijven…" : uitleg ? "Opnieuw" : "Schrijf uitleg"}</KopKnop>
          }>
            {uitlegFout && <Foutmelding>{uitlegFout}</Foutmelding>}
            {uitleg && (
              <>
                <textarea aria-label="Uitleg voor de verkoper" value={uitleg} onChange={(e) => setUitleg(e.target.value)} rows={10} style={{ ...inputStijl, fontSize: 14, resize: "vertical", lineHeight: 1.7 }} />
                <div className="mt-2"><Btn onClick={() => { navigator.clipboard.writeText(uitleg).catch(() => setUitlegFout("Kopiëren lukt niet in deze browser. Selecteer de tekst zelf.")); }}>Kopieer tekst</Btn></div>
              </>
            )}
          </Blok>
        )}
      </div>
    </div>
  );
}

/** Alle advertenties op kilometerstand en prijs, met deze auto ertussen. */
function Prijskaart({ advertenties, km, prijs }: { advertenties: Vergelijkbaar[]; km: number; prijs: number }) {
  const alleKm = [...advertenties.map((a) => a.km ?? 0), km];
  const allePrijzen = [...advertenties.map((a) => a.prijs), ...(prijs ? [prijs] : [])];
  const [kmMin, kmMax] = [Math.min(...alleKm), Math.max(...alleKm)];
  const [prijsMin, prijsMax] = [Math.min(...allePrijzen), Math.max(...allePrijzen)];
  const plek = (k: number, p: number) => ({
    left: `${4 + ((k - kmMin) / (kmMax - kmMin || 1)) * 92}%`,
    bottom: `${6 + ((p - prijsMin) / (prijsMax - prijsMin || 1)) * 86}%`,
    transform: "translate(-50%, 50%)",
  });
  return (
    <div>
      <div className="flex justify-between" style={klein()}><span>Vraagprijs tot {euro(prijsMax)}</span>{prijs > 0 && <span className="inline-flex items-center gap-1.5"><span style={{ width: 12, height: 12, borderRadius: 999, backgroundColor: T.groen }} /> Deze auto</span>}</div>
      <div className="relative my-1.5" style={{ height: 230, backgroundColor: T.wash, borderRadius: 14, border: `1px solid ${T.line}` }}>
        {advertenties.map((a, i) => (
          <a key={a.url || i} href={a.url || undefined} target="_blank" rel="noopener noreferrer" tabIndex={-1} aria-hidden title={`${a.titel}, ${(a.km ?? 0).toLocaleString("nl-NL")} km, ${euro(a.prijs)}`} className="absolute transition-transform hover:scale-150" style={{ ...plek(a.km ?? 0, a.prijs), width: 11, height: 11, borderRadius: 999, backgroundColor: "#5f7fbf", border: "1.5px solid #ffffff" }} />
        ))}
        {prijs > 0 && <span className="absolute" role="img" aria-label={`Deze auto: ${euro(prijs)}`} style={{ ...plek(km, prijs), width: 20, height: 20, borderRadius: 999, backgroundColor: T.groen, border: "3px solid #ffffff", boxShadow: "0 2px 8px rgba(0,19,55,0.35)", pointerEvents: "none" }} />}
      </div>
      <div className="flex justify-between" style={klein()}><span>{kmMin.toLocaleString("nl-NL")} km</span><span>Kilometerstand</span><span>{kmMax.toLocaleString("nl-NL")} km</span></div>
    </div>
  );
}
