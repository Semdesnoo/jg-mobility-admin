import {
  haalVergelijkbaar,
  haalVergelijkbaarMarktplaats,
  ontdubbel,
  fitWaarde,
  uitvoeringWoorden,
  type Vergelijkbare,
} from "@/lib/taxatie-vergelijk";
import { haalVerkoopfactor } from "@/lib/kalibratie";
import { maakBod } from "@/lib/inkoopbod";
import { berekenKoerslijst, weging } from "@/app/admin/dashboard/inkoop/koerslijst";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * De waardebepaling.
 *
 * Twee bronnen, die elkaar controleren:
 *  1. de koerslijst — de RDW-nieuwprijs met afschrijving en een kilometercorrectie;
 *  2. echte advertenties van vergelijkbare auto's, opgehaald bij AutoScout24.
 *
 * De tweede weegt het zwaarst zodra er genoeg auto's zijn gevonden, want dat is wat de
 * markt vandaag vraagt. De koerslijst vangt het volledig op bij zeldzame auto's, precies
 * waar advertenties middelen faalt.
 *
 * Er komt geen AI aan te pas bij het bepalen van de waarde. Dat was hiervoor wel zo, en
 * het probleem was niet dat het model slecht rekende — het probleem was dat niets van wat
 * het meldde te controleren viel. Zie lib/taxatie-vergelijk.ts.
 */

export async function POST(req: Request) {
  // Geen AI-sleutel meer nodig: de waarde komt uit getelde advertenties, niet uit een model.
  // De controle hierop stond er nog uit de oude versie en zou de hele taxatie blokkeren.

  const body = await req.json();
  const { merk, model, bouwjaar, km, brandstof, bodytype } = body;
  const huidigJaar = new Date().getFullYear();
  const bouwjaarNum = Number(bouwjaar);
  const catalogus = Number(body.catalogusprijs) || 0;
  const kostenNum = Number(body.geschatte_kosten) || 0;
  if (!merk || !model || !Number.isInteger(bouwjaarNum) || bouwjaarNum < 1950 || bouwjaarNum > huidigJaar + 1) {
    return Response.json({ error: "Merk, model en een geldig bouwjaar zijn verplicht" }, { status: 400 });
  }

  // ── Vergelijkbare auto's ophalen ──
  //
  // Hier stond een AI die met web_search "wat advertenties" ging zoeken. Wat daaruit kwam
  // was niet te controleren: het aantal en het gemiddelde waren zelfgerapporteerd, en als
  // het zoeken niets opleverde kwam er een schatting uit modelkennis die als marktonderzoek
  // op het scherm belandde.
  //
  // Nu halen we de zoekpagina van AutoScout24 zelf op en lezen we de advertenties uit. Dat
  // duurt een seconde, kost niets, en levert getelde auto's op. Zie lib/taxatie-vergelijk.ts.
  const uitvoering = String(body.uitvoering ?? "").trim().toLowerCase();
  const stappen = [
    { jaarMarge: 1, kmMarge: 30000, tekst: "bouwjaar ±1 jaar, kilometerstand ±30.000" },
    { jaarMarge: 2, kmMarge: 50000, tekst: "bouwjaar ±2 jaar, kilometerstand ±50.000" },
    { jaarMarge: 3, kmMarge: 80000, tekst: "bouwjaar ±3 jaar, kilometerstand ±80.000" },
  ];

  const kmVoorZoeken = parseInt(String(km)) || 0;
  // Bij een plug-in noemt het RDW alleen de benzinemotor en de advertentie het totaal.
  const kw = /plug-in/i.test(String(brandstof ?? "")) ? 0 : Math.round((parseInt(String(body.vermogen)) || 0) / 1.3596);
  const basisvraag = {
    merk, model, bouwjaar: bouwjaarNum, km: kmVoorZoeken,
    brandstof: String(brandstof ?? ""),
    transmissie: String(body.transmissie ?? ""),
    bodytype: String(bodytype ?? ""),
    kw,
    cc: Math.round((Number(body.cilinderinhoud) || 0) * 1000),
  };

  // Twee bronnen tegelijk. AutoScout24 is bijna volledig dealeraanbod; Marktplaats staat
  // vol particulieren. Gemeten op een Golf uit 2017: dealers vroegen gemiddeld € 13.151,
  // particulieren € 11.586 — twaalf procent verschil op dezelfde auto's. Je hebt ze
  // allebei nodig, maar voor verschillende dingen (zie hieronder).
  let alle: Vergelijkbare[] = [];
  let zoekbereik = stappen[0].tekst;
  for (const stap of stappen) {
    zoekbereik = stap.tekst;
    const [as24, mp] = await Promise.all([
      haalVergelijkbaar({ ...basisvraag, ...stap }, 4).catch(() => []),
      haalVergelijkbaarMarktplaats({ ...basisvraag, ...stap }, 6).catch(() => []),
    ]);
    // Dealers zetten hun voorraad op allebei de sites. Zonder ontdubbelen telt zo'n auto
    // dubbel en weegt juist die dealer twee keer zo zwaar.
    alle = ontdubbel([...as24, ...mp]);
    if (alle.length >= 12) break;
  }

  // Welke uitvoeringen zitten er in dit aanbod? Daarmee kan het scherm een keuzelijst tonen
  // die bij déze auto past, in plaats van een algemene lijst.
  const telling = new Map<string, number>();
  for (const r of alle) {
    for (const u of uitvoeringWoorden(r.uitvoering)) telling.set(u, (telling.get(u) ?? 0) + 1);
  }
  const uitvoeringen = [...telling.entries()]
    .filter(([, n]) => n >= 2)
    .sort((x, y) => y[1] - x[1])
    .map(([naam, aantal]) => ({ naam, aantal }));

  // Op uitvoering filteren als die is opgegeven — maar alleen als er genoeg overblijft.
  // Een scherpe schatting op drie auto's is geen scherpe schatting.
  let gebruikt = alle;
  let opUitvoering = false;
  if (uitvoering) {
    const smal = alle.filter((r) => r.uitvoering.toLowerCase().includes(uitvoering));
    if (smal.length >= 4) { gebruikt = smal; opUitvoering = true; }
  }

  const nu = new Date();
  // Het RDW weet de dag van eerste toelating ("20220428"); zonder die datum het midden van het jaar.
  const toelating = String(body.datum_eerste_toelating ?? "").replace(/\D/g, "");
  const maand = toelating.startsWith(String(bouwjaarNum)) ? Number(toelating.slice(4, 6)) || 6 : 6;
  const leeftijdMnd = Math.max(0, (nu.getFullYear() - bouwjaarNum) * 12 + nu.getMonth() + 1 - maand);

  // De verwachte verkoopprijs hoort op DEALERaanbod. Jij zet hem straks zelf op je terrein
  // en dat is de prijs waar jij tegen concurreert. Zijn er te weinig dealerauto's, dan
  // pakken we alles — dan is een ruwere schatting beter dan geen.
  const dealers = gebruikt.filter((r) => r.handelaar);
  const schoon = dealers.length >= 6 ? dealers : gebruikt;
  const fit = fitWaarde(schoon, { km: kmVoorZoeken, leeftijdMnd, kw, nieuwprijs: catalogus });
  const live = !!fit;

  // Wat particulieren vragen is een ander getal, en het hoort in het gesprek: dát is wat
  // de verkoper zou krijgen als hij hem zelf zou verkopen. Het verschil daartussen is
  // precies wat jij overneemt aan werk en risico.
  const particulieren = gebruikt.filter((r) => !r.handelaar);
  const particulierGem =
    particulieren.length >= 3
      ? Math.round(particulieren.reduce((s2, r) => s2 + r.prijs, 0) / particulieren.length)
      : 0;

  // ── 1) Koerslijst uit de RDW-nieuwprijs (afschrijving + km-correctie) ──
  const koerslijstWaarde = berekenKoerslijst(bouwjaarNum, catalogus, kmVoorZoeken)?.koerslijst ?? 0;

  // ── 2) Marktwaarde uit de gevonden advertenties ──
  //
  // De waarde komt uit een lijn door de gevonden auto's, niet uit een gemiddelde. Een
  // gemiddelde husselt de auto's met veel kilometers en die met weinig door elkaar; met
  // een lijn reken je dat verschil uit én kun je het uitleggen ("zoveel per 1.000 km").
  const echtGevonden = schoon.length;
  const marktGemiddeld = fit?.gemPrijs ?? 0;

  // Vraagprijzen liggen boven de verkoopprijs. Hier stond 4% als aanname, met de notitie
  // dat het geijkt hoorde te worden op JG's eigen verkopen. Dat gebeurt nu: het
  // prijsgeheugen meet wat er werkelijk binnenkomt ten opzichte van de eerste vraagprijs,
  // en dat cijfer komt hier terug. Zolang er te weinig verkopen zijn blijft het 0,96.
  //
  // Per merk als daar genoeg van verkocht is — een Fiat 500 en een BMW zakken niet
  // hetzelfde. Zie lib/kalibratie.ts voor de grenzen waarbinnen dit vertrouwd wordt.
  const ijking = await haalVerkoopfactor(String(merk ?? ""));
  let marktVerkoop = fit ? Math.round(fit.waarde * ijking.factor) : 0;

  // Een marktwaarde die mijlenver van de koerslijst ligt is vrijwel altijd een verkeerde
  // auto (ander model, ander bouwjaar) in plaats van een bijzondere prijs.
  let marktAfgekeurd = "";
  if (marktVerkoop > 0 && koerslijstWaarde > 0) {
    const verhouding = marktVerkoop / koerslijstWaarde;
    if (verhouding < 0.4 || verhouding > 2.0) {
      marktAfgekeurd = `De gevonden advertenties leverden € ${marktVerkoop.toLocaleString("nl-NL")} op, ${
        verhouding > 1 ? "ruim boven" : "ver onder"
      } wat deze auto op basis van de nieuwprijs waard hoort te zijn. Waarschijnlijk zijn het andere uitvoeringen. Niet meegerekend.`;
      marktVerkoop = 0;
    }
  }

  // ── 3) Wegen ──
  const { markt: wMarkt, koerslijst: wKoers } = weging(echtGevonden, marktVerkoop > 0, koerslijstWaarde > 0);

  const verwachteVerkoop =
    Math.round(marktVerkoop * wMarkt + koerslijstWaarde * wKoers) || marktVerkoop || koerslijstWaarde || 0;

  if (verwachteVerkoop <= 0) {
    return Response.json(
      {
        error:
          "Geen bruikbare waarde te bepalen. Er zijn geen vergelijkbare advertenties gevonden en de RDW-nieuwprijs ontbreekt (die is er meestal niet voor auto's van vóór 2005). Vul de verkoopwaarde handmatig in.",
      },
      { status: 422 }
    );
  }

  // De bron benoemt nu wat er écht gebeurd is. Hiervoor stond er altijd "koerslijst + live
  // markt", ook als het live zoeken niets had opgeleverd en het antwoord uit modelkennis kwam.
  const bronnen = [...new Set(schoon.map((r) => r.bron))].sort();
  const bronnenTekst = bronnen.length ? bronnen.join(" en ") : "AutoScout24";
  const bron = !live
    ? "schatting uit modelkennis (geen live advertenties)"
    : koerslijstWaarde > 0 && marktVerkoop > 0
      ? `koerslijst + ${echtGevonden} advertenties op ${bronnenTekst}`
      : marktVerkoop > 0
        ? `${echtGevonden} advertenties op ${bronnenTekst}`
        : "koerslijst (RDW-nieuwprijs)";

  // ── 4) Van verkoopwaarde naar wat je maximaal kunt bieden ──
  // De taxatietool rekent met een vaste winst in euro's (zie lib/inkoopbod.ts). De
  // inruilpagina stuurt nog een percentage mee; dat rekenen we om naar hetzelfde.
  const btwType = String(body.btw_type ?? "marge") === "btw" ? "btw" : "marge";
  const pct = body.gewenste_marge == null ? NaN : Number(body.gewenste_marge);
  const winst = Number.isFinite(pct)
    ? (Math.min(90, Math.max(0, pct)) / 100) * (btwType === "btw" ? verwachteVerkoop / 1.21 : verwachteVerkoop)
    : undefined;
  const spreiding = Math.round((fit?.spreiding ?? 0) * ijking.factor);
  const bod = maakBod({ verkoop: verwachteVerkoop, kosten: kostenNum, btwType, aantal: echtGevonden, spreiding, winstMin: winst, winstDoel: winst });

  return Response.json({
    // Alleen de velden die ergens op gebaseerd zijn. Wat het model niet kan weten
    // (landelijk aanbod, prijstrend, hoe gewild het model is) staat er niet meer in —
    // en dus ook niet meer op het scherm.
    markt: {
      gemiddelde_prijs: marktGemiddeld,
      min_prijs: schoon.length ? Math.min(...schoon.map((r) => r.prijs)) : 0,
      max_prijs: schoon.length ? Math.max(...schoon.map((r) => r.prijs)) : 0,
      aantal_gevonden: echtGevonden,
      vergelijkbare: schoon
        .slice()
        .sort((x, y) => x.prijs - y.prijs)
        .map((r) => ({
          titel: r.uitvoering.slice(0, 70) || `${merk} ${model}`,
          bouwjaar: r.bouwjaar,
          km: r.km,
          prijs: r.prijs,
          platform: r.bron,
          url: r.url,
        })),
      advies: fit
        ? `${echtGevonden} vergelijkbare auto's gevonden${opUitvoering ? ` met uitvoering ${uitvoering}` : ""}. In dit aanbod scheelt elke 1.000 km ongeveer € ${Math.abs(fit.perDuizendKm)}.`
        : "Geen vergelijkbare auto's gevonden; de waarde komt uit de nieuwprijs.",
    },
    berekening: {
      ...bod,
      verwachte_verkoop: verwachteVerkoop,
      catalogusprijs: catalogus,
      koerslijst_waarde: koerslijstWaarde,
      markt_waarde: marktVerkoop,
      bron,
      /** Kwamen de cijfers uit echt gezochte advertenties, of uit modelkennis? Dit is het
       *  verschil tussen onderzoek en een herinnering, en dat hoort op het scherm. */
      live,
      /**
       * Waarmee vraagprijzen zijn omgerekend naar wat je er werkelijk voor krijgt.
       * `eigen` betekent: gemeten aan de eigen verkopen, niet de aanname van 0,96.
       */
      ijking: { factor: ijking.factor, eigen: ijking.eigen, aantal: ijking.aantal },
      // Voor de uitleg aan de klant: dit zijn de cijfers waar het verhaal op rust.
      zoekbereik,
      // Uit hoeveel bronnen en van wat voor verkopers de vergelijking komt.
      aantal_dealer: schoon.filter((r) => r.handelaar).length,
      aantal_particulier: particulieren.length,
      particulier_gemiddeld: particulierGem,
      op_uitvoering: opUitvoering,
      uitvoering: opUitvoering ? uitvoering : "",
      uitvoeringen,
      ...(fit
        ? {
            gem_km: fit.gemKm,
            gem_prijs: fit.gemPrijs,
            per_duizend_km: fit.perDuizendKm,
            spreiding,
            vraagprijs: fit.waarde,
          }
        : {}),
      ...(marktAfgekeurd ? { markt_afgekeurd: marktAfgekeurd } : {}),
    },
  });
}
