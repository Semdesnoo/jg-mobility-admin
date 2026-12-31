"use client";

import { useEffect, useState } from "react";
import { T, klein } from "./inkoop/ui";
import type { AutoAntwoordStand } from "@/lib/mailbox-aanvragen";

export function Schakelaar({ label, aan, uit, onWissel }: { label: string; aan: boolean; uit: boolean; onWissel: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={aan} aria-label={label} disabled={uit} onClick={onWissel} className="flex items-center justify-center flex-shrink-0 disabled:opacity-50" style={{ width: 52, height: 44 }}>
      <span className="relative block" style={{ width: 44, height: 26, borderRadius: 999, backgroundColor: aan ? T.groen : "#7c89a3" }}>
        <span className="absolute transition-all" style={{ top: 3, left: aan ? 21 : 3, width: 20, height: 20, borderRadius: 999, backgroundColor: "#ffffff" }} />
      </span>
    </button>
  );
}

/** Schakelaar en stand van de automatische ontvangstbevestiging. Kijkt bij openen meteen naar nieuwe mail. */
export default function AutoAntwoord({ onNieuw }: { onNieuw: () => void }) {
  const [stand, setStand] = useState<AutoAntwoordStand | null>(null);
  const [fout, setFout] = useState("");
  const [bezig, setBezig] = useState(false);

  useEffect(() => {
    fetch("/api/admin/aanvragen/mailbox", { method: "POST" })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error();
        setStand(d.stand);
        if (d.aanvragen > 0) onNieuw();
      })
      .catch(() => setFout("De nieuwe mail kon niet worden opgehaald. Ververs de pagina."));
    // Eén keer bij openen; daarna doet de vaste ronde het werk.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const wissel = async () => {
    if (!stand) return;
    setBezig(true);
    setFout("");
    try {
      const r = await fetch("/api/admin/aanvragen/mailbox", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ aan: !stand.aan }),
      });
      if (!r.ok) throw new Error();
      setStand(await r.json());
    } catch {
      setFout("Wijzigen is niet gelukt. Probeer het opnieuw.");
    } finally {
      setBezig(false);
    }
  };

  const probleem =
    fout ||
    (stand?.aan && stand.laatste?.fout) ||
    (stand?.mislukt ? `${stand.mislukt === 1 ? "1 bevestiging is" : `${stand.mislukt} bevestigingen zijn`} mogelijk niet verstuurd. Kijk in de notitie bij de aanvraag en antwoord zelf.` : "");
  return (
    <div className="flex items-center gap-2 sm:text-right" style={{ maxWidth: 380 }}>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-semibold" style={{ color: T.navy }}>Ontvangst automatisch bevestigen</p>
        <p role={probleem ? "alert" : undefined} style={klein(probleem ? T.rood : undefined)}>
          {probleem || (!stand ? "Nieuwe mail ophalen…" : stand.aan ? `Zonder bedrag, ${stand.verstuurd} verstuurd in 7 dagen` : "Staat uit, klantmails krijgen geen antwoord")}
        </p>
      </div>
      <Schakelaar label="Ontvangst automatisch bevestigen" aan={!!stand?.aan} uit={!stand || bezig} onWissel={wissel} />
    </div>
  );
}
