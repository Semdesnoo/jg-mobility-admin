"use client";

import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { T, body, klein, Foutmelding } from "./inkoop/ui";
import { Schakelaar } from "./AutoAntwoord";
import type { AgentStand } from "@/lib/taxatie-agent";

const PAD = "/api/admin/aanvragen/taxatie-agent";

/** Schakelaar en stand van de agent die zelf taxeert en het bod mailt. */
export default function TaxatieAgent() {
  const [stand, setStand] = useState<AgentStand | null>(null);
  const [geladen, setGeladen] = useState(0);
  const [fout, setFout] = useState("");
  const [bezig, setBezig] = useState(false);

  const haal = (opties?: RequestInit) =>
    fetch(PAD, opties).then(async (r) => {
      if (!r.ok) throw new Error();
      setStand(await r.json());
      setGeladen(Date.now());
    });
  useEffect(() => { haal().catch(() => setFout("De stand van de taxatie-agent kon niet worden opgehaald. Ververs de pagina.")); }, []);

  const wissel = async () => {
    setBezig(true);
    setFout("");
    await haal({ method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ aan: !stand?.aan }) }).catch(() => setFout("Wijzigen is niet gelukt. Probeer het opnieuw."));
    setBezig(false);
  };

  // De ronde hoort elke vijf minuten te lopen.
  const stil = !!stand?.aan && !!stand.laatste && geladen - new Date(stand.laatste).getTime() > 3_600_000;
  return (
    <div className="mb-4 flex flex-col gap-3">
      <div className="flex items-center gap-3 px-4 py-3" style={{ backgroundColor: T.paper, border: `1px solid ${T.line}`, borderRadius: "var(--radius-card)" }}>
        <Sparkles size={18} color={T.navy} className="flex-shrink-0" aria-hidden />
        <div className="min-w-0 flex-1">
          <p style={{ ...body(13.5, T.navy), fontWeight: 600 }}>Automatisch taxeren en bod mailen</p>
          <p style={klein()}>
            {!stand ? (fout ? "Stand onbekend" : "Laden…")
              : stand.aan ? `Bij twijfel wacht het bod op jou. ${stand.verstuurd} verstuurd in 7 dagen, ${stand.wacht} ${stand.wacht === 1 ? "wacht" : "wachten"} op je akkoord.`
              : "Staat uit. Je taxeert nieuwe aanvragen zelf."}
          </p>
        </div>
        <Schakelaar label="Automatisch taxeren en bod mailen" aan={!!stand?.aan} uit={!stand || bezig} onWissel={wissel} />
      </div>
      {(fout || stil) && <Foutmelding>{fout || "De agent heeft een uur niet gedraaid. Taxeer nieuwe aanvragen voorlopig zelf."}</Foutmelding>}
    </div>
  );
}
