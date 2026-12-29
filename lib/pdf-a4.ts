/**
 * Vaste A4-breedte voor elke PDF die html2pdf in de browser maakt.
 *
 * Zonder `windowWidth` neemt html2canvas de breedte van het scherm over: vanaf een telefoon
 * werd een factuur zo 390px breed en rolde hij over drie pagina's. `width` staat één pixel
 * onder A4 (210mm = 793,7px), anders houdt de navy balk rechts een wit streepje over.
 */
export const A4_CANVAS = { scale: 2, useCORS: true, logging: false, windowWidth: 794, width: 793 };
