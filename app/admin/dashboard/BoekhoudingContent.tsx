"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, ExternalLink } from "lucide-react";
import { T, klein, Spinner, Foutmelding } from "./inkoop/ui";
import { Autofoto, BalkRijen, Blok, Cijfers, Keuzes, Kop, MaandGrafiek, euro, maandenVan, useAutoFoto } from "./Administratie";
import Dropdown from "./Dropdown";
import { maandNaam } from "@/lib/factuur-periode";
import type { MaandCijfers } from "@/lib/boekhouding-berekening";

type DashTab = "calculator" | "voorraad" | "facturen" | "inkoopfacturen";
type Herstelpunt = { factuur_nr: string; auto_naam: string; dossier_id: number | null; auto_id: number | null };
type VerkochteAuto = Herstelpunt & { kenteken: string; maand: string; winst: number | null };
type OpenPost = { id: string; bedrag: number; dagenOver: number | null; factuur_nr?: string; factuurnummer?: string; klant?: string; leverancier?: string };

type Boekhouding = {
  maanden: MaandCijfers[];
  verkochteAutos: VerkochteAuto[];
  consignatie: { inVerkoop: number; verwachteVergoeding: number };
  debiteuren: OpenPost[];
  debiteurenTotaal: number;
  crediteuren: OpenPost[];
  crediteurenTotaal: number;
  voorraadInkoop: number;
  zonderInkoop: Herstelpunt[];
  afgeleideKoppelingen: Herstelpunt[];
};

type Kwartaal = "0" | "1" | "2" | "3" | "4";
const inKwartaal = (maand: string, kw: Kwartaal) => kw === "0" || Math.ceil(Number(maand.slice(5)) / 3) === Number(kw);

function telOp(maanden: MaandCijfers[]) {
  const t = { omzet: 0, kostprijs: 0, kosten: 0, winst: 0, btw: 0, verkocht: 0, zonderInkoop: 0, categorieen: {} as Record<string, number> };
  for (const m of maanden) {
    for (const k of ["omzet", "kostprijs", "kosten", "winst", "btw", "verkocht", "zonderInkoop"] as const) t[k] += m[k];
    for (const [c, n] of Object.entries(m.categorieen)) t.categorieen[c] = (t.categorieen[c] ?? 0) + n;
  }
  return t;
}

function OpenPosten({ titel, totaal, posten, onAlles }: { titel: string; totaal: number; posten: OpenPost[]; onAlles: () => void }) {
  return (
    <Blok titel={titel} sub={`${posten.length} openstaand`} rechts={<span className="text-lg font-semibold" style={{ color: T.navy }}>{euro(totaal)}</span>}>
      {posten.length === 0 ? <p style={klein()}>Alles is betaald.</p> : (
        <ul>
          {posten.slice(0, 5).map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 py-2.5" style={{ borderTop: `1px solid ${T.line}` }}>
              <span className="min-w-0">
                <span className="block text-[13px] font-semibold truncate" style={{ color: T.navy }}>{p.klant || p.leverancier || "Onbekend"}</span>
                <span className="block truncate" style={klein(p.dagenOver && p.dagenOver > 0 ? T.rood : undefined)}>
                  {[p.factuur_nr || p.factuurnummer, p.dagenOver == null ? "" : p.dagenOver > 0 ? `${p.dagenOver} ${p.dagenOver === 1 ? "dag" : "dagen"} te laat` : p.dagenOver === 0 ? "vandaag betalen" : `nog ${-p.dagenOver} ${p.dagenOver === -1 ? "dag" : "dagen"}`].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="text-[13px] font-semibold whitespace-nowrap" style={{ color: T.navy }}>{euro(p.bedrag)}</span>
            </li>
          ))}
        </ul>
      )}
      <button type="button" onClick={onAlles} className="mt-3 text-[13px] font-semibold underline" style={{ color: T.blauw }}>Bekijk alle facturen</button>
    </Blok>
  );
}

export default function BoekhoudingContent({ onNavigeer }: {
  onNavigeer: (tab: DashTab, focus?: { dossierId?: number; autoId?: number }) => void;
}) {
  const [data, setData] = useState<Boekhouding | null>(null);
  const [fout, setFout] = useState("");
  const [gekozenJaar, setJaar] = useState<number | null>(null);
  const [kwartaal, setKwartaal] = useState<Kwartaal>("0");
  const [maand, setMaand] = useState("");
  const foto = useAutoFoto();

  useEffect(() => {
    fetch("/api/admin/boekhouding")
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || `Fout ${r.status}`);
        setData(d);
      })
      .catch((e) => setFout(e instanceof Error ? e.message : String(e)));
  }, []);

  if (!data) {
    return (
      <>
        <Kop titel="Boekhouding" sub="Omzet, kosten, winst en btw" />
        <div className="px-4 md:px-8 py-6">
          {fout ? <Foutmelding>De boekhouding kon niet worden geladen: {fout}</Foutmelding> : <div className="flex justify-center py-24"><Spinner size={22} /></div>}
        </div>
      </>
    );
  }

  const nu = new Date();
  const ditJaar = nu.getFullYear();
  const jaren = [...new Set([ditJaar, ...data.maanden.filter((m) => m.maand).map((m) => Number(m.maand.slice(0, 4)))])].sort((a, b) => b - a);
  // Begin januari is het nieuwe jaar nog leeg; dan is het laatste jaar met cijfers nuttiger.
  const jaar = gekozenJaar ?? jaren.find((j) => data.maanden.some((m) => m.maand.startsWith(`${j}-`))) ?? ditJaar;
  const van = (j: number) => data.maanden.filter((m) => m.maand.startsWith(`${j}-`));
  const zonderDatum = telOp(data.maanden.filter((m) => !m.maand));

  const t = telOp(van(jaar).filter((m) => inKwartaal(m.maand, kwartaal)));
  // Een lopend jaar vergelijken met een heel jaar is oneerlijk: tel dan alleen dezelfde maanden.
  const totMaand = jaar === ditJaar ? nu.getMonth() + 1 : 12;
  const vorig = telOp(van(jaar - 1).filter((m) => inKwartaal(m.maand, kwartaal) && Number(m.maand.slice(5)) <= totMaand));
  const verschil = (nuBedrag: number, toen: number) => {
    if (!vorig.verkocht) return undefined;
    const d = nuBedrag - toen;
    return `${euro(Math.abs(d))} ${d >= 0 ? "meer" : "minder"} dan in ${jaar - 1}`;
  };

  const autos = data.verkochteAutos.filter((a) => a.maand.startsWith(`${jaar}-`) && inKwartaal(a.maand, kwartaal));
  const metWinst = autos.filter((a): a is VerkochteAuto & { winst: number } => a.winst !== null).sort((a, b) => b.winst - a.winst);
  const gemiddeld = metWinst.length ? metWinst.reduce((s, a) => s + a.winst, 0) / metWinst.length : null;
  const maxWinst = Math.max(...metWinst.map((a) => Math.abs(a.winst)), 1);
  const categorieen = Object.entries(t.categorieen).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  const perMaand = new Map(van(jaar).map((m) => [m.maand, m]));
  const detail = maand.startsWith(`${jaar}-`) ? telOp([perMaand.get(maand)].filter((m): m is MaandCijfers => !!m)) : null;
  const periode = kwartaal === "0" ? String(jaar) : `kwartaal ${kwartaal} van ${jaar}`;

  return (
    <>
      <Kop titel="Boekhouding" sub="Omzet, kosten, winst en btw">
        <div className="w-28"><Dropdown style={{ minHeight: 42, padding: "0 14px", fontSize: 14, fontWeight: 600, color: "#001337", backgroundColor: "#ffffff", border: "1px solid rgba(0,19,55,0.12)", borderRadius: "var(--radius-control)" }} value={String(jaar)} onChange={(v) => { setJaar(Number(v)); setMaand(""); }} options={jaren.map((j) => ({ value: String(j), label: String(j) }))} /></div>
        <Keuzes<Kwartaal> gekozen={kwartaal} kies={setKwartaal} opties={[{ id: "0", label: "Heel jaar" }, { id: "1", label: "K1" }, { id: "2", label: "K2" }, { id: "3", label: "K3" }, { id: "4", label: "K4" }]} />
      </Kop>

      <div className="px-4 md:px-8 py-5 flex flex-col gap-4">
        <Cijfers items={[
          { label: `Winst in ${periode}`, waarde: euro(t.winst), sub: verschil(t.winst, vorig.winst) ?? "Na inkoop en kosten, zonder btw" },
          { label: "Omzet", waarde: euro(t.omzet), sub: verschil(t.omzet, vorig.omzet) ?? `${t.verkocht} verkopen, zonder btw` },
          { label: "Bedrijfskosten", waarde: euro(t.kosten), sub: verschil(t.kosten, vorig.kosten) ?? "Zonder btw en auto-inkoop" },
          { label: "Gemiddeld per auto", waarde: gemiddeld === null ? "Onbekend" : euro(gemiddeld), sub: metWinst.length ? `Winst over ${metWinst.length} auto${metWinst.length === 1 ? "" : "'s"}` : "Geen verkopen met inkoopprijs" },
        ]} />

        {data.zonderInkoop.length > 0 && (
          <section className="p-4 flex items-start gap-3" style={{ backgroundColor: "#fff7ed", border: "1px solid #fed7aa", borderRadius: "var(--radius-card)" }}>
            <AlertTriangle size={18} color="#c2410c" className="flex-shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold" style={{ color: "#9a3412" }}>
                Bij {data.zonderInkoop.length} {data.zonderInkoop.length === 1 ? "verkoop" : "verkopen"} ontbreekt de inkoopprijs
              </p>
              <p style={klein("#9a3412")}>
                De winst lijkt daardoor hoger dan hij is, en de btw over margeauto&apos;s te laag.{t.zonderInkoop > 0 ? ` In ${periode} gaat het om ${t.zonderInkoop}.` : ` In ${periode} speelt dit niet.`}
              </p>
              <div className="flex flex-wrap gap-2 mt-3">
                {data.zonderInkoop.slice(0, 6).map((p) => (
                  <button key={p.factuur_nr} type="button" onClick={() => onNavigeer("calculator", { dossierId: p.dossier_id ?? undefined, autoId: p.auto_id ?? undefined })} className="px-3 py-1.5 text-[12.5px] font-semibold" style={{ backgroundColor: T.paper, color: T.navy, border: `1px solid ${T.line2}` }}>
                    {p.auto_naam || p.factuur_nr}
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}
        {(zonderDatum.verkocht > 0 || zonderDatum.kosten > 0) && (
          <Foutmelding>Er zijn facturen zonder leesbare datum: {euro(zonderDatum.omzet)} omzet en {euro(zonderDatum.kosten)} kosten tellen in geen enkel jaar mee.</Foutmelding>
        )}

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          <Blok className="xl:col-span-2" titel={`Omzet en winst per maand in ${jaar}`} sub="Klik op een maand voor de cijfers">
            <MaandGrafiek
              reeksen={[{ naam: "Omzet", kleur: "#9db4e0" }, { naam: "Winst", kleur: T.navy }]}
              punten={maandenVan(jaar).map((m) => ({ sleutel: m, waarden: [perMaand.get(m)?.omzet ?? 0, perMaand.get(m)?.winst ?? 0], dof: !inKwartaal(m, kwartaal) }))}
              gekozen={maand}
              kies={(m) => setMaand(m === maand ? "" : m)}
            />
            {detail && (
              <div className="mt-4 p-3.5" style={{ backgroundColor: T.wash, borderRadius: "var(--radius-control)" }}>
                <p className="text-[13px] font-semibold mb-2" style={{ color: T.navy }}>{maandNaam(maand)}, {detail.verkocht} {detail.verkocht === 1 ? "verkoop" : "verkopen"}</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {([["Omzet", detail.omzet], ["Inkoop auto's", detail.kostprijs], ["Kosten", detail.kosten], ["Winst", detail.winst]] as const).map(([l, n]) => (
                    <div key={l}><p style={klein()}>{l}</p><p className="text-sm font-semibold" style={{ color: l === "Winst" && n < 0 ? T.rood : T.navy }}>{euro(n)}</p></div>
                  ))}
                </div>
              </div>
            )}
          </Blok>
          <Blok titel="Van omzet naar winst" sub={`In ${periode}, zonder btw`}>
            <BalkRijen rijen={[
              { label: "Omzet", waarde: t.omzet, kleur: "#9db4e0" },
              { label: "Inkoop van de auto's", waarde: t.kostprijs, tekst: euro(-t.kostprijs), kleur: "#5f7fbf" },
              { label: "Bedrijfskosten", waarde: t.kosten, tekst: euro(-t.kosten), kleur: T.amber },
              { label: "Winst", waarde: t.winst, kleur: t.winst < 0 ? T.rood : T.navy },
            ]} />
          </Blok>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <Blok titel="Waar gaan de kosten heen?" sub={`In ${periode}, zonder btw en auto-inkoop`}>
            {categorieen.length ? <BalkRijen rijen={categorieen.map(([label, waarde]) => ({ label, waarde, kleur: T.amber }))} /> : <p style={klein()}>Geen kosten geboekt in deze periode.</p>}
          </Blok>
          <Blok titel={`Btw per kwartaal in ${jaar}`} sub="Berekend uit je facturen. Controleer dit voor je aangifte.">
            <div className="grid grid-cols-2 gap-3">
              {(["1", "2", "3", "4"] as const).map((k) => {
                const b = telOp(van(jaar).filter((m) => inKwartaal(m.maand, k)));
                return (
                  <div key={k} className="p-3.5" style={{ backgroundColor: T.wash, borderRadius: "var(--radius-control)", outline: k === kwartaal ? `2px solid ${T.navy}` : undefined }}>
                    <p style={{ ...klein(), fontWeight: 600 }}>Kwartaal {k}</p>
                    <p className="text-lg font-semibold" style={{ color: T.navy }}>{euro(Math.abs(b.btw))}</p>
                    <p style={klein(b.btw < 0 ? T.groen : undefined)}>{b.btw > 0 ? "te betalen" : b.btw < 0 ? "terug te vragen" : "geen btw"}{b.zonderInkoop ? `, ${b.zonderInkoop} onvolledig` : ""}</p>
                  </div>
                );
              })}
            </div>
          </Blok>
        </div>

        <Blok titel="Winst per auto" sub={`In ${periode}, hoogste eerst. Verkoop zonder btw min inkoop.`}>
          {metWinst.length === 0 ? <p style={klein()}>Geen verkochte auto&apos;s met een inkoopprijs in deze periode.</p> : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-6">
              {metWinst.map((a) => (
                <button key={a.factuur_nr} type="button" onClick={() => onNavigeer("calculator", { dossierId: a.dossier_id ?? undefined, autoId: a.auto_id ?? undefined })} className="flex items-center gap-3 py-2.5 text-left min-w-0" style={{ borderBottom: `1px solid ${T.line}`, borderRadius: 0 }}>
                  <Autofoto src={foto(a.kenteken)} />
                  <span className="flex-1 min-w-0">
                    <span className="flex justify-between gap-3 text-[13px] font-semibold" style={{ color: T.navy }}>
                      <span className="truncate">{a.auto_naam || a.factuur_nr}</span>
                      <span className="whitespace-nowrap" style={{ color: a.winst < 0 ? T.rood : T.groen }}>{euro(a.winst)}</span>
                    </span>
                    <span className="block mt-1.5" style={{ height: 6, borderRadius: 999, backgroundColor: T.ink(0.07) }}>
                      <span className="block h-full" style={{ width: `${(Math.abs(a.winst) / maxWinst) * 100}%`, borderRadius: 999, backgroundColor: a.winst < 0 ? T.rood : T.groen }} />
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
          {data.afgeleideKoppelingen.length > 0 && <p className="mt-3" style={klein()}>Bij {data.afgeleideKoppelingen.length} verkopen is de inkoopprijs op merk en model gevonden, niet op kenteken: {data.afgeleideKoppelingen.map((p) => p.factuur_nr).join(", ")}.</p>}
        </Blok>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <OpenPosten titel="Nog te ontvangen" totaal={data.debiteurenTotaal} posten={data.debiteuren} onAlles={() => onNavigeer("facturen")} />
          <OpenPosten titel="Nog te betalen" totaal={data.crediteurenTotaal} posten={data.crediteuren} onAlles={() => onNavigeer("inkoopfacturen")} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Blok titel="Eigen voorraad" sub="Wat je voor de auto's hebt betaald"><p className="text-xl font-semibold" style={{ color: T.navy }}>{euro(data.voorraadInkoop)}</p></Blok>
          <Blok titel="Consignatie" sub={`${data.consignatie.inVerkoop} auto's in verkoop, verwachte vergoeding`}><p className="text-xl font-semibold" style={{ color: T.navy }}>{euro(data.consignatie.verwachteVergoeding)}</p></Blok>
          <Blok titel="AI-tegoed" sub="Waar de AI in dit dashboard op draait">
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {[["billing", "Bijkopen"], ["usage", "Verbruik"], ["cost", "Kosten per dag"]].map(([pad, label]) => (
                <a key={pad} href={`https://console.anthropic.com/settings/${pad}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-[13px] font-semibold underline" style={{ color: T.blauw }}>{label} <ExternalLink size={12} /></a>
              ))}
            </div>
          </Blok>
        </div>
      </div>
    </>
  );
}
