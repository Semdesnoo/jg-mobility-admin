"use client";

import { useState, useEffect, useMemo } from "react";
import { FileSignature, Check, AlertTriangle, X } from "lucide-react";
import {
  T, klein, Field, inputStijl, Spinner, Empty, Foutmelding,
} from "./inkoop/ui";
import { genereerContractHTML, vergoedingVan, type ContractGegevens } from "@/lib/consignatie-contract";
import { bedragUit } from "@/lib/bedrag";
import { BalkRijen, Blok, Cijfers, DocumentActies, Keuzes, Kop, Lijst, Rij, Status, Zoekveld, euro, useAutoFoto } from "./Administratie";
import { useDialoog } from "./Dialoog";
import { A4_CANVAS } from "@/lib/pdf-a4";

/**
 * Consignatiecontracten.
 *
 * WAAROM DIT ER IS
 * Er stond een auto van iemand anders op het terrein, maandenlang, met vreemden die er
 * proefritten in reden en straks geld van een koper dat via JG naar de eigenaar gaat — en
 * daar lag niets over op papier. Niet over de vergoeding, niet over hoe lang, niet over
 * wat er gebeurt als hij blijft staan, en niet over wie waarvoor aansprakelijk is.
 *
 * DE OPZET IS DIE VAN DE FACTURENPAGINA
 * Eén lijst met inklapbare rijen: bovenaan de auto, de eigenaar en de vraagprijs, en pas
 * als je een rij openklapt zie je links de details en rechts de afspraken en de knoppen.
 * Het document zelf komt uit dezelfde koker als de factuur die dezelfde klant later
 * krijgt — zelfde balk, zelfde logo, zelfde adresblok.
 */

type Cosignatie = {
  id: string;
  datum: string;
  naam: string; email: string; telefoon: string;
  merk: string; model: string; bouwjaar: string; km: string; vraagprijs: string;
  kleur?: string; brandstof?: string;
  status: string;
  geaccepteerd_op?: string;
  kenteken?: string; vin?: string;
  klant_adres?: string; klant_postcode?: string; klant_stad?: string;
  bodemprijs?: number; fee_percentage?: number; fee_vast?: number;
  looptijd_maanden?: number; uitbetaling_dagen?: number;
  terugname_kosten?: number;
  bijzondere_afspraken?: string;
  contract_nr?: string; contract_op?: string;
  contract_gemaild_op?: string | null;
};

/**
 * De vaste voorwaarden van JG Mobility. Dit zijn geen verzonnen standaarden maar wat er in
 * de praktijk wordt afgesproken, dus een nieuw contract staat meteen goed en er hoeft
 * alleen iets aangepast te worden als er van wordt afgeweken.
 */
const STANDAARD = { fee: 10, looptijd: 6, uitbetaling: 0, terugname: 50 } as const;

/** "16.000" is zestienduizend, niet zestien. */
const getal = (w: unknown) => bedragUit(w == null ? null : String(w)) ?? 0;

/**
 * Het logo als data-URI. Moet ingesloten worden en niet als adres: het document wordt in
 * een kaal iframe gerenderd dat niets van buiten mag ophalen, anders blijft de balk leeg
 * op de afdruk. Zelfde aanpak als bij de facturen.
 */
async function haalLogo(): Promise<string> {
  try {
    const res = await fetch(encodeURI("/JG Mobility Transparant.png"));
    if (!res.ok) return "";
    const blob = await res.blob();
    return await new Promise<string>((klaar) => {
      const lezer = new FileReader();
      lezer.onloadend = () => klaar(String(lezer.result ?? ""));
      lezer.onerror = () => klaar("");
      lezer.readAsDataURL(blob);
    });
  } catch {
    return "";
  }
}

/** Afdrukken via een verborgen iframe — de browser maakt er de PDF van. */
function drukAf(html: string) {
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;top:-9999px;left:-9999px;width:794px;height:1123px";
  document.body.appendChild(frame);
  const doc = frame.contentWindow?.document;
  if (!doc) { frame.remove(); return; }
  doc.open();
  doc.write(html);
  doc.close();
  setTimeout(() => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    setTimeout(() => frame.remove(), 2000);
  }, 500);
}

async function downloadPdf(html: string, naam: string) {
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;top:-9999px;left:-9999px;width:794px;height:1123px";
  document.body.appendChild(frame);
  const doc = frame.contentWindow?.document;
  if (!doc) { frame.remove(); return; }
  doc.open();
  doc.write(html);
  doc.close();
  await new Promise((k) => setTimeout(k, 400));
  const html2pdf = (await import("html2pdf.js")).default;
  await html2pdf()
    .set({
      margin: 0,
      filename: naam,
      image: { type: "jpeg", quality: 0.98 },
      html2canvas: A4_CANVAS,
      jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
    })
    .from(doc.body)
    .save();
  frame.remove();
}

/** Rendert het document naar een base64-PDF — dat wordt de mailbijlage. */
async function pdfBase64Van(html: string): Promise<string> {
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;top:-9999px;left:-9999px;width:794px;height:1123px";
  document.body.appendChild(frame);
  const doc = frame.contentWindow?.document;
  if (!doc) { frame.remove(); throw new Error("Render mislukt"); }
  doc.open();
  doc.write(html);
  doc.close();
  await new Promise((k) => setTimeout(k, 400));
  try {
    const html2pdf = (await import("html2pdf.js")).default;
    const dataUri = await html2pdf()
      .set({
        margin: 0,
        image: { type: "jpeg", quality: 0.98 },
        html2canvas: A4_CANVAS,
        jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
      })
      .from(doc.body)
      .output("datauristring");
    return (dataUri as string).split(",")[1];
  } finally {
    frame.remove();
  }
}

type Fase = "maken" | "mailen" | "klaar";
const faseVan = (c: Cosignatie): Fase => (!c.contract_nr ? "maken" : !c.contract_gemaild_op ? "mailen" : "klaar");
const FASE: Record<Fase, { label: string; kleur: string; vlak: string }> = {
  maken: { label: "Contract maken", kleur: "#92400e", vlak: T.tintAmber },
  mailen: { label: "Nog niet gemaild", kleur: T.blauw, vlak: T.tintBlauw },
  klaar: { label: "Gemaild", kleur: "#166534", vlak: T.tintGroen },
};

export default function ContractenContent() {
  const [filter, setFilter] = useState<Fase | "alles">("alles");
  const foto = useAutoFoto();
  const [lijst, setLijst] = useState<Cosignatie[] | null>(null);
  const [fout, setFout] = useState("");
  const [zoek, setZoek] = useState("");
  // Welke rij open staat in de 70%-drawer. null = dicht. De oude inklap-rij is vervangen:
  // een klik op de rij opent de drawer; de helft van het scherm blijft beschikbaar voor de
  // lijst, en het contractdetail leest prettiger in een echt zijpaneel dan onder een rij.
  const [drawerId, setDrawerId] = useState<string | null>(null);
  const [bezig, setBezig] = useState<Record<string, "print" | "pdf" | "mail">>({});
  const { vraag, melden } = useDialoog();

  useEffect(() => {
    fetch("/api/admin/cosignaties")
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => setLijst(Array.isArray(d) ? d : []))
      .catch(() => setLijst([]));
  }, []);

  const herlaad = async () => {
    const r = await fetch("/api/admin/cosignaties").catch(() => null);
    if (!r?.ok) return;
    const d = await r.json().catch(() => null);
    if (Array.isArray(d)) setLijst(d);
  };

  // Alleen wat in consignatie staat of gestaan heeft. Een afgewezen aanmelding hoeft geen
  // contract; die staat er alleen nog om te kunnen terugkijken.
  const zichtbaar = useMemo(() => {
    const term = zoek.trim().toLowerCase();
    return (lijst ?? [])
      .filter((c) => c.status !== "afgewezen" && (filter === "alles" || faseVan(c) === filter))
      .filter((c) =>
        !term
          ? true
          : [c.naam, c.merk, c.model, c.kenteken, c.contract_nr].join(" ").toLowerCase().includes(term)
      );
  }, [lijst, zoek, filter]);

  /** De rij die in de drawer staat — afgeleid van de state, anders herbouwen we op elke render. */
  const inDrawer = useMemo(() => (drawerId ? (lijst ?? []).find((c) => c.id === drawerId) ?? null : null), [drawerId, lijst]);

  const patch = async (c: Cosignatie, velden: Record<string, unknown>) => {
    const res = await fetch(`/api/admin/cosignaties/${c.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(velden),
    });
    if (!res.ok) { setFout("Opslaan mislukt. Probeer het nog een keer."); return false; }
    await herlaad();
    return true;
  };

  /** Bouwt het document. Zonder nummer geen contract — dat wordt hier zo nodig gemaakt.
   *  `alleen: "kopie"` levert alleen het kopie-exemplaar: dat is de mailbijlage. */
  const maakDocument = async (c: Cosignatie, opties: { alleen?: "kopie" } = {}): Promise<string | null> => {
    setFout("");
    let nummer = c.contract_nr ?? "";
    if (!nummer) {
      const res = await fetch(`/api/admin/cosignaties/${c.id}/contractnummer`, { method: "POST" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.contract_nr) {
        setFout(d.error || "Het contractnummer kon niet worden aangemaakt.");
        return null;
      }
      nummer = d.contract_nr;
      await herlaad();
    }

    const logo = await haalLogo();
    const gegevens: ContractGegevens = {
      contract_nr: nummer,
      datum: new Date().toLocaleDateString("nl-NL", { day: "numeric", month: "long", year: "numeric" }),
      klant_naam: c.naam || "—",
      klant_adres: c.klant_adres,
      klant_postcode: c.klant_postcode,
      klant_stad: c.klant_stad,
      klant_email: c.email,
      klant_telefoon: c.telefoon,
      merk: c.merk, model: c.model, bouwjaar: c.bouwjaar,
      kenteken: c.kenteken, vin: c.vin, km: c.km, kleur: c.kleur, brandstof: c.brandstof,
      vraagprijs: getal(c.vraagprijs),
      bodemprijs: getal(c.bodemprijs),
      fee_vast: getal(c.fee_vast),
      looptijd_maanden: getal(c.looptijd_maanden) || STANDAARD.looptijd,
      fee_percentage: vergoedingVan(c).percentage,
      // Nul is hier een echte waarde ("dezelfde dag") en geen ontbrekende invoer, dus geen
      // || maar een expliciete controle.
      uitbetaling_dagen: c.uitbetaling_dagen == null ? STANDAARD.uitbetaling : getal(c.uitbetaling_dagen),
      terugname_kosten: c.terugname_kosten == null ? STANDAARD.terugname : getal(c.terugname_kosten),
      bijzondere_afspraken: c.bijzondere_afspraken,
    };
    return genereerContractHTML(gegevens, logo, opties);
  };

  /** Ontbreekt er iets dat op het contract hoort te staan? Dan eerst waarschuwen. */
  const ontbreekt = (c: Cosignatie): string[] =>
    [
      !c.naam?.trim() ? "de naam van de eigenaar" : "",
      !c.klant_adres?.trim() ? "het adres van de eigenaar" : "",
      !c.kenteken?.trim() ? "het kenteken" : "",
      getal(c.vraagprijs) <= 0 ? "de vraagprijs" : "",
      getal(c.fee_percentage) <= 0 && getal(c.fee_vast) <= 0 ? "de vergoeding" : "",
    ].filter(Boolean);

  const doe = async (c: Cosignatie, soort: "print" | "pdf") => {
    if (bezig[c.id]) return;
    const mist = ontbreekt(c);
    if (mist.length) {
      const door = await vraag({
        titel: "Er ontbreekt nog iets op dit contract",
        tekst: `Niet ingevuld: ${mist.join(", ")}.\n\nJe kunt het contract wel maken, maar die velden blijven dan leeg op papier. Meestal wil je ze eerst invullen.`,
        bevestig: "Toch doorgaan",
        annuleer: "Eerst invullen",
      });
      if (!door) return;
    }
    setBezig((p) => ({ ...p, [c.id]: soort }));
    try {
      const html = await maakDocument(c);
      if (!html) return;
      if (soort === "print") drukAf(html);
      else {
        await downloadPdf(html, `Consignatieovereenkomst ${c.contract_nr || ""} ${c.merk} ${c.model}.pdf`.replace(/\s+/g, " ").trim());
      }
    } catch (e) {
      await melden({
        titel: "Het contract kon niet worden gemaakt",
        tekst: e instanceof Error ? e.message : "Onbekende fout. Probeer het nog een keer.",
      });
    } finally {
      setBezig((p) => { const n = { ...p }; delete n[c.id]; return n; });
    }
  };

  /**
   * Mailt het contract (kopie-exemplaar) naar de eigenaar, met het automatische
   * begeleidende bericht. Zelfde route als op het Cosignatie-tabblad: na het versturen
   * gaat de aanvraag naar "lopend" en beginnen de tweewekelijkse updates.
   */
  const mailContract = async (c: Cosignatie) => {
    if (bezig[c.id]) return;
    if (!c.email) {
      await melden({ titel: "Geen e-mailadres", tekst: "Deze eigenaar heeft geen e-mailadres. Vul dat eerst in op het tabblad Cosignatie." });
      return;
    }
    if (c.contract_gemaild_op) {
      const wanneer = new Date(c.contract_gemaild_op).toLocaleDateString("nl-NL");
      const opnieuw = await vraag({
        titel: "Contract al gemaild",
        tekst: `Dit contract is al op ${wanneer} naar ${c.email} gemaild. Wil je het echt nóg een keer versturen?`,
        bevestig: "Ja, verstuur opnieuw",
        annuleer: "Annuleer",
      });
      if (!opnieuw) return;
      // Registratie eerst wissen, anders blijft de oude datum staan.
      await fetch(`/api/admin/cosignaties/${c.id}/mail-contract`, { method: "DELETE" }).catch(() => null);
    }
    const mist = ontbreekt(c);
    const door = await vraag({
      titel: "Contract mailen naar de eigenaar?",
      tekst: `${mist.length ? `Let op: nog niet ingevuld — ${mist.join(", ")}. Die blijven leeg op het contract.\n\n` : ""}Het kopie-exemplaar van het consignatiecontract wordt met een begeleidend bericht als PDF naar ${c.email} gestuurd. De consignatie gaat daarna naar "In verkoop" en de eigenaar krijgt om de week automatisch een update-mail.`,
      bevestig: "Ja, verstuur het contract",
      annuleer: mist.length ? "Eerst invullen" : "Annuleer",
    });
    if (!door) return;
    setBezig((p) => ({ ...p, [c.id]: "mail" }));
    try {
      // De bijlage is de KOPIE met watermerk: het origineel blijft bij JG.
      const html = await maakDocument(c, { alleen: "kopie" });
      if (!html) return;
      const pdfBase64 = await pdfBase64Van(html);
      const res = await fetch(`/api/admin/cosignaties/${c.id}/mail-contract`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pdfBase64 }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Versturen mislukt");
      await herlaad();
    } catch (e) {
      await melden({ titel: "Contract niet verstuurd", tekst: e instanceof Error ? e.message : "Onbekende fout." });
    } finally {
      setBezig((p) => { const n = { ...p }; delete n[c.id]; return n; });
    }
  };

  const alle = (lijst ?? []).filter((c) => c.status !== "afgewezen");
  const lopend = alle.filter((c) => c.status === "lopend");
  const aantal = (fase: Fase) => alle.filter((c) => faseVan(c) === fase).length;
  const verwacht = lopend.reduce((s, c) => { const v = vergoedingVan(c); return s + v.vast + (getal(c.vraagprijs) * v.percentage) / 100; }, 0);

  return (
    <div>
      <Kop titel="Consignatiecontracten" sub="Afspraken over auto's die je voor een ander verkoopt" />
      <div className="px-4 md:px-8 py-5 flex flex-col gap-4">
        {fout && <Foutmelding>{fout}</Foutmelding>}
        {lijst === null ? (
          <div className="flex justify-center py-24"><Spinner size={22} /></div>
        ) : alle.length === 0 ? (
          <Empty icon={<FileSignature size={30} color={T.ink(0.3)} />} title="Nog geen consignaties" body="Zodra er een auto in consignatie staat, maak je hier het contract." />
        ) : (
          <>
            <Cijfers items={[
              { label: "Verwachte vergoeding", waarde: euro(verwacht), sub: "Als alles voor de vraagprijs verkoopt" },
              { label: "In verkoop", waarde: String(lopend.length), sub: `${alle.length} consignaties in totaal` },
              { label: "Waarde in verkoop", waarde: euro(lopend.reduce((s, c) => s + getal(c.vraagprijs), 0)), sub: "Vraagprijzen bij elkaar" },
              { label: "Zonder contract", waarde: String(aantal("maken")), sub: aantal("maken") ? "Hier staat nog niets op papier" : "Alles staat op papier", kleur: aantal("maken") ? T.rood : undefined },
            ]} />
            <Blok titel="Hoe ver zijn de contracten?">
              <BalkRijen rijen={(["maken", "mailen", "klaar"] as const).map((fase) => ({ label: FASE[fase].label, waarde: aantal(fase), tekst: String(aantal(fase)), kleur: FASE[fase].kleur }))} />
            </Blok>
            <Keuzes<Fase | "alles"> gekozen={filter} kies={setFilter} opties={[
              { id: "alles", label: "Alles", aantal: alle.length },
              ...(["maken", "mailen", "klaar"] as const).map((fase) => ({ id: fase, label: FASE[fase].label, aantal: aantal(fase) })),
            ]} />
            <Zoekveld waarde={zoek} zet={setZoek} plaats="Zoek naam, auto of contract" />
            {zichtbaar.length === 0 ? (
              <Empty icon={<FileSignature size={30} color={T.ink(0.3)} />} title="Geen contracten gevonden" body="Kies een andere stap of zoekterm." />
            ) : (
              <Lijst>
                {zichtbaar.map((c) => {
                  const fase = FASE[faseVan(c)];
                  return (
                    <Rij
                      key={c.id}
                      foto={foto(c.kenteken)}
                      titel={[c.merk, c.model].filter(Boolean).join(" ") || "Auto"}
                      sub={[c.naam || "Naamloos", c.bouwjaar, c.kenteken?.toUpperCase(), c.contract_nr].filter(Boolean).join(" · ")}
                      status={<Status kleur={fase.kleur} vlak={fase.vlak}>{fase.label}</Status>}
                      bedrag={getal(c.vraagprijs) > 0 ? euro(getal(c.vraagprijs)) : "Geen prijs"}
                      rechts={`${vergoedingVan(c).tekst} vergoeding`}
                      open={drawerId === c.id}
                      onClick={() => setDrawerId(c.id)}
                    />
                  );
                })}
              </Lijst>
            )}
          </>
        )}
      </div>

      {/* ── 70%-drawer: detail van het geselecteerde contract ──
          Een klik op een rij schuift dit paneel van rechts in beeld. De helft van het
          scherm blijft zichtbaar voor de lijst — zo kun je snel door contracten bladeren
          zonder steeds het overzicht te verliezen. Sluit via X, Escape of de backdrop. */}
      {inDrawer && <ContractDrawer c={inDrawer} onClose={() => setDrawerId(null)} doe={doe} mailContract={mailContract} bezig={bezig} ontbreekt={ontbreekt} patch={patch} />}
    </div>
  );
}

/**
 * De 70%-detailkaart van één contract. Bevat dezelfde gegevens als de oude inklap-rij,
 * maar dan als overlay zodat meerdere contracten snel achter elkaar te bekijken zijn.
 */
function ContractDrawer({
  c, onClose, doe, mailContract, bezig, ontbreekt, patch,
}: {
  c: Cosignatie;
  onClose: () => void;
  doe: (c: Cosignatie, soort: "print" | "pdf") => Promise<void>;
  mailContract: (c: Cosignatie) => Promise<void>;
  bezig: Record<string, "print" | "pdf" | "mail">;
  ontbreekt: (c: Cosignatie) => string[];
  patch: (c: Cosignatie, velden: Record<string, unknown>) => Promise<boolean>;
}) {
  const auto = [c.merk, c.model].filter(Boolean).join(" ") || "Auto";
  const prijs = getal(c.vraagprijs);
  const mist = ontbreekt(c);

  // Escape sluit de drawer, net als de sluitknop of de backdrop.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <>
      {/* Backdrop — klik sluit de drawer, ook als de gebruiker naast het paneel klikt. */}
      <div
        onClick={onClose}
        style={{ position: "fixed", inset: 0, backgroundColor: "rgba(0,19,55,0.32)", zIndex: 50 }}
      />
      <aside
        role="dialog"
        aria-label={`Contract ${c.contract_nr ?? "zonder nummer"}`}
        className="drawer-offset-sidebar"
        style={{
          position: "fixed",
          top: 0,
          right: 0,
          left: 0,
          height: "100%",
          width: "100%",
          backgroundColor: T.paper,
          boxShadow: "-16px 0 32px -8px rgba(0,19,55,0.18)",
          zIndex: 51,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {/* Cover: links merk+model+kenteken+klant+badge, rechts prijs+fee. */}
        <div className="px-6 py-5" style={{ borderBottom: `1px solid ${T.line2}`, backgroundColor: "rgba(0,19,55,0.015)" }}>
          <div className="flex items-start gap-4 mb-2">
            <p className="text-base font-bold flex-1 min-w-0 truncate" style={{ color: T.navy, fontFamily: T.play }}>
              {auto} · {c.naam || "Naamloos"}
            </p>
            <button
              type="button"
              onClick={onClose}
              aria-label="Sluiten"
              className="inline-flex items-center justify-center flex-shrink-0 transition-all hover:opacity-70"
              style={{ width: 32, height: 32, color: T.ink(0.62), backgroundColor: T.paper, border: `1px solid ${T.line}`, borderRadius: "var(--radius-control, 10px)" }}
            >
              <X size={15} />
            </button>
          </div>
          <p className="text-[11px] mb-3" style={{ color: T.ink(0.62), fontFamily: T.inter }}>
            {[c.bouwjaar, c.kenteken?.toUpperCase(), c.km ? `${getal(c.km).toLocaleString("nl-NL")} km` : ""].filter(Boolean).join(" · ") || "—"}
          </p>
          <div className="flex items-center justify-between gap-3">
            <span
              className="text-[10px] px-2 py-0.5 font-semibold rounded-full"
              style={{
                backgroundColor: c.contract_nr ? "#dcfce7" : "#fef3c7",
                color: c.contract_nr ? "#15803d" : "#b45309",
                fontFamily: T.inter,
              }}
            >
              {c.contract_nr || "Geen contract"}
            </span>
            <div className="text-right">
              <p className="text-base font-bold" style={{ fontFamily: T.play, color: T.navy }}>
                {prijs > 0 ? `€${prijs.toLocaleString("nl-NL")}` : "—"}
              </p>
              <p className="text-[10px]" style={{ color: T.ink(0.62), fontFamily: T.inter }}>
                {vergoedingVan(c).tekst} vergoeding
              </p>
            </div>
          </div>
        </div>

        {/* Body: scrollt intern. Twee kolommen op desktop, stapelt op smaller scherm. */}
        <div className="flex-1 min-h-0 overflow-y-auto jg-scroll px-6 py-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {/* Links: details + aanvullen voor het contract */}
            <div>
              <p className="text-xs font-bold mb-2 uppercase tracking-wider" style={{ color: T.ink(0.62), fontFamily: T.inter }}>
                Details
              </p>
              <table className="w-full text-xs" style={{ fontFamily: T.inter }}>
                <tbody>
                  {([
                    ["Eigenaar", c.naam],
                    ["E-mail", c.email],
                    ["Telefoon", c.telefoon],
                    ["Voertuig", [c.merk, c.model, c.bouwjaar].filter(Boolean).join(" ")],
                    ["KM-stand", c.km ? `${getal(c.km).toLocaleString("nl-NL")} km` : ""],
                    ["Aangemeld", c.datum],
                    c.contract_op
                      ? ["Contractnr. op", new Date(c.contract_op).toLocaleDateString("nl-NL")]
                      : ["", ""],
                  ] as [string, string][])
                    .filter(([, w]) => w)
                    .map(([label, waarde]) => (
                      <tr key={label}>
                        <td className="py-1 pr-3 align-top" style={{ color: T.ink(0.62), width: "100px" }}>{label}</td>
                        <td className="py-1 font-semibold" style={{ color: T.navy }}>{waarde}</td>
                      </tr>
                    ))}
                </tbody>
              </table>

              {/* Adres, kenteken en VIN horen op het contract maar komen niet
                  altijd mee met de aanmelding — hier vul je ze aan. */}
              <p className="text-xs font-bold mt-4 mb-2 uppercase tracking-wider" style={{ color: T.ink(0.62), fontFamily: T.inter }}>
                Aanvullen voor het contract
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <Veld label="Adres" waarde={c.klant_adres} veld="klant_adres" patch={(v) => patch(c, v)} tekst plaats="Straat 1" />
                <Veld label="Postcode" waarde={c.klant_postcode} veld="klant_postcode" patch={(v) => patch(c, v)} tekst plaats="1234 AB" />
                <Veld label="Plaats" waarde={c.klant_stad} veld="klant_stad" patch={(v) => patch(c, v)} tekst plaats="Barendrecht" />
                <Veld label="Kenteken" waarde={c.kenteken} veld="kenteken" patch={(v) => patch(c, v)} tekst plaats="AB-123-C" />
                <Veld label="Chassisnummer" waarde={c.vin} veld="vin" patch={(v) => patch(c, v)} tekst plaats="WVW…" />
              </div>
              <p className="mt-2" style={klein()}>
                Naam, e-mail, telefoon en de autogegevens komen uit de consignatie zelf; die
                pas je aan op het tabblad Cosignatie.
              </p>
            </div>

            {/* Rechts: de afspraken en de contractknoppen */}
            <div>
              <p className="text-xs font-bold mb-2 uppercase tracking-wider" style={{ color: T.ink(0.62), fontFamily: T.inter }}>
                De afspraken
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <Veld label="Vergoeding in %" waarde={c.fee_percentage ?? STANDAARD.fee} veld="fee_percentage"
                  patch={(v) => patch(c, v)} plaats="10" achtervoegsel="%" />
                <Veld label="Of een vast bedrag" waarde={c.fee_vast} veld="fee_vast"
                  patch={(v) => patch(c, v)} plaats="0" achtervoegsel="€" />
                <Veld label="Vraagprijs" waarde={c.vraagprijs} veld="vraagprijs"
                  patch={(v) => patch(c, v)} plaats="18500" achtervoegsel="€" />
                <Veld label="Niet verkopen onder" waarde={c.bodemprijs} veld="bodemprijs"
                  patch={(v) => patch(c, v)} plaats="17000" achtervoegsel="€" />
                <Veld label="Looptijd in maanden" waarde={c.looptijd_maanden ?? STANDAARD.looptijd} veld="looptijd_maanden"
                  patch={(v) => patch(c, v)} plaats="6" />
                <Veld label="Uitbetalen na (werkdagen)" waarde={c.uitbetaling_dagen ?? STANDAARD.uitbetaling} veld="uitbetaling_dagen"
                  patch={(v) => patch(c, v)} plaats="0" />
                <Veld label="Bij terugnemen: advertentiekosten" waarde={c.terugname_kosten ?? STANDAARD.terugname} veld="terugname_kosten"
                  patch={(v) => patch(c, v)} plaats="50" achtervoegsel="€" />
              </div>
              <div className="mt-2 mb-4">
                <Field label="Bijzondere afspraken (komt onder de voorwaarden)">
                  <textarea
                    key={c.id + (c.bijzondere_afspraken ?? "")}
                    defaultValue={c.bijzondere_afspraken ?? ""}
                    onBlur={(e) =>
                      e.target.value !== (c.bijzondere_afspraken ?? "") &&
                      patch(c, { bijzondere_afspraken: e.target.value })
                    }
                    placeholder="Bijvoorbeeld: winterbanden gaan mee, of de auto mag niet buiten staan."
                    style={{ ...inputStijl, minHeight: 56, resize: "vertical", lineHeight: 1.55 }}
                  />
                </Field>
              </div>

              {mist.length > 0 && (
                <div
                  className="flex items-start gap-2 px-3 py-2.5 mb-3"
                  style={{ backgroundColor: T.tintAmber, borderLeft: `3px solid ${T.amber}`, borderRadius: "var(--radius-control, 10px)" }}
                >
                  <AlertTriangle size={13} color={T.amber} style={{ flexShrink: 0, marginTop: 1 }} />
                  <p className="text-xs" style={{ color: T.ink(0.7), fontFamily: T.inter, lineHeight: 1.5 }}>
                    Nog niet ingevuld: {mist.join(", ")}. Die blijven leeg op papier.
                  </p>
                </div>
              )}

              <DocumentActies
                mailLabel="Contract mailen"
                verstuurd={c.contract_gemaild_op ? `Gemaild op ${new Date(c.contract_gemaild_op).toLocaleDateString("nl-NL")}` : undefined}
                onMail={() => mailContract(c)}
                onPrint={() => doe(c, "print")}
                onPdf={() => doe(c, "pdf")}
                bezig={bezig[c.id]}
              />
              <p className="mt-2.5" style={klein()}>
                Het contractnummer wordt bij de eerste keer aangemaakt en verandert daarna
                niet meer — een klant hoort niet twee verschillende nummers op hetzelfde
                stuk te zien.
              </p>
              {c.contract_op && (
                <p className="mt-1" style={klein(T.groen)}>
                  <Check size={10} style={{ display: "inline", marginRight: 4 }} />
                  Nummer toegekend op {new Date(c.contract_op).toLocaleDateString("nl-NL")}
                </p>
              )}
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}

/** Eén veld dat opslaat zodra je eruit klikt. Zelfde patroon als bij Aanvragen. */
function Veld({
  label, waarde, veld, patch, plaats, achtervoegsel, tekst = false,
}: {
  label: string;
  waarde: unknown;
  veld: string;
  patch: (v: Record<string, unknown>) => Promise<boolean>;
  plaats?: string;
  achtervoegsel?: string;
  tekst?: boolean;
}) {
  const huidig = waarde === undefined || waarde === null ? "" : String(waarde);
  return (
    <Field label={achtervoegsel ? `${label} (${achtervoegsel})` : label}>
      <input
        key={huidig}
        defaultValue={huidig}
        placeholder={plaats}
        inputMode={tekst ? undefined : "decimal"}
        onBlur={(e) => e.target.value !== huidig && patch({ [veld]: e.target.value })}
        style={inputStijl}
      />
    </Field>
  );
}
