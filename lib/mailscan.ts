/** Wat de mailscan met een mail deed, en of Jimi daar nog naar moet kijken. */

type Kenmerk = { factuurnummer: string; datum: string };

/** Uitslagen waar niets meer mee hoeft. Al het andere is een twijfelgeval. */
const AFGEHANDELD =
  /^(geboekt|geen factuur|geen PDF en geen leesbare tekst|eigen verkoopfactuur|overgeslagen door jou|al geboekt)/;

export const moetGecontroleerd = (uitslag: string): boolean => !AFGEHANDELD.test(uitslag);

/**
 * Zelfde leverancier en zelfde bedrag: is het ook dezelfde factuur?
 *
 * Een abonnement heeft elke maand hetzelfde bedrag, dus bedrag alleen zegt te weinig.
 * Een bestelbevestiging en de factuur erna hebben juist verschillende nummers maar horen
 * bij elkaar. Alleen een ander nummer én minstens drie weken ertussen is zeker een nieuwe
 * factuur; al het onzekere gaat naar Jimi in plaats van stil te verdwijnen.
 */
export function vergelijkFactuur(nieuw: Kenmerk, bestaand: Kenmerk): "zelfde" | "ander" | "twijfel" {
  const kaal = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const a = kaal(nieuw.factuurnummer);
  const b = kaal(bestaand.factuurnummer);
  if (a && a === b) return "zelfde";
  const dagen = Math.abs(Date.parse(nieuw.datum) - Date.parse(bestaand.datum)) / 86_400_000;
  return a && b && dagen >= 21 ? "ander" : "twijfel";
}
