"use client";

import { useState } from "react";
import Link from "next/link";
import { Camera, Car, Eye, EyeOff, LayoutGrid, List, Pencil, Plus, Trash2 } from "lucide-react";
import { T, klein, Empty, Foutmelding } from "./inkoop/ui";
import { Autofoto, BalkRijen, Blok, Cijfers, IcoonKnop, Keuzes, Kop, MaandGrafiek, Segment, Status, Zoekveld, euro, maandenVan } from "./Administratie";
import Dropdown from "./Dropdown";
import { useDialoog } from "./Dialoog";
import { prijsTekst } from "@/lib/prijs";
import type { Auto } from "./DashboardHub";

type AutoStatus = "beschikbaar" | "gereserveerd" | "verkocht";
type Sortering = "nieuw" | "oud" | "duur" | "goedkoop" | "km" | "naam";

const DAG = 86_400_000;
const LANG = 90;

const tijd = (iso?: string) => (iso ? new Date(iso).getTime() || null : null);

export function standtijdDagen(auto: Auto): number | null {
  const start = tijd(auto.toegevoegd_op);
  return start === null ? null : Math.max(0, Math.round((Date.now() - start) / DAG));
}

/** Hoeveel dagen een verkochte auto in de voorraad stond. */
function verkoopDagen(auto: Auto): number | null {
  const van = tijd(auto.toegevoegd_op);
  const tot = tijd(auto.verkocht_op);
  return van === null || tot === null ? null : Math.max(0, Math.round((tot - van) / DAG));
}

// APK staat er in twee smaken in: "MM-JJJJ" (RDW-lookup) en "DD-MM-JJJJ" (handmatig
// ingevuld). Geeft het aantal maanden tot verval terug, of null als het onbekend is.
export function maandenTotApk(apk: string | undefined): number | null {
  const m = apk?.match(/^(?:\d{1,2}-)?(\d{1,2})-(\d{4})$/);
  if (!m) return null;
  const maand = Number(m[1]);
  if (maand < 1 || maand > 12) return null;
  const nu = new Date();
  return (Number(m[2]) - nu.getFullYear()) * 12 + (maand - (nu.getMonth() + 1));
}

/** Wat er aan een auto in de voorraad moet gebeuren. */
function aandacht(a: Auto): string[] {
  const apk = maandenTotApk(a.apk);
  const dagen = standtijdDagen(a);
  return [
    !a.fotos?.length && "Geen foto's",
    apk !== null && apk < 0 && "APK verlopen",
    apk !== null && apk >= 0 && apk <= 1 && "APK verloopt bijna",
    dagen !== null && dagen >= LANG && `Al ${dagen} dagen te koop`,
  ].filter((x): x is string => !!x);
}

const statusVan = (a: Auto): AutoStatus => (a.verkocht ? "verkocht" : a.gereserveerd ? "gereserveerd" : "beschikbaar");
const gemiddelde = (n: (number | null)[]) => {
  const bekend = n.filter((x): x is number => x !== null);
  return bekend.length ? Math.round(bekend.reduce((s, x) => s + x, 0) / bekend.length) : null;
};
const dagenTekst = (n: number | null) => (n === null ? "Onbekend" : `${n} ${n === 1 ? "dag" : "dagen"}`);

const KIES: React.CSSProperties = { minHeight: 42, paddingLeft: 14, borderColor: T.line2 };

export default function VoorraadContent({ autos: alle, refresh }: { autos: Auto[]; refresh: () => void }) {
  const [toon, setToon] = useState<"voorraad" | "verkocht">("voorraad");
  const [lijst, setLijst] = useState(false);
  const [zoek, setZoek] = useState("");
  const [merk, setMerk] = useState("");
  const [brandstof, setBrandstof] = useState("");
  const [maxPrijs, setMaxPrijs] = useState("");
  const [soort, setSoort] = useState("");
  const [sortering, setSortering] = useState<Sortering>("nieuw");
  const [bezig, setBezig] = useState<number | null>(null);
  const [fout, setFout] = useState("");
  const { vraag, vraagTekst } = useDialoog();

  const opVoorraad = alle.filter((a) => !a.verkocht);
  const verkocht = alle.filter((a) => a.verkocht);
  const isVerkocht = toon === "verkocht";
  const autos = isVerkocht ? verkocht : opVoorraad;

  /** Voert een wijziging uit en ververst pas als de server hem heeft bevestigd. */
  const doe = async (a: Auto, url: string, opties: RequestInit) => {
    setBezig(a.id);
    setFout("");
    try {
      const r = await fetch(url, opties);
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d.ok === false) throw new Error();
      refresh();
    } catch {
      setFout(`${a.merk} ${a.model} is niet gewijzigd. Probeer het opnieuw.`);
    } finally {
      setBezig(null);
    }
  };
  const wijzig = (a: Auto, velden: object) =>
    doe(a, `/api/admin/autos/${a.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(velden) });

  const zetStatus = async (a: Auto, status: AutoStatus) => {
    if (status === statusVan(a)) return;
    const naam = `${a.merk} ${a.model}${a.kenteken ? ` (${a.kenteken})` : ""}`;
    if (status === "gereserveerd" && !(await vraag({
      titel: `${naam} reserveren?`,
      tekst: "De auto blijft in de voorraad staan en krijgt op de website het label Gereserveerd. Je kunt de status later terugzetten.",
      bevestig: "Reserveren",
    }))) return;
    if (status !== "verkocht") return wijzig(a, { status });

    if (!(await vraag({
      titel: `${naam} op verkocht zetten?`,
      tekst: "De auto verhuist naar Verkocht en krijgt op de website het label Verkocht. Als verkoopdatum wordt vandaag genoteerd. Je kunt de status later terugzetten.",
      bevestig: "Verkocht melden",
    }))) return;
    // Op dit bedrag ijkt de taxatietool zichzelf. Overslaan mag: liever een gat dan de
    // vraagprijs die stilzwijgend als verkoopprijs wordt geboekt.
    const ingevuld = await vraagTekst({
      titel: "Voor welk bedrag is hij weggegaan?",
      tekst: "Alleen de auto zelf, zonder garantie, extra's of afleverkosten. Hiermee leert de taxatietool wat jouw auto's in het echt opbrengen.\n\nWeet je het nu niet? Klik Annuleren; je kunt het later invullen bij Inkoop & Taxatie, Prijsgeheugen.",
      plaats: a.prijs ? String(a.prijs) : "0",
      beginwaarde: a.prijs ? String(a.prijs) : "",
      bevestig: "Vastleggen",
    });
    const verkoopprijs = ingevuld ? parseInt(ingevuld.replace(/\D/g, "")) || 0 : 0;
    await wijzig(a, verkoopprijs > 0 ? { status, verkoopprijs } : { status });
  };

  const verwijder = async (a: Auto) => {
    const akkoord = await vraag({
      titel: `${a.merk} ${a.model} verwijderen?`,
      tekst: "De auto verdwijnt uit de voorraad en meteen ook van de website. Dit is niet ongedaan te maken.",
      bevestig: "Verwijderen",
      gevaar: true,
    });
    if (akkoord) await doe(a, `/api/admin/delete-car?id=${a.id}`, { method: "DELETE" });
  };

  // Streepjes tellen niet mee: een kenteken wordt met en zonder getypt.
  const term = zoek.trim().toLowerCase().replace(/-/g, "");
  // Bij verkochte auto's telt de verkoopdatum, anders de dag dat hij binnenkwam.
  const moment = (a: Auto) => tijd(isVerkocht ? a.verkocht_op : a.toegevoegd_op) ?? 0;
  const zichtbaar = autos
    .filter((a) =>
      (!merk || a.merk === merk) &&
      (!brandstof || a.brandstof === brandstof) &&
      (!maxPrijs || a.prijs <= Number(maxPrijs)) &&
      (isVerkocht || !soort || (soort === "aandacht" ? aandacht(a).length > 0 : soort === "verborgen" ? !!a.verborgen : statusVan(a) === soort)) &&
      `${a.merk} ${a.model} ${a.versie ?? ""} ${a.bouwjaar} ${a.brandstof} ${a.kenteken ?? ""} ${a.vin ?? ""}`.toLowerCase().replace(/-/g, "").includes(term))
    .sort((a, b) => {
      switch (sortering) {
        case "nieuw": return moment(b) - moment(a);
        // Zonder datum onderaan: die auto is niet de oudste, we weten het alleen niet.
        case "oud": return (moment(a) || Infinity) - (moment(b) || Infinity) || 0;
        case "duur": return b.prijs - a.prijs;
        case "goedkoop": return a.prijs - b.prijs;
        case "km": return a.km - b.km;
        case "naam": return `${a.merk} ${a.model}`.localeCompare(`${b.merk} ${b.model}`);
      }
    });
  const filterAan = !!(term || merk || brandstof || maxPrijs || soort);
  const wis = () => { setZoek(""); setMerk(""); setBrandstof(""); setMaxPrijs(""); setSoort(""); };
  const keuzes = (veld: "merk" | "brandstof", leeg: string) => [
    { value: "", label: leeg },
    ...[...new Set(autos.map((a) => a[veld]))].filter(Boolean).sort().map((v) => ({ value: v, label: v })),
  ];

  const dagen = opVoorraad.map(standtijdDagen);
  const tussen = (van: number, tot: number) => dagen.filter((d) => d !== null && d >= van && d <= tot).length;
  const metAandacht = opVoorraad.filter((a) => aandacht(a).length);
  const waarde = opVoorraad.reduce((s, a) => s + a.prijs, 0);
  const jaar = Math.max(...verkocht.map((a) => (tijd(a.verkocht_op) ? new Date(a.verkocht_op!).getFullYear() : 0)), 0) || new Date().getFullYear();
  const inJaar = verkocht.filter((a) => tijd(a.verkocht_op) && new Date(a.verkocht_op!).getFullYear() === jaar);
  const aantalAutos = (n: number) => `${n} ${n === 1 ? "auto" : "auto's"}`;

  const kaart = (a: Auto) => {
    const st = statusVan(a);
    const punten = isVerkocht ? [] : aandacht(a);
    const link = `/admin/auto-bewerken/${a.id}`;
    return (
      <article key={a.id} className={`min-w-0 overflow-hidden flex flex-col ${lijst ? "lg:flex-row lg:items-center" : ""}`} style={{ backgroundColor: T.paper, border: `1px solid ${T.line}`, borderRadius: "var(--radius-card)", boxShadow: "0 8px 24px -14px rgba(0,19,55,0.18)" }}>
        <Link href={link} aria-label={`${a.merk} ${a.model} bewerken`} className={`relative block flex-shrink-0 ${lijst ? "h-[124px] lg:h-auto lg:min-h-[124px] lg:w-[190px] lg:self-stretch" : ""}`} style={{ opacity: a.verborgen ? 0.55 : 1 }}>
          <Autofoto src={a.fotos?.[0]} breedte="100%" hoogte={lijst ? "100%" : 210} sizes="(max-width: 640px) 100vw, 480px" hoek={0} />
          <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold" style={{ borderRadius: 999, backgroundColor: "rgba(0,19,55,0.72)", color: "#ffffff" }}>
            <Camera size={12} /> {a.fotos?.length ?? 0}
          </span>
        </Link>
        <div className={`p-4 flex-1 min-w-0 flex flex-col gap-3 ${lijst ? "lg:flex-row lg:items-center lg:gap-5" : ""}`}>
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-3">
              <Link href={link} className="min-w-0 text-base font-semibold truncate" style={{ color: T.navy }}>{a.merk} {a.model}</Link>
              <span className="text-base font-semibold whitespace-nowrap" style={{ color: T.navy }}>{prijsTekst(a.prijs, a.prijsExclBtw)}</span>
            </div>
            <p className="truncate" style={klein()}>{[a.bouwjaar || "", `${a.km.toLocaleString("nl-NL")} km`, a.brandstof].filter(Boolean).join(" · ")}</p>
            <p className="truncate select-text" style={klein()} title={a.vin}>
              {[a.kenteken, isVerkocht ? (a.verkocht_op ? `verkocht ${new Date(a.verkocht_op).toLocaleDateString("nl-NL")}` : "") : `${dagenTekst(standtijdDagen(a))} in voorraad`].filter(Boolean).join(" · ")}
            </p>
            {(a.verborgen || punten.length > 0) && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {a.verborgen && <Status kleur="#475569" vlak="#e8ecf2"><EyeOff size={11} /> Niet op de website</Status>}
                {punten.map((p) => <Status key={p} kleur="#92400e" vlak={T.tintAmber}>{p}</Status>)}
              </div>
            )}
          </div>
          <div className={lijst ? "lg:w-[320px]" : "mt-auto"}>
            <Segment<AutoStatus>
              label={`Status van ${a.merk} ${a.model}`}
              uit={bezig === a.id}
              gekozen={st}
              kies={(s) => zetStatus(a, s)}
              opties={[
                { id: "beschikbaar", label: "Te koop", kleur: T.groen },
                { id: "gereserveerd", label: "Gereserveerd", kleur: T.amber },
                { id: "verkocht", label: "Verkocht", kleur: T.blauw },
              ]}
            />
          </div>
          <div className="flex gap-2">
            <Link href={link} className="flex-1 inline-flex items-center justify-center gap-2 px-4 text-[13px] font-semibold transition-opacity hover:opacity-85" style={{ minHeight: 42, backgroundColor: T.navy, color: "#ffffff", borderRadius: "var(--radius-control)" }}><Pencil size={15} /> Bewerken</Link>
            <IcoonKnop label={a.verborgen ? "Op de website zetten" : "Van de website halen"} uit={bezig === a.id} onClick={() => wijzig(a, { verborgen: !a.verborgen })}>{a.verborgen ? <EyeOff size={16} /> : <Eye size={16} />}</IcoonKnop>
            <IcoonKnop label={`${a.merk} ${a.model} verwijderen`} rood uit={bezig === a.id} onClick={() => verwijder(a)}><Trash2 size={16} /></IcoonKnop>
          </div>
        </div>
      </article>
    );
  };

  return (
    <>
      <Kop titel="Voorraad" sub="Je auto's, hun status en wat er nog moet gebeuren">
        <Link href="/admin/auto-toevoegen" className="md:hidden w-full inline-flex items-center justify-center gap-2 px-4 text-sm font-semibold" style={{ minHeight: 44, backgroundColor: T.navy, color: "#ffffff", borderRadius: "var(--radius-control)" }}><Plus size={15} /> Nieuwe auto</Link>
      </Kop>
      <div className="px-4 md:px-8 py-5 flex flex-col gap-4">
        <Keuzes gekozen={toon} kies={(t) => { setToon(t); wis(); setFout(""); }} opties={[
          { id: "voorraad", label: "Op voorraad", aantal: opVoorraad.length },
          { id: "verkocht", label: "Verkocht", aantal: verkocht.length },
        ]} />

        {isVerkocht ? (
          <>
            <Cijfers items={[
              { label: `Verkocht in ${jaar}`, waarde: aantalAutos(inJaar.length), sub: `${verkocht.length} in totaal` },
              { label: "Gemiddelde verkooptijd", waarde: dagenTekst(gemiddelde(inJaar.map(verkoopDagen))), sub: "Van binnenkomst tot verkoop" },
              { label: "Snelst verkocht", waarde: dagenTekst(inJaar.map(verkoopDagen).reduce((m, d) => (d !== null && (m === null || d < m) ? d : m), null)), sub: `In ${jaar}` },
              { label: "Vraagprijs bij elkaar", waarde: euro(inJaar.reduce((s, a) => s + a.prijs, 0)), sub: `Verkochte auto's in ${jaar}` },
            ]} />
            <Blok titel={`Verkocht per maand in ${jaar}`}>
              <MaandGrafiek hoogte={110} toon={aantalAutos} reeksen={[{ naam: "Verkocht", kleur: T.blauw }]} punten={maandenVan(jaar).map((m) => ({ sleutel: m, waarden: [inJaar.filter((a) => new Date(a.verkocht_op!).getMonth() + 1 === Number(m.slice(5))).length] }))} />
            </Blok>
          </>
        ) : (
          <>
            <Cijfers items={[
              { label: "Waarde in voorraad", waarde: euro(waarde), sub: "Vraagprijzen inclusief btw" },
              { label: "Op voorraad", waarde: aantalAutos(opVoorraad.length), sub: `${opVoorraad.filter((a) => a.gereserveerd).length} gereserveerd, ${opVoorraad.filter((a) => a.verborgen).length} niet op de website` },
              { label: "Gemiddeld in voorraad", waarde: dagenTekst(gemiddelde(dagen)), sub: "Sinds de auto is toegevoegd" },
              { label: "Vraagt aandacht", waarde: aantalAutos(metAandacht.length), sub: metAandacht.length ? "Foto's, APK of lang te koop" : "Alles is in orde", kleur: metAandacht.length ? T.amber : undefined },
            ]} />
            {opVoorraad.length > 0 && (
              <Blok titel="Hoe lang staan ze te koop?">
                <BalkRijen rijen={([["Tot 30 dagen", 0, 30, T.groen], ["31 tot 60 dagen", 31, 60, T.blauw], ["61 tot 89 dagen", 61, LANG - 1, T.amber], ["90 dagen of langer", LANG, Infinity, T.rood]] as const).map(([label, van, tot, kleur]) => ({ label, waarde: tussen(van, tot), tekst: aantalAutos(tussen(van, tot)), kleur }))} />
              </Blok>
            )}
          </>
        )}

        <div className="flex flex-col xl:flex-row gap-2 xl:items-center">
          <Zoekveld waarde={zoek} zet={setZoek} plaats="Zoek merk, kenteken of VIN" />
          <div className="grid grid-cols-2 md:grid-cols-5 gap-2 flex-1 min-w-0">
            <Dropdown style={KIES} value={merk} onChange={setMerk} options={keuzes("merk", "Merk")} />
            <Dropdown style={KIES} value={brandstof} onChange={setBrandstof} options={keuzes("brandstof", "Brandstof")} />
            <Dropdown style={KIES} value={maxPrijs} onChange={setMaxPrijs} options={[{ value: "", label: "Prijs" }, ...[5000, 10000, 15000, 20000, 30000].map((p) => ({ value: String(p), label: `Tot ${euro(p)}` }))]} />
            {!isVerkocht && <Dropdown style={KIES} value={soort} onChange={setSoort} options={[{ value: "", label: "Status" }, { value: "beschikbaar", label: "Te koop" }, { value: "gereserveerd", label: "Gereserveerd" }, { value: "aandacht", label: "Vraagt aandacht" }, { value: "verborgen", label: "Niet op de website" }]} />}
            <Dropdown style={KIES} value={sortering} onChange={(v) => setSortering(v as Sortering)} options={[{ value: "nieuw", label: "Nieuwste" }, { value: "oud", label: "Oudste" }, { value: "duur", label: "Hoogste prijs" }, { value: "goedkoop", label: "Laagste prijs" }, { value: "km", label: "Minste kilometers" }, { value: "naam", label: "Merk en model" }]} />
          </div>
          <div className="hidden lg:flex gap-2">
            <IcoonKnop label="Kaarten" actief={!lijst} onClick={() => setLijst(false)}><LayoutGrid size={16} /></IcoonKnop>
            <IcoonKnop label="Lijst" actief={lijst} onClick={() => setLijst(true)}><List size={16} /></IcoonKnop>
          </div>
        </div>

        {fout && <Foutmelding>{fout}</Foutmelding>}
        {filterAan && (
          <p style={klein()}>{zichtbaar.length} van {autos.length} auto&apos;s. <button type="button" onClick={wis} className="font-semibold underline" style={{ color: T.blauw }}>Wis filters</button></p>
        )}
        {zichtbaar.length === 0 ? (
          <Empty icon={<Car size={30} color={T.ink(0.3)} />} title={filterAan ? "Geen auto's gevonden" : isVerkocht ? "Nog niets verkocht" : "Geen auto's op voorraad"} body={filterAan ? "Pas de filters aan of wis ze." : isVerkocht ? "Auto's die je op Verkocht zet komen hier te staan." : "Voeg je eerste auto toe met de knop Nieuwe auto."} />
        ) : (
          <div className={lijst ? "flex flex-col gap-3" : "grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4"}>{zichtbaar.map(kaart)}</div>
        )}
      </div>
    </>
  );
}
