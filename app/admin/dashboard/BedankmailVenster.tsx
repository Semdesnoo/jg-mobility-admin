"use client";

import { useEffect, useRef, useState } from "react";
import { Send, Star, X } from "lucide-react";
import { T, klein, Foutmelding, Spinner } from "./inkoop/ui";
import { bedankMail, mailGegevens } from "@/lib/mail-sjabloon";
import type { Factuur } from "./DashboardHub";

/** De enige mail bij een verkoop: bedankje met reviewvraag, en naar keuze de factuur erbij. */
export default function BedankmailVenster({ factuur: f, onSluit, onVerstuur }: {
  factuur: Factuur;
  onSluit: () => void;
  onVerstuur: (metFactuur: boolean) => Promise<void>;
}) {
  const [metFactuur, setMetFactuur] = useState(true);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");
  const vinkje = useRef<HTMLInputElement>(null);
  const betaald = f.status === "betaald";
  const mail = bedankMail(mailGegevens(f, metFactuur));

  useEffect(() => { vinkje.current?.focus(); }, []);
  useEffect(() => {
    const toets = (e: KeyboardEvent) => { if (e.key === "Escape" && !bezig) onSluit(); };
    document.addEventListener("keydown", toets);
    return () => document.removeEventListener("keydown", toets);
  }, [bezig, onSluit]);

  const verstuur = async () => {
    setBezig(true);
    setFout("");
    try {
      await onVerstuur(metFactuur);
      onSluit();
    } catch (e) {
      setFout(e instanceof Error ? e.message : String(e));
      setBezig(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center sm:p-4" style={{ backgroundColor: "rgba(0,19,55,0.45)" }} onMouseDown={(e) => { if (e.target === e.currentTarget && !bezig) onSluit(); }} role="dialog" aria-modal="true" aria-label="Bedankmail versturen">
      <div className="w-full flex flex-col overflow-hidden rounded-t-[22px] sm:rounded-[22px]" style={{ maxWidth: 940, maxHeight: "94dvh", backgroundColor: T.paper }}>
        <div className="flex items-center justify-between gap-3 px-5 py-4" style={{ borderBottom: `1px solid ${T.line}` }}>
          <div className="min-w-0">
            <p className="text-base font-semibold" style={{ color: T.navy }}>Bedankmail versturen</p>
            <p className="truncate" style={klein()}>Naar {f.klant_email}</p>
          </div>
          <button type="button" onClick={onSluit} disabled={bezig} aria-label="Sluiten" className="inline-flex items-center justify-center flex-shrink-0" style={{ width: 42, height: 42, border: `1px solid ${T.line2}`, color: T.navy }}><X size={16} /></button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto jg-scroll grid grid-cols-1 md:grid-cols-[320px_1fr]">
          <div className="p-5 flex flex-col gap-3">
            <label className="flex items-start gap-3 p-3.5 cursor-pointer" style={{ border: `1.5px solid ${metFactuur ? T.navy : T.line2}`, borderRadius: "var(--radius-control)" }}>
              <input ref={vinkje} type="checkbox" checked={metFactuur} disabled={bezig} onChange={(e) => setMetFactuur(e.target.checked)} style={{ width: 20, height: 20, accentColor: T.navy, flexShrink: 0, marginTop: 1 }} />
              <span>
                <span className="block text-sm font-semibold" style={{ color: T.navy }}>Factuur meesturen</span>
                <span className="block" style={klein()}>
                  {betaald ? `${f.factuur_nr} als PDF, met het stempel Betaald.` : `${f.factuur_nr} als PDF, met de betaalgegevens in de mail. Hij staat nog niet op betaald.`}
                </span>
              </span>
            </label>
            <div className="flex items-start gap-3 p-3.5" style={{ backgroundColor: T.wash, borderRadius: "var(--radius-control)" }}>
              <Star size={18} color="#b8860b" className="flex-shrink-0 mt-0.5" />
              <span>
                <span className="block text-sm font-semibold" style={{ color: T.navy }}>Vraag om een Google-review</span>
                <span className="block" style={klein()}>Staat altijd in deze mail.</span>
              </span>
            </div>
            {f.status === "concept" && metFactuur && <p style={klein()}>Na het versturen gaat deze factuur van Concept naar Verzonden.</p>}
            <p style={klein()}>De klant krijgt per verkoop maar één mail.</p>
            {fout && <Foutmelding>{fout}</Foutmelding>}
          </div>
          <div className="p-3 md:p-4 min-w-0" style={{ backgroundColor: "#eef0f4" }}>
            <p className="mb-2 px-1 truncate" style={klein()}>Onderwerp: <strong style={{ color: T.navy }}>{mail.onderwerp}</strong></p>
            <iframe title="Voorbeeld van de mail" sandbox="" srcDoc={mail.html} className="w-full block h-[340px] md:h-[500px]" style={{ border: 0, backgroundColor: "#eef0f4", borderRadius: 10 }} />
          </div>
        </div>

        <div className="px-5 py-4 flex gap-2 justify-end" style={{ borderTop: `1px solid ${T.line}`, paddingBottom: "calc(16px + env(safe-area-inset-bottom, 0px))" }}>
          <button type="button" onClick={onSluit} disabled={bezig} className="px-4 text-sm font-semibold disabled:opacity-50" style={{ minHeight: 44, color: T.navy, border: `1px solid ${T.line2}` }}>Annuleren</button>
          <button type="button" onClick={verstuur} disabled={bezig} className="inline-flex items-center justify-center gap-2 px-5 text-sm font-semibold disabled:opacity-60" style={{ minHeight: 44, backgroundColor: T.navy, color: "#ffffff" }}>
            {bezig ? <Spinner size={14} tone="donker" /> : <Send size={15} />} {bezig ? "Versturen…" : metFactuur ? "Verstuur met factuur" : "Verstuur zonder factuur"}
          </button>
        </div>
      </div>
    </div>
  );
}
