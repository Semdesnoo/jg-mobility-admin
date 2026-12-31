"use client";

import { useEffect, useState, type ReactNode } from "react";
import Image from "next/image";
import { Car, Check, Download, Printer, Search, Send } from "lucide-react";
import { T, klein, inputStijl, Spinner } from "./inkoop/ui";

/** Bouwstenen die Boekhouding, Verkoopfacturen, Contracten, Inkoopverklaringen en Klanten delen. */

const KAART: React.CSSProperties = {
  backgroundColor: T.paper,
  border: `1px solid ${T.line}`,
  borderRadius: "var(--radius-card)",
  boxShadow: "0 8px 24px -14px rgba(0,19,55,0.18)",
};

export const euro = (n: number) => `${n < 0 ? "− " : ""}€ ${Math.round(Math.abs(n)).toLocaleString("nl-NL")}`;

export const MAAND_KORT = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];

/** "2026-01" t/m "2026-12". */
export const maandenVan = (jaar: number) => MAAND_KORT.map((_, i) => `${jaar}-${String(i + 1).padStart(2, "0")}`);

const kaal = (kenteken?: string) => (kenteken ?? "").replace(/[^a-z0-9]/gi, "").toUpperCase();

/** Zoekt bij een kenteken de foto uit de voorraad. Lukt laden niet, dan staat er een autootje. */
export function useAutoFoto(): (kenteken?: string) => string | undefined {
  const [fotos, setFotos] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    fetch("/api/admin/autos")
      .then((r) => (r.ok ? r.json() : []))
      .then((autos: { kenteken?: string; fotos?: string[] }[]) =>
        setFotos(new Map(autos.flatMap((a) => (kaal(a.kenteken) && a.fotos?.[0] ? [[kaal(a.kenteken), a.fotos[0]] as const] : []))))
      )
      .catch(() => null);
  }, []);
  return (kenteken) => fotos.get(kaal(kenteken));
}

export function Kop({ titel, sub, children }: { titel: string; sub: string; children?: ReactNode }) {
  return (
    <div className="px-4 md:px-8 pt-4 md:pt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h2 className="text-xl md:text-2xl font-semibold tracking-tight" style={{ color: T.navy }}>{titel}</h2>
        <p className="mt-0.5" style={klein()}>{sub}</p>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function KopKnop({ children, onClick, licht = false, uit = false }: { children: ReactNode; onClick: () => void; licht?: boolean; uit?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={uit}
      className="inline-flex items-center justify-center gap-2 px-4 text-sm font-semibold transition-opacity hover:opacity-85 disabled:opacity-50"
      style={{ minHeight: 42, backgroundColor: licht ? T.paper : T.navy, color: licht ? T.navy : "#ffffff", border: `1px solid ${licht ? T.line2 : T.navy}` }}
    >
      {children}
    </button>
  );
}

export type Cijfer = { label: string; waarde: string; sub?: string; kleur?: string };

/** De kerncijfers bovenaan. Het eerste cijfer is het belangrijkste en staat op navy. */
export function Cijfers({ items }: { items: Cijfer[] }) {
  return (
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
      {items.map((c, i) => (
        <div key={c.label} className="p-4 md:p-5 min-w-0" style={i === 0 ? { ...KAART, backgroundColor: T.navy, borderColor: T.navy } : KAART}>
          <p style={{ ...klein(i === 0 ? "rgba(255,255,255,0.75)" : undefined), fontWeight: 600 }}>{c.label}</p>
          <p className="text-[20px] md:text-[27px] font-semibold tracking-tight mt-1" style={{ color: i === 0 ? "#ffffff" : c.kleur ?? T.navy, lineHeight: 1.2 }}>{c.waarde}</p>
          {c.sub && <p className="mt-1" style={klein(i === 0 ? "rgba(255,255,255,0.75)" : undefined)}>{c.sub}</p>}
        </div>
      ))}
    </div>
  );
}

export function Blok({ titel, sub, rechts, children, className = "" }: {
  titel: string; sub?: string; rechts?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <section className={`p-4 md:p-5 min-w-0 ${className}`} style={KAART}>
      <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold" style={{ color: T.navy }}>{titel}</h3>
          {sub && <p style={klein()}>{sub}</p>}
        </div>
        {rechts}
      </div>
      {children}
    </section>
  );
}

export function Keuzes<K extends string>({ opties, gekozen, kies }: {
  opties: { id: K; label: string; aantal?: number }[]; gekozen: K; kies: (id: K) => void;
}) {
  return (
    <div className="flex gap-2 overflow-x-auto py-1 jg-scroll">
      {opties.map((o) => (
        <button key={o.id} type="button" className="jg-tab-swatch" data-active={gekozen === o.id} aria-pressed={gekozen === o.id} onClick={() => kies(o.id)}>
          {o.label}
          {o.aantal != null && <span className="jg-tab-count">{o.aantal}</span>}
        </button>
      ))}
    </div>
  );
}

export function Zoekveld({ waarde, zet, plaats }: { waarde: string; zet: (v: string) => void; plaats: string }) {
  return (
    <div className="relative w-full sm:w-72 flex-shrink-0">
      <Search size={15} color={T.ink(0.5)} className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input value={waarde} onChange={(e) => zet(e.target.value)} placeholder={plaats} aria-label={plaats} style={{ ...inputStijl, paddingLeft: 36, minHeight: 42, backgroundColor: T.paper }} />
    </div>
  );
}

/** Liggende balken: welk deel is het grootst? */
export function BalkRijen({ rijen }: { rijen: { label: string; waarde: number; kleur?: string; tekst?: string }[] }) {
  const max = Math.max(...rijen.map((r) => Math.abs(r.waarde)), 1);
  return (
    <div className="flex flex-col gap-3.5">
      {rijen.map((r) => (
        <div key={r.label}>
          <div className="flex justify-between gap-3 text-[13px]" style={{ color: T.navy }}>
            <span className="min-w-0 truncate">{r.label}</span>
            <span className="font-semibold whitespace-nowrap">{r.tekst ?? euro(r.waarde)}</span>
          </div>
          <div className="mt-1.5" style={{ height: 8, borderRadius: 999, backgroundColor: T.ink(0.07) }}>
            <div style={{ width: `${(Math.abs(r.waarde) / max) * 100}%`, height: "100%", borderRadius: 999, backgroundColor: r.kleur ?? T.navy }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export type Maandpunt = { sleutel: string; waarden: number[]; dof?: boolean };

/** Staafgrafiek per maand. Negatieve waarden hangen onder de nullijn en zijn rood. */
export function MaandGrafiek({ punten, reeksen, gekozen, kies, hoogte = 190, toon = euro }: {
  punten: Maandpunt[];
  reeksen: { naam: string; kleur: string }[];
  gekozen?: string;
  kies?: (sleutel: string) => void;
  hoogte?: number;
  toon?: (n: number) => string;
}) {
  const alle = punten.flatMap((p) => p.waarden);
  const max = Math.max(...alle, 0);
  const min = Math.min(...alle, 0);
  const bereik = max - min || 1;
  return (
    <div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 mb-3">
        {reeksen.map((r) => (
          <span key={r.naam} className="inline-flex items-center gap-1.5" style={klein()}>
            <span style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: r.kleur }} /> {r.naam}
          </span>
        ))}
        <span className="ml-auto" style={klein()}>Hoogste: {toon(max)}</span>
      </div>
      <div className="flex gap-1 sm:gap-2">
        {punten.map((p) => {
          const maand = MAAND_KORT[Number(p.sleutel.slice(5)) - 1];
          const uitleg = `${maand}: ${reeksen.map((r, i) => `${r.naam} ${toon(p.waarden[i] ?? 0)}`).join(", ")}`;
          const inhoud = (
            <>
              <span className="relative flex w-full gap-[2px] justify-center" style={{ height: hoogte }}>
                <span className="absolute inset-x-0" style={{ top: `${(max / bereik) * 100}%`, height: 1, backgroundColor: T.line2 }} />
                {p.waarden.map((w, i) => (
                  <span key={reeksen[i].naam} className="relative flex-1" style={{ maxWidth: 22 }}>
                    <span
                      className="absolute inset-x-0"
                      style={{
                        top: `${((max - Math.max(w, 0)) / bereik) * 100}%`,
                        height: `${(Math.abs(w) / bereik) * 100}%`,
                        minHeight: w ? 2 : 0,
                        borderRadius: w < 0 ? "0 0 5px 5px" : "5px 5px 0 0",
                        backgroundColor: w < 0 ? T.rood : reeksen[i].kleur,
                      }}
                    />
                  </span>
                ))}
              </span>
              <span className="block text-center mt-1.5 text-[11.5px]" style={{ color: gekozen === p.sleutel ? T.navy : T.ink(0.62), fontWeight: gekozen === p.sleutel ? 700 : 500 }}>{maand}</span>
            </>
          );
          const stijl = { opacity: p.dof ? 0.28 : 1, backgroundColor: gekozen === p.sleutel ? T.ink(0.06) : undefined, borderRadius: 10, padding: "4px 2px" };
          return kies ? (
            <button key={p.sleutel} type="button" title={uitleg} aria-label={uitleg} aria-pressed={gekozen === p.sleutel} onClick={() => kies(p.sleutel)} className="flex-1 min-w-0 block" style={stijl}>{inhoud}</button>
          ) : (
            <div key={p.sleutel} role="img" title={uitleg} aria-label={uitleg} className="flex-1 min-w-0" style={stijl}>{inhoud}</div>
          );
        })}
      </div>
    </div>
  );
}

export function Status({ children, kleur, vlak }: { children: ReactNode; kleur: string; vlak: string }) {
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11.5px] font-semibold whitespace-nowrap" style={{ color: kleur, backgroundColor: vlak, borderRadius: 999 }}>
      {children}
    </span>
  );
}

export function Autofoto({ src, breedte = 60, hoogte = 44, sizes = "60px", hoek = 10 }: { src?: string; breedte?: number | string; hoogte?: number | string; sizes?: string; hoek?: number }) {
  const [stuk, setStuk] = useState(false);
  return (
    <span className="relative flex-shrink-0 overflow-hidden flex items-center justify-center" style={{ width: breedte, height: hoogte, borderRadius: hoek, backgroundColor: "#dce4f2" }}>
      {src && !stuk ? <Image src={src} alt="" fill sizes={sizes} className="object-cover" onError={() => setStuk(true)} /> : <Car size={17} color={T.navy} style={{ opacity: 0.5 }} />}
    </span>
  );
}

export function Lijst({ children }: { children: ReactNode }) {
  return <div className="overflow-hidden" style={KAART}>{children}</div>;
}

/** Eén document of klant in een lijst. */
export function Rij({ foto, voor, titel, sub, status, bedrag, rechts, open, onClick, children }: {
  foto?: string; voor?: ReactNode; titel: string; sub: string; status?: ReactNode; bedrag?: string; rechts?: string;
  open: boolean; onClick: () => void; children?: ReactNode;
}) {
  return (
    <div style={{ borderBottom: `1px solid ${T.line}` }}>
      <button type="button" onClick={onClick} aria-expanded={open} className="w-full flex items-center gap-3 md:gap-4 px-4 md:px-5 py-3.5 text-left transition-colors hover:bg-[#f5f8fd]" style={{ borderRadius: 0, backgroundColor: open ? "#f5f8fd" : undefined }}>
        {voor ?? <Autofoto src={foto} />}
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-semibold truncate" style={{ color: T.navy }}>{titel}</span>
          <span className="block truncate" style={klein()}>{sub}</span>
          {status && <span className="flex flex-wrap gap-1.5 mt-1.5">{status}</span>}
        </span>
        <span className="text-right flex-shrink-0">
          {bedrag && <span className="block text-sm font-semibold whitespace-nowrap" style={{ color: T.navy }}>{bedrag}</span>}
          {rechts && <span className="block" style={klein()}>{rechts}</span>}
        </span>
      </button>
      {open && children}
    </div>
  );
}

/**
 * De knoppen onder een document. Eén mailknop; is de mail weg, dan staat er wanneer,
 * en kan opnieuw versturen alleen nog via de bewuste tweede stap.
 */
export function DocumentActies({ mailLabel, verstuurd, onMail, onPrint, onPdf, bezig, children }: {
  mailLabel: string;
  verstuurd?: string;
  onMail: () => void;
  onPrint: () => void;
  onPdf: () => void;
  bezig?: string;
  children?: ReactNode;
}) {
  const knop = "inline-flex items-center justify-center gap-2 px-3 text-[13px] font-semibold whitespace-nowrap transition-opacity hover:opacity-85 disabled:opacity-50 [&>svg]:flex-shrink-0";
  const licht = { minHeight: 42, backgroundColor: T.paper, color: T.navy, border: `1px solid ${T.line2}` };
  return (
    <div className="flex flex-col gap-3">
      {verstuurd ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3.5 py-2.5" style={{ backgroundColor: T.tintGroen, borderRadius: "var(--radius-control)" }}>
          <span className="inline-flex items-center gap-2 text-[13px] font-semibold" style={{ color: "#166534" }}><Check size={15} /> {verstuurd}</span>
          <button type="button" onClick={onMail} disabled={!!bezig} className="text-[12.5px] underline disabled:opacity-50" style={{ color: "#166534" }}>
            {bezig === "mail" ? "Versturen…" : "Toch opnieuw versturen"}
          </button>
        </div>
      ) : (
        <button type="button" onClick={onMail} disabled={!!bezig} className={`${knop} w-full`} style={{ minHeight: 46, backgroundColor: T.navy, color: "#ffffff" }}>
          {bezig === "mail" ? <Spinner size={14} tone="donker" /> : <Send size={15} />} {bezig === "mail" ? "Versturen…" : mailLabel}
        </button>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onPrint} disabled={!!bezig} className={`${knop} flex-1`} style={licht}><Printer size={15} /> {bezig === "print" ? "Voorbereiden…" : "Afdrukken"}</button>
        <button type="button" onClick={onPdf} disabled={!!bezig} className={`${knop} flex-1`} style={licht}><Download size={15} /> {bezig === "pdf" ? "PDF maken…" : "PDF"}</button>
        {children}
      </div>
    </div>
  );
}

export function IcoonKnop({ label, onClick, rood = false, actief = false, uit = false, children }: { label: string; onClick: () => void; rood?: boolean; actief?: boolean; uit?: boolean; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} disabled={uit} aria-label={label} title={label} className="inline-flex items-center justify-center flex-shrink-0 transition-opacity hover:opacity-75 disabled:opacity-40" style={{ width: 42, height: 42, color: actief ? "#ffffff" : rood ? T.rood : T.navy, backgroundColor: actief ? T.navy : T.paper, border: `1px solid ${rood ? "#fecaca" : T.line2}` }}>
      {children}
    </button>
  );
}

/** Een paar keuzes naast elkaar waarvan er altijd precies een aan staat. */
export function Segment<K extends string>({ label, opties, gekozen, kies, uit = false }: {
  label: string; opties: { id: K; label: string; kleur?: string }[]; gekozen: K; kies: (id: K) => void; uit?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className="grid gap-1 p-1" style={{ gridTemplateColumns: `repeat(${opties.length}, minmax(0, 1fr))`, backgroundColor: T.ink(0.06), borderRadius: 14 }}>
      {opties.map((o) => {
        const aan = gekozen === o.id;
        return (
          <button key={o.id} type="button" disabled={uit} aria-pressed={aan} onClick={() => kies(o.id)} className="px-1 text-[13px] font-semibold truncate disabled:opacity-50" style={{ minHeight: 38, borderRadius: 10, backgroundColor: aan ? T.paper : "transparent", color: aan ? o.kleur ?? T.navy : T.ink(0.65), boxShadow: aan ? "0 1px 4px rgba(0,19,55,0.15)" : undefined }}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Gegevens({ rijen }: { rijen: [string, string | undefined][] }) {
  return (
    <dl className="grid gap-x-4 gap-y-2 text-[13px]" style={{ gridTemplateColumns: "minmax(84px,auto) 1fr" }}>
      {rijen.filter(([, w]) => w).map(([label, w]) => (
        <div key={label} className="contents">
          <dt style={{ color: T.ink(0.62) }}>{label}</dt>
          <dd className="font-semibold min-w-0 break-words" style={{ color: T.navy }}>{w}</dd>
        </div>
      ))}
    </dl>
  );
}
