"use client";

import { useState, useEffect } from "react";
import { Mail, Phone, Plus, Trash2, UserPlus, Users } from "lucide-react";
import { T, klein, Empty, Field, Foutmelding, Spinner, inputStijl } from "./inkoop/ui";
import { Blok, Cijfers, IcoonKnop, Keuzes, Kop, KopKnop, Lijst, Rij, Status, Zoekveld, euro } from "./Administratie";
import { useDialoog } from "./Dialoog";
import { factuurTotaal } from "@/lib/bedrag";
import { parseDatum } from "@/lib/factuur-periode";
import type { Factuur } from "./DashboardHub";

type Klant = { id: string; naam: string; email: string; telefoon: string; adres: string; stad: string; notitie: string; aangemaakt: string };
type Formulier = Omit<Klant, "id" | "aangemaakt">;

const LEEG: Formulier = { naam: "", email: "", telefoon: "", adres: "", stad: "", notitie: "" };
const VELDEN: [keyof Formulier, string][] = [["naam", "Naam"], ["email", "E-mail"], ["telefoon", "Telefoon"], ["adres", "Adres"], ["stad", "Plaats"]];

const plat = (s?: string) => (s ?? "").trim().toLowerCase();
/** Zelfde e-mailadres, of dezelfde naam als er bij een van de twee geen e-mailadres is. */
const isVan = (f: Factuur, k: Pick<Klant, "naam" | "email">) =>
  plat(f.klant_email) && plat(k.email) ? plat(f.klant_email) === plat(k.email) : !!plat(k.naam) && plat(f.klant_naam) === plat(k.naam);

const datumVan = (f: Factuur) => parseDatum(f.datum)?.getTime() ?? 0;

export default function KlantenContent() {
  const { vraag } = useDialoog();
  const [klanten, setKlanten] = useState<Klant[] | null>(null);
  const [facturen, setFacturen] = useState<Factuur[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [form, setForm] = useState<Formulier | null>(null);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");
  const [zoek, setZoek] = useState("");
  const [filter, setFilter] = useState<"alles" | "kopers" | "geen">("alles");

  useEffect(() => {
    const haal = (url: string) => fetch(url).then((r) => { if (!r.ok) throw new Error(); return r.json(); });
    Promise.all([haal("/api/admin/klanten"), haal("/api/admin/facturen")])
      .then(([k, f]) => { setKlanten(k); setFacturen(f); })
      .catch(() => { setKlanten([]); setFout("De klanten konden niet worden geladen. Ververs de pagina."); });
  }, []);

  const bewaar = async (velden: Formulier): Promise<void> => {
    const r = await fetch("/api/admin/klanten", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(velden) });
    if (!r.ok) throw new Error();
    const k: Klant = await r.json();
    setKlanten((p) => [k, ...(p ?? [])]);
  };

  const doe = async (actie: () => Promise<void>, melding: string) => {
    setBezig(true);
    setFout("");
    try { await actie(); } catch { setFout(melding); } finally { setBezig(false); }
  };

  const wijzig = (id: string, velden: Partial<Formulier>) =>
    doe(async () => {
      const r = await fetch(`/api/admin/klanten/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(velden) });
      if (!r.ok) throw new Error();
      setKlanten((p) => (p ?? []).map((k) => (k.id === id ? { ...k, ...velden } : k)));
    }, "De wijziging is niet opgeslagen. Probeer het opnieuw.");

  const verwijder = async (k: Klant) => {
    const akkoord = await vraag({ titel: `${k.naam} verwijderen?`, tekst: "De gegevens en de notitie verdwijnen uit het klantenbestand. Facturen blijven bewaard. Dit is niet ongedaan te maken.", bevestig: "Verwijderen", gevaar: true });
    if (!akkoord) return;
    await doe(async () => {
      const r = await fetch(`/api/admin/klanten/${k.id}`, { method: "DELETE" });
      if (!r.ok) throw new Error();
      setKlanten((p) => (p ?? []).filter((x) => x.id !== k.id));
    }, "Verwijderen is niet gelukt. Probeer het opnieuw.");
  };

  const verkopen = facturen.filter((f) => f.status !== "concept");
  const lijst = (klanten ?? []).map((k) => {
    const aankopen = verkopen.filter((f) => isVan(f, k)).sort((a, b) => datumVan(b) - datumVan(a));
    return { ...k, aankopen, besteed: aankopen.reduce((s, f) => s + factuurTotaal(f), 0) };
  });
  // Eén regel per koper, ook als hij meerdere facturen heeft.
  const ontbrekend = verkopen
    .filter((f) => plat(f.klant_naam) && !(klanten ?? []).some((k) => isVan(f, k)))
    .filter((f, i, alle) => alle.findIndex((g) => isVan(g, { naam: f.klant_naam, email: f.klant_email })) === i);
  const kopers = lijst.filter((k) => k.aankopen.length);
  const term = plat(zoek);
  const zichtbaar = lijst
    .filter((k) => (filter === "kopers" ? k.aankopen.length > 0 : filter === "geen" ? !k.aankopen.length : true))
    .filter((k) => !term || [k.naam, k.email, k.telefoon, k.stad].join(" ").toLowerCase().includes(term));

  const voegKopersToe = () =>
    doe(async () => {
      for (const f of ontbrekend) {
        await bewaar({ naam: f.klant_naam, email: f.klant_email ?? "", telefoon: f.klant_telefoon ?? "", adres: f.klant_adres ?? "", stad: f.klant_stad ?? "", notitie: "" });
      }
    }, "Niet alle kopers zijn toegevoegd. Klik nog een keer om de rest toe te voegen.");

  return (
    <>
      <Kop titel="Klanten" sub="Wie kocht wat, en hoe je ze bereikt">
        <KopKnop onClick={() => setForm(form ? null : LEEG)}><Plus size={15} /> Nieuwe klant</KopKnop>
      </Kop>
      <div className="px-4 md:px-8 py-5 flex flex-col gap-4">
        {fout && <Foutmelding>{fout}</Foutmelding>}
        {klanten === null ? <div className="flex justify-center py-24"><Spinner size={22} /></div> : (
          <>
            <Cijfers items={[
              { label: "Klanten", waarde: String(lijst.length), sub: "In je klantenbestand" },
              { label: "Kopers", waarde: String(kopers.length), sub: "Met minstens één factuur" },
              { label: "Vaker gekocht", waarde: String(kopers.filter((k) => k.aankopen.length > 1).length), sub: "Twee of meer facturen" },
              { label: "Gemiddeld per koper", waarde: euro(kopers.length ? kopers.reduce((s, k) => s + k.besteed, 0) / kopers.length : 0), sub: "Inclusief btw" },
            ]} />

            {ontbrekend.length > 0 && (
              <Blok titel={`${ontbrekend.length} ${ontbrekend.length === 1 ? "koper staat" : "kopers staan"} nog niet in je klantenbestand`} sub={ontbrekend.slice(0, 4).map((f) => f.klant_naam).join(", ") + (ontbrekend.length > 4 ? " en anderen" : "")}>
                <KopKnop licht onClick={() => { if (!bezig) voegKopersToe(); }}><UserPlus size={15} /> {bezig ? "Bezig…" : "Overnemen uit de facturen"}</KopKnop>
              </Blok>
            )}

            {form && (
              <Blok titel="Nieuwe klant">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {VELDEN.map(([veld, label]) => <Field key={veld} label={label}><input value={form[veld]} onChange={(e) => setForm({ ...form, [veld]: e.target.value })} style={inputStijl} /></Field>)}
                  <Field label="Notitie"><input value={form.notitie} onChange={(e) => setForm({ ...form, notitie: e.target.value })} style={inputStijl} /></Field>
                </div>
                <div className="flex gap-2 mt-4">
                  <KopKnop onClick={() => { if (!bezig && form.naam.trim()) doe(async () => { await bewaar(form); setForm(null); }, "De klant is niet opgeslagen. Probeer het opnieuw."); else if (!form.naam.trim()) setFout("Vul eerst een naam in."); }}>{bezig ? "Opslaan…" : "Klant opslaan"}</KopKnop>
                  <KopKnop licht onClick={() => setForm(null)}>Annuleren</KopKnop>
                </div>
              </Blok>
            )}

            <Keuzes gekozen={filter} kies={setFilter} opties={[
              { id: "alles", label: "Alles", aantal: lijst.length },
              { id: "kopers", label: "Kopers", aantal: kopers.length },
              { id: "geen", label: "Nog niets gekocht", aantal: lijst.length - kopers.length },
            ]} />
            <Zoekveld waarde={zoek} zet={setZoek} plaats="Zoek naam, e-mail of telefoon" />

            {zichtbaar.length === 0 ? (
              <Empty icon={<Users size={30} color={T.ink(0.3)} />} title={lijst.length ? "Geen klanten gevonden" : "Nog geen klanten"} body={lijst.length ? "Kies een andere groep of zoekterm." : "Voeg je eerste klant toe met de knop Nieuwe klant."} />
            ) : (
              <Lijst>
                {zichtbaar.map((k) => (
                  <Rij
                    key={k.id}
                    voor={<span className="flex items-center justify-center flex-shrink-0 text-sm font-semibold" style={{ width: 44, height: 44, borderRadius: 999, backgroundColor: "#dce4f2", color: T.navy }}>{k.naam.split(/\s+/).map((d) => d[0]).filter(Boolean).slice(0, 2).join("").toUpperCase()}</span>}
                    titel={k.naam || "Naamloos"}
                    sub={[k.telefoon, k.email, k.stad].filter(Boolean).join(" · ") || "Geen contactgegevens"}
                    status={k.aankopen.length > 1 ? <Status kleur="#166534" vlak={T.tintGroen}>{k.aankopen.length} keer gekocht</Status> : undefined}
                    bedrag={k.besteed ? euro(k.besteed) : undefined}
                    rechts={k.aankopen[0]?.datum}
                    open={openId === k.id}
                    onClick={() => setOpenId(openId === k.id ? null : k.id)}
                  >
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 px-4 md:px-5 pt-2 pb-5" style={{ backgroundColor: "#f5f8fd" }}>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {VELDEN.map(([veld, label]) => (
                          <Field key={veld} label={label}><input defaultValue={k[veld]} onBlur={(e) => { if (e.target.value !== k[veld]) wijzig(k.id, { [veld]: e.target.value }); }} style={inputStijl} /></Field>
                        ))}
                        <div className="sm:col-span-2">
                          <Field label="Notitie"><textarea defaultValue={k.notitie} rows={3} onBlur={(e) => { if (e.target.value !== k.notitie) wijzig(k.id, { notitie: e.target.value }); }} style={{ ...inputStijl, resize: "vertical" }} /></Field>
                        </div>
                      </div>
                      <div>
                        <p className="text-[13px] font-semibold mb-1" style={{ color: T.navy }}>Aankopen</p>
                        {k.aankopen.length === 0 && <p style={klein()}>Nog geen verkoopfactuur.</p>}
                        {k.aankopen.map((f) => (
                          <div key={f.id} className="flex justify-between gap-3 py-2 text-[13px]" style={{ borderBottom: `1px solid ${T.line}`, color: T.navy }}>
                            <span className="min-w-0"><span className="block truncate font-semibold">{[f.auto_merk, f.auto_model].filter(Boolean).join(" ") || f.factuur_nr}</span><span style={klein()}>{f.factuur_nr}, {f.datum}</span></span>
                            <span className="font-semibold whitespace-nowrap">{euro(factuurTotaal(f))}</span>
                          </div>
                        ))}
                        <div className="flex flex-wrap gap-2 mt-4">
                          {([[k.telefoon && `tel:${k.telefoon}`, "Bellen", Phone], [k.email && `mailto:${k.email}`, "Mailen", Mail]] as const).map(([href, label, Icoon]) => href && (
                            <a key={label} href={href} className="inline-flex items-center justify-center gap-2 px-4 text-[13px] font-semibold flex-1" style={{ minHeight: 42, backgroundColor: T.paper, color: T.navy, border: `1px solid ${T.line2}`, borderRadius: "var(--radius-control)" }}><Icoon size={15} /> {label}</a>
                          ))}
                          <IcoonKnop label="Klant verwijderen" rood onClick={() => verwijder(k)}><Trash2 size={15} /></IcoonKnop>
                        </div>
                      </div>
                    </div>
                  </Rij>
                ))}
              </Lijst>
            )}
          </>
        )}
      </div>
    </>
  );
}
