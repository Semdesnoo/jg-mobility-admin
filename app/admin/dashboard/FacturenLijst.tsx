"use client";

import { useState } from "react";
import { Archive, FileText, Pencil, Plus, Trash2, X } from "lucide-react";
import { T, klein, Empty, Spinner } from "./inkoop/ui";
import {
  Blok, Cijfers, DocumentActies, Gegevens, IcoonKnop, Keuzes, Kop, KopKnop, Lijst, MaandGrafiek, Rij, Status, Zoekveld,
  euro, maandenVan, useAutoFoto,
} from "./Administratie";
import Dropdown from "./Dropdown";
import { factuurTotaal } from "@/lib/bedrag";
import { boekDatum, maandSleutel, parseDatum } from "@/lib/factuur-periode";
import { FACTUUR_STATUS, formatVerstuurd, type Factuur } from "./DashboardHub";

type Filter = "alles" | "concept" | "open" | "telaat" | "betaald" | "bedanken";
type Periode = "alles" | "maand" | "kwartaal" | "jaar";

const gemaildOp = (f: Factuur) => f.bedankmail_verstuurd_op || f.factuurmail_verstuurd_op || f.reviewmail_verstuurd_op || "";

function isTeLaat(f: Factuur): boolean {
  const verval = parseDatum(f.vervaldatum);
  return f.status === "verzonden" && !!verval && verval < new Date(new Date().setHours(0, 0, 0, 0));
}

function past(f: Factuur, filter: Filter): boolean {
  if (filter === "alles") return true;
  if (filter === "open") return f.status === "verzonden";
  if (filter === "telaat") return isTeLaat(f);
  if (filter === "bedanken") return f.status === "betaald" && !gemaildOp(f);
  return f.status === filter;
}

function inPeriode(f: Factuur, periode: Periode): boolean {
  if (periode === "alles") return true;
  const d = boekDatum(f);
  const nu = new Date();
  if (!d || d.getFullYear() !== nu.getFullYear()) return false;
  if (periode === "maand") return d.getMonth() === nu.getMonth();
  return periode === "jaar" || Math.floor(d.getMonth() / 3) === Math.floor(nu.getMonth() / 3);
}

const som = (lijst: Factuur[]) => lijst.reduce((s, f) => s + factuurTotaal(f), 0);

export default function FacturenLijst({ facturen, laden, nieuwste, bezig, onSluitNieuwste, onNieuw, onArchief, onPrint, onPdf, onMail, onStatus, onBewerk, onVerwijder }: {
  facturen: Factuur[];
  laden: boolean;
  nieuwste: Factuur | null;
  /** Welke factuur er nu een PDF maakt. */
  bezig: Record<string, string>;
  onSluitNieuwste: () => void;
  onNieuw: () => void;
  onArchief: () => void;
  onPrint: (f: Factuur) => void;
  onPdf: (f: Factuur) => void;
  onMail: (f: Factuur) => void;
  onStatus: (id: string, status: string) => void;
  onBewerk: (f: Factuur) => void;
  onVerwijder: (id: string) => void;
}) {
  const [filter, setFilter] = useState<Filter>("alles");
  const [periode, setPeriode] = useState<Periode>("alles");
  const [zoek, setZoek] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const foto = useAutoFoto();

  const jaar = new Date().getFullYear();
  const definitief = facturen.filter((f) => f.status !== "concept");
  const perMaand = new Map<string, number>();
  for (const f of definitief) {
    const d = boekDatum(f);
    if (d) perMaand.set(maandSleutel(d), (perMaand.get(maandSleutel(d)) ?? 0) + factuurTotaal(f));
  }
  const ditJaar = definitief.filter((f) => boekDatum(f)?.getFullYear() === jaar);
  const open = facturen.filter((f) => past(f, "open"));
  const teLaat = facturen.filter((f) => past(f, "telaat"));
  const bedanken = facturen.filter((f) => past(f, "bedanken"));

  const term = zoek.trim().toLowerCase();
  const zichtbaar = facturen
    .filter((f) => past(f, filter) && inPeriode(f, periode))
    .filter((f) => !term || [f.factuur_nr, f.klant_naam, f.auto_merk, f.auto_model, f.auto_kenteken].join(" ").toLowerCase().includes(term))
    .sort((a, b) => b.factuur_nr.localeCompare(a.factuur_nr));

  const actiesVoor = (f: Factuur, extra?: React.ReactNode) => (
    <DocumentActies
      mailLabel="Bedankmail versturen"
      verstuurd={gemaildOp(f) ? `Gemaild op ${formatVerstuurd(gemaildOp(f))}` : undefined}
      onMail={() => onMail(f)}
      onPrint={() => onPrint(f)}
      onPdf={() => onPdf(f)}
      bezig={bezig[f.id]}
    >
      {extra}
    </DocumentActies>
  );

  return (
    <>
      <Kop titel="Verkoopfacturen" sub={`${facturen.length} facturen`}>
        <KopKnop licht onClick={onArchief}><Archive size={15} /> Jaaroverzicht en export</KopKnop>
        <KopKnop onClick={onNieuw}><Plus size={15} /> Nieuwe factuur</KopKnop>
      </Kop>

      <div className="px-4 md:px-8 py-5 flex flex-col gap-4">
        {nieuwste && (
          <Blok titel={`Factuur ${nieuwste.factuur_nr} is opgeslagen`} sub="Druk hem af of stuur de klant de bedankmail." rechts={<IcoonKnop label="Sluiten" onClick={onSluitNieuwste}><X size={15} /></IcoonKnop>}>
            {actiesVoor(nieuwste)}
          </Blok>
        )}

        {laden ? (
          <div className="flex justify-center py-24"><Spinner size={22} /></div>
        ) : facturen.length === 0 ? (
          <Empty icon={<FileText size={30} color={T.ink(0.3)} />} title="Nog geen facturen" body="Maak de eerste factuur met de knop Nieuwe factuur." />
        ) : (
          <>
            <Cijfers items={[
              { label: `Gefactureerd in ${jaar}`, waarde: euro(som(ditJaar)), sub: `${ditJaar.length} facturen, incl. btw` },
              { label: "Nog te ontvangen", waarde: euro(som(open)), sub: `${open.length} openstaand` },
              { label: "Te laat", waarde: euro(som(teLaat)), sub: teLaat.length ? `${teLaat.length} over de vervaldatum` : "Niets over de vervaldatum", kleur: teLaat.length ? T.rood : undefined },
              { label: "Nog te bedanken", waarde: String(bedanken.length), sub: "Betaald, nog geen mail gehad" },
            ]} />

            <Blok titel={`Gefactureerd per maand in ${jaar}`} sub="Inclusief btw, zonder concepten">
              <MaandGrafiek hoogte={120} reeksen={[{ naam: "Gefactureerd", kleur: T.blauw }]} punten={maandenVan(jaar).map((m) => ({ sleutel: m, waarden: [perMaand.get(m) ?? 0] }))} />
            </Blok>

            <Keuzes<Filter> gekozen={filter} kies={setFilter} opties={[
              { id: "alles", label: "Alles", aantal: facturen.length },
              { id: "concept", label: "Concept", aantal: facturen.length - definitief.length },
              { id: "open", label: "Openstaand", aantal: open.length },
              { id: "telaat", label: "Te laat", aantal: teLaat.length },
              { id: "betaald", label: "Betaald", aantal: facturen.filter((f) => f.status === "betaald").length },
              { id: "bedanken", label: "Nog te bedanken", aantal: bedanken.length },
            ]} />
            <div className="flex flex-col sm:flex-row gap-2">
              <Zoekveld waarde={zoek} zet={setZoek} plaats="Zoek klant, auto of nummer" />
              <div className="w-full sm:w-52">
                <Dropdown style={{ minHeight: 42, padding: "0 14px", fontSize: 14, fontWeight: 600, color: "#001337", backgroundColor: "#ffffff", border: "1px solid rgba(0,19,55,0.12)", borderRadius: "var(--radius-control)" }} value={periode} onChange={(v) => setPeriode(v as Periode)} options={[
                  { value: "alles", label: "Alle periodes" },
                  { value: "maand", label: "Deze maand" },
                  { value: "kwartaal", label: "Dit kwartaal" },
                  { value: "jaar", label: "Dit jaar" },
                ]} />
              </div>
            </div>

            {zichtbaar.length === 0 ? (
              <Empty icon={<FileText size={30} color={T.ink(0.3)} />} title="Geen facturen gevonden" body="Kies een andere periode, status of zoekterm." />
            ) : (
              <Lijst>
                {zichtbaar.map((f) => {
                  const s = FACTUUR_STATUS[f.status] ?? FACTUUR_STATUS.concept;
                  const auto = [f.auto_merk, f.auto_model, f.auto_bouwjaar].filter(Boolean).join(" ");
                  return (
                    <Rij
                      key={f.id}
                      foto={foto(f.auto_kenteken)}
                      titel={f.klant_naam || "Naamloos"}
                      sub={[f.factuur_nr, auto, f.auto_kenteken?.toUpperCase()].filter(Boolean).join(" · ")}
                      status={
                        <>
                          <Status kleur={s.color} vlak={s.bg}>{s.label}</Status>
                          {isTeLaat(f) && <Status kleur={T.rood} vlak={T.tintRood}>Te laat</Status>}
                          {gemaildOp(f) && <Status kleur="#166534" vlak={T.tintGroen}>Gemaild</Status>}
                        </>
                      }
                      bedrag={euro(factuurTotaal(f))}
                      rechts={f.datum}
                      open={openId === f.id}
                      onClick={() => setOpenId(openId === f.id ? null : f.id)}
                    >
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 px-4 md:px-5 pt-2 pb-5" style={{ backgroundColor: "#f5f8fd" }}>
                        <div>
                          <Gegevens rijen={[
                            ["Adres", [f.klant_adres, f.klant_postcode, f.klant_stad].filter(Boolean).join(", ")],
                            ["E-mail", f.klant_email],
                            ["Telefoon", f.klant_telefoon],
                            ["Auto", auto],
                            ["Kilometers", f.auto_km ? `${parseInt(f.auto_km).toLocaleString("nl-NL")} km` : ""],
                            ["Btw", f.btw_type === "21" ? "21%" : "Marge"],
                            ["Betaling", f.betaalwijze === "bank" ? "Bank" : "Contant"],
                            ["Vervaldatum", f.vervaldatum],
                          ]} />
                          {f.notitie && <p className="mt-3 whitespace-pre-line" style={klein()}>{f.notitie}</p>}
                        </div>
                        <div className="flex flex-col gap-4">
                          <div>
                            <p className="mb-1.5" style={{ ...klein(), fontWeight: 600 }}>Status</p>
                            <div className="grid grid-cols-3 gap-1 p-1" style={{ backgroundColor: T.ink(0.06), borderRadius: 14 }}>
                              {Object.entries(FACTUUR_STATUS).map(([id, st]) => (
                                <button key={id} type="button" aria-pressed={f.status === id} onClick={() => onStatus(f.id, id)} className="text-[13px] font-semibold" style={{ minHeight: 38, borderRadius: 10, backgroundColor: f.status === id ? T.paper : "transparent", color: f.status === id ? st.color : T.ink(0.65), boxShadow: f.status === id ? "0 1px 4px rgba(0,19,55,0.15)" : undefined }}>
                                  {st.label}
                                </button>
                              ))}
                            </div>
                          </div>
                          {actiesVoor(f, <>
                            <IcoonKnop label="Factuur bewerken" onClick={() => onBewerk(f)}><Pencil size={15} /></IcoonKnop>
                            <IcoonKnop label="Factuur verwijderen" rood onClick={() => onVerwijder(f.id)}><Trash2 size={15} /></IcoonKnop>
                          </>)}
                        </div>
                      </div>
                    </Rij>
                  );
                })}
              </Lijst>
            )}
          </>
        )}
      </div>
    </>
  );
}
