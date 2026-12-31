/**
 * Van verwachte verkoopprijs naar wat je voor een auto mag betalen.
 *
 * Het scherm en de server gebruiken deze zelfde som, zodat het bod meteen meebeweegt met
 * de kosten zonder opnieuw de markt op te gaan.
 */

/** Wat JG Mobility per auto wil overhouden, na btw en kosten. */
export const WINST_MIN = 1500;
export const WINST_DOEL = 2000;

export type BtwType = "marge" | "btw";

/** Wat JG gemiddeld kwijt is om een auto verkoopklaar te maken. */
export const KOSTEN = [
  { label: "Poetsen", bedrag: 250 },
  { label: "Klein onderhoud", bedrag: 500 },
  { label: "Banden of APK", bedrag: 1000 },
  { label: "Schadeherstel", bedrag: 1500 },
];

/**
 * Marge-auto: je draagt 21/121 van je brutomarge af, dus elke euro winst of kosten vraagt
 * € 1,21 brutomarge. Btw-auto: de btw gaat eerst van de verkoopprijs af.
 */
export function inkoopBij(verkoop: number, winst: number, kosten: number, btwType: BtwType): number {
  const bod = btwType === "btw" ? verkoop / 1.21 - winst - kosten : verkoop - 1.21 * (winst + kosten);
  return Math.max(0, Math.floor(bod));
}

/** Btw en winst als je hem voor `inkoop` koopt. Bij verlies is er geen marge-btw. */
export function uitkomst(verkoop: number, inkoop: number, kosten: number, btwType: BtwType): { btw: number; winst: number } {
  const btw = Math.round(btwType === "btw" ? verkoop - verkoop / 1.21 : (Math.max(0, verkoop - inkoop) * 21) / 121);
  return { btw, winst: Math.round(verkoop - inkoop - btw - kosten) };
}

const eur = (n: number) => `€ ${Math.round(n).toLocaleString("nl-NL")}`;

/** Wat er van het bod afhangt. `winstMin` bepaalt het maximum, `winstDoel` het openingsbod. */
export function maakBod({ verkoop, kosten, btwType, aantal, spreiding, winstMin = WINST_MIN, winstDoel = WINST_DOEL }: {
  verkoop: number; kosten: number; btwType: BtwType; aantal: number; spreiding: number; winstMin?: number; winstDoel?: number;
}) {
  const maxInkoop = inkoopBij(verkoop, winstMin, kosten, btwType);
  const { btw, winst } = uitkomst(verkoop, maxInkoop, kosten, btwType);
  const percentage = verkoop > 0 ? Math.round((winst / verkoop) * 100) : 0;

  // Lopen vergelijkbare auto's verder uiteen dan wat je verdient, dan beslist de staat van
  // dit exemplaar meer dan je inkoopprijs.
  const [verkoopbaarheid, verkoopbaarheid_reden] =
    maxInkoop <= 0
      ? (["verlies", `Deze auto brengt te weinig op om er ${eur(winstMin)} aan over te houden.`] as const)
      : aantal < 4
        ? (["onbekend", `Maar ${aantal} vergelijkbare advertenties gevonden. Dat is te weinig om op te varen.`] as const)
        : spreiding <= winst * 0.5
          ? (["voorspelbaar", `Vergelijkbare auto's schelen onderling ongeveer ${eur(spreiding)}. De markt is het redelijk eens over de prijs.`] as const)
          : spreiding <= winst
            ? (["wisselvallig", `Vergelijkbare auto's schelen onderling ongeveer ${eur(spreiding)}. Dat is minder dan je winst, maar veel ruimte is er niet.`] as const)
            : (["grillig", `Vergelijkbare auto's schelen onderling ongeveer ${eur(spreiding)}, meer dan je winst. Staat en uitvoering beslissen hier.`] as const);

  return {
    max_inkoop: maxInkoop,
    start_bod: inkoopBij(verkoop, winstDoel, kosten, btwType),
    winst_min: winstMin,
    winst_doel: winstDoel,
    netto_verkoop: btwType === "btw" ? Math.round(verkoop / 1.21) : verkoop,
    btw_type: btwType,
    btw_afdracht: btw,
    netto_marge: winst,
    marge_percentage: percentage,
    gewenste_marge: percentage,
    geschatte_kosten: kosten,
    verkoopbaarheid,
    verkoopbaarheid_reden,
  };
}
