"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { AutoRegel } from "./Dropdown";
import { prijsTekst } from "@/lib/prijs";

type ZoekAuto = {
  id: number;
  merk: string;
  model: string;
  bouwjaar: number;
  km: number;
  prijs: number;
  prijsExclBtw?: boolean;
  verkocht: boolean;
  kenteken?: string;
  fotos: string[];
};

// Kentekens worden met én zonder streepjes getypt.
const kaal = (s: string) => s.toLowerCase().replace(/-/g, "");

/** Springt vanuit elke pagina naar een andere pagina of rechtstreeks naar een auto. */
export default function SnelZoeken<T extends string>({
  autos,
  paginas,
  onPagina,
}: {
  autos: ZoekAuto[];
  paginas: { id: T; label: string }[];
  onPagina: (id: T) => void;
}) {
  const [zoek, setZoek] = useState("");
  const [open, setOpen] = useState(false);
  const vak = useRef<HTMLDivElement>(null);
  const invoer = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    const buiten = (e: MouseEvent) => {
      if (!vak.current?.contains(e.target as Node)) setOpen(false);
    };
    const sneltoets = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        invoer.current?.focus();
      }
    };
    document.addEventListener("mousedown", buiten);
    document.addEventListener("keydown", sneltoets);
    return () => {
      document.removeEventListener("mousedown", buiten);
      document.removeEventListener("keydown", sneltoets);
    };
  }, []);

  const term = kaal(zoek.trim());
  const gevondenPaginas = term ? paginas.filter((p) => kaal(p.label).includes(term)).slice(0, 5) : [];
  const gevondenAutos = autos
    .filter((a) => (term ? kaal(`${a.merk} ${a.model} ${a.bouwjaar} ${a.kenteken ?? ""}`).includes(term) : !a.verkocht))
    .slice(0, 6);

  const klaar = () => {
    setZoek("");
    setOpen(false);
  };

  // Pijltjes lopen door de resultaten, Enter in het zoekveld pakt het eerste.
  const toets = (e: React.KeyboardEvent) => {
    const rij = [invoer.current, ...(vak.current?.querySelectorAll<HTMLElement>("[data-resultaat]") ?? [])];
    const i = rij.indexOf(document.activeElement as HTMLInputElement);
    if (e.key === "Escape") {
      invoer.current?.focus();
      setOpen(false);
    } else if (e.key === "Enter" && i === 0) {
      e.preventDefault();
      rij[1]?.click();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      rij[(i + (e.key === "ArrowDown" ? 1 : -1) + rij.length) % rij.length]?.focus();
    }
  };

  return (
    <div ref={vak} className="relative flex-1" style={{ maxWidth: 520 }} onKeyDown={toets}>
      <label className="flex items-center gap-2.5 px-4 bg-white focus-within:outline-2 focus-within:outline-[#1d4ed8]" style={{ height: 44, borderRadius: 999 }}>
        <Search size={16} style={{ color: "rgba(0,19,55,0.62)", flexShrink: 0 }} />
        <input
          ref={invoer}
          value={zoek}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setZoek(e.target.value);
            setOpen(true);
          }}
          placeholder="Zoek pagina, auto of kenteken"
          aria-label="Snel zoeken"
          autoComplete="off"
          className="flex-1 min-w-0 text-sm outline-none bg-transparent"
          style={{ color: "#001337", borderRadius: 0 }}
        />
      </label>

      {open && (
        <div className="jg-lijst jg-scroll absolute left-0 right-0 mt-2 overflow-auto" style={{ maxHeight: "min(480px, 65dvh)", zIndex: 45 }}>
          {gevondenPaginas.length > 0 && <p className="px-3 pt-2 pb-1 text-xs" style={{ color: "rgba(0,19,55,0.62)" }}>Pagina&apos;s</p>}
          {gevondenPaginas.map((p) => (
            <button key={p.id} type="button" data-resultaat className="jg-optie font-semibold" onClick={() => { onPagina(p.id); klaar(); }}>
              {p.label}
            </button>
          ))}
          {gevondenAutos.length > 0 && (
            <p className="px-3 pt-2 pb-1 text-xs" style={{ color: "rgba(0,19,55,0.62)" }}>{term ? "Auto's" : "Nu te koop"}</p>
          )}
          {gevondenAutos.map((a) => (
            <button key={a.id} type="button" data-resultaat className="jg-optie" onClick={() => { klaar(); router.push(`/admin/auto-bewerken/${a.id}`); }}>
              <AutoRegel
                foto={a.fotos?.[0]}
                label={`${a.merk} ${a.model}`}
                sub={[a.bouwjaar, `${a.km.toLocaleString("nl-NL")} km`, a.kenteken].filter(Boolean).join(", ")}
                rechts={prijsTekst(a.prijs, a.prijsExclBtw)}
              />
            </button>
          ))}
          {gevondenPaginas.length + gevondenAutos.length === 0 && (
            <p className="px-3 py-6 text-sm text-center" style={{ color: "rgba(0,19,55,0.62)" }}>Niets gevonden</p>
          )}
        </div>
      )}
    </div>
  );
}
