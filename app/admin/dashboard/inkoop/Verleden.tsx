"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Check, HelpCircle, History } from "lucide-react";
import { T, body, klein, Btn, Foutmelding, Panel, Pill, Spinner } from "./ui";
import { beoordeel, datumNL, haalVerleden, hogereStand, tijdlijn, type Ernst, type KmMeting, type Punt, type Verleden as Gegevens } from "./historie";

const STIJL: Record<Ernst, { kleur: string; vlak: string; Icoon: typeof Check }> = {
  rood: { kleur: T.rood, vlak: T.tintRood, Icoon: AlertTriangle },
  geel: { kleur: T.amber, vlak: T.tintAmber, Icoon: AlertTriangle },
  onbekend: { kleur: T.blauw, vlak: T.tintBlauw, Icoon: HelpCircle },
  ok: { kleur: T.groen, vlak: T.tintGroen, Icoon: Check },
};

const RAPPORT = "https://www.rdw.nl/uw-voertuig-en-uw-gegevens/informatie-over-uw-voertuig/rdw-voertuigrapport-aanvragen";

/** Wat niet in open data staat en dus van de verkoper moet komen. */
const NAVRAAG = [
  ["RDW-voertuigrapport", "Alle kilometerstanden en soorten eigenaren. De verkoper vraagt het aan met DigiD."],
  ["Onderhoud", "Boekjes, facturen of digitale historie bij de merkdealer."],
  ["Schade", "Vraag ernaar en meet de lakdikte."],
  ["Financiering", "Vraag om een aflosnota als er nog een lening of lease op zit."],
];

function PuntRij({ punt }: { punt: Punt }) {
  const { kleur, vlak, Icoon } = STIJL[punt.ernst];
  return (
    <li className="flex items-start gap-3 py-2.5" style={{ borderBottom: `1px solid ${T.line}` }}>
      <span className="flex items-center justify-center flex-shrink-0 rounded-full" style={{ width: 26, height: 26, backgroundColor: vlak }}>
        <Icoon size={14} color={kleur} aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block" style={{ ...body(13.5, punt.ernst === "ok" ? T.navy : kleur), fontWeight: 600 }}>{punt.titel}</span>
        {punt.uitleg && <span className="block" style={klein()}>{punt.uitleg}</span>}
      </span>
    </li>
  );
}

/** Geef `key={kenteken}` mee, dan begint elke auto met een schoon paneel. */
export default function Verleden({ kenteken, km }: { kenteken: string; km: number }) {
  const [rdw, setRdw] = useState<Gegevens | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [eigen, setEigen] = useState<KmMeting[] | null | undefined>(undefined);

  const laad = useCallback(() => {
    haalVerleden(kenteken).then(setRdw).catch((e) => setFout(e instanceof Error ? e.message : String(e)));
    fetch(`/api/admin/km-historie?kenteken=${encodeURIComponent(kenteken)}`)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then(setEigen);
  }, [kenteken]);
  useEffect(laad, [laad]);

  if ((!rdw && !fout) || eigen === undefined) {
    return (
      <Panel title="Verleden van de auto" icon={<History size={13} />}>
        <p className="flex items-center gap-2.5" role="status" style={body(13)}><Spinner /> Gegevens ophalen bij de RDW…</p>
      </Panel>
    );
  }

  const eigenPunt = hogereStand(eigen, km);
  const punten = rdw ? beoordeel(rdw, eigen, km) : eigenPunt ? [eigenPunt] : [];
  const tel = (e: Ernst) => punten.filter((p) => p.ernst === e).length;
  const [oordeel, ernst]: [string, Ernst] = tel("rood")
    ? [`${tel("rood")} ${tel("rood") === 1 ? "risico" : "risico's"}`, "rood"]
    : tel("geel") ? [`${tel("geel")} ${tel("geel") === 1 ? "aandachtspunt" : "aandachtspunten"}`, "geel"]
    : fout || tel("onbekend") ? ["Niet volledig", "onbekend"]
    : ["Niets gevonden", "ok"];
  const momenten = tijdlijn(rdw ?? { v: {}, keuringen: [], gebreken: [], recalls: [] }, eigen);
  const isImport = punten.some((p) => p.titel === "Importauto");
  const navraag = isImport
    ? [["Buitenlandse historie", "Zoek op chassisnummer, bijvoorbeeld bij Car-Pass (België) of Carfax."], ...NAVRAAG]
    : NAVRAAG;

  return (
    <Panel
      title="Verleden van de auto"
      icon={<History size={13} />}
      actions={<Pill color={STIJL[ernst].kleur} bg={STIJL[ernst].vlak}>{oordeel}</Pill>}
    >
      {fout && (
        <div className="flex flex-col items-start gap-3 mb-4">
          <Foutmelding>{fout}</Foutmelding>
          <Btn variant="ghost" size="sm" onClick={() => { setFout(null); setEigen(undefined); laad(); }}>Opnieuw proberen</Btn>
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
        <div className="min-w-0">
          <ul>{punten.map((p) => <PuntRij key={p.titel} punt={p} />)}</ul>
          {!!rdw?.recalls?.length && (
            <>
              <h4 className="mt-5 mb-1" style={{ ...body(13.5, T.navy), fontWeight: 600 }}>Terugroepacties</h4>
              {rdw.recalls.map((r, i) => (
                <p key={i} className="py-2" style={klein()}>
                  <strong style={{ color: r.code_status === "O" ? T.rood : T.navy }}>{r.status ?? "Status onbekend"}.</strong>{" "}
                  {r.omschrijving ?? "Omschrijving niet opgehaald"}
                </p>
              ))}
            </>
          )}
        </div>
        <div className="min-w-0">
          {momenten.length > 0 && <h4 className="mb-2" style={{ ...body(13.5, T.navy), fontWeight: 600 }}>Tijdlijn</h4>}
          <ol style={{ borderLeft: `2px solid ${T.line2}`, marginLeft: 5 }}>
            {momenten.map((m, i) => (
              <li key={i} className="relative pl-5 pb-4">
                <span className="absolute rounded-full" style={{ left: -7, top: 5, width: 12, height: 12, border: "2px solid #ffffff", backgroundColor: m.ernst ? STIJL[m.ernst].kleur : T.navy }} />
                <span className="block" style={klein()}>{datumNL(m.datum)}</span>
                <span className="block" style={{ ...body(13.5, T.navy), fontWeight: 600 }}>{m.titel}</span>
                {m.uitleg && <span className="block" style={klein()}>{m.uitleg}</span>}
              </li>
            ))}
          </ol>
          <h4 className="mt-3 mb-1" style={{ ...body(13.5, T.navy), fontWeight: 600 }}>Navragen bij de verkoper</h4>
          {navraag.map(([titel, uitleg]) => (
            <div key={titel} className="py-1.5">
              <label className="flex items-start gap-3 cursor-pointer py-1">
                <input type="checkbox" className="mt-1 flex-shrink-0" style={{ width: 18, height: 18, accentColor: T.navy }} />
                <span>
                  <span className="block" style={{ ...body(13.5, T.navy), fontWeight: 600 }}>{titel}</span>
                  <span className="block" style={klein()}>{uitleg}</span>
                </span>
              </label>
              {titel === "RDW-voertuigrapport" && (
                <a href={RAPPORT} target="_blank" rel="noopener noreferrer" className="inline-block py-1" style={{ ...klein(T.blauw), fontWeight: 600, marginLeft: 30 }}>Naar de RDW</a>
              )}
            </div>
          ))}
        </div>
      </div>
      <p className="mt-4" style={klein()}>
        Keuringen gaan terug tot januari 2024. Losse kilometerstanden, schade, onderhoud en eerdere eigenaren staan niet in de open RDW-data.
      </p>
    </Panel>
  );
}
