"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Car, ChevronDown, Check } from "lucide-react";
import { prijsTekst } from "@/lib/prijs";

/**
 * Afgeronde keuzelijst die een gewone <select> vervangt.
 *
 * WAAROM DIT BESTAAT
 * Een native <select> tekent zijn open lijst zelf via het besturingssysteem. Die lijst is
 * met CSS niet af te ronden: border-radius, schaduw en kleuren worden genegeerd, en je
 * krijgt de kale blauwe balk van de browser. Wil je een afgeronde, in de huisstijl
 * passende dropdown, dan moet je hem zelf tekenen — dat doet dit component.
 *
 * Gedraagt zich als een select: `value` + `onChange(value)`, opties als {value,label}.
 * Sluit bij klik-buiten en Escape, en is toetsenbord-toegankelijk voor de basis.
 */
export type DropdownOptie = {
  value: string;
  label: string;
  /** Vul je `sub` in, dan wordt het een autoregel: foto, naam, kenmerken en rechts de prijs. */
  sub?: string;
  foto?: string;
  rechts?: string;
};

/** Foto, naam, kenmerken en prijs van één auto, zodat je ziet welke het is. */
export function AutoRegel({ foto, label, sub, rechts }: Omit<DropdownOptie, "value">) {
  return (
    <span className="flex-1 min-w-0 flex items-center gap-3">
      <span className="relative flex-shrink-0 overflow-hidden flex items-center justify-center" style={{ width: 54, height: 38, borderRadius: 8, backgroundColor: "#dce4f2" }}>
        {foto ? <Image src={foto} alt="" fill sizes="54px" className="object-cover" /> : <Car size={16} style={{ color: "#001337", opacity: 0.5 }} />}
      </span>
      <span className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center sm:gap-3">
        <span className="flex-1 min-w-0">
          <span className="block truncate font-semibold">{label}</span>
          <span className="block truncate text-xs font-normal" style={{ color: "rgba(0,19,55,0.62)" }}>{sub}</span>
        </span>
        {rechts && <span className="font-semibold whitespace-nowrap">{rechts}</span>}
      </span>
    </span>
  );
}

/** Zet een voorraadauto om in een keuze met foto. */
export function autoOptie(a: { id: number; merk?: string; model?: string; bouwjaar?: number; km?: number; kenteken?: string; prijs?: number; prijsExclBtw?: boolean; fotos?: string[] }): DropdownOptie {
  return {
    value: String(a.id),
    label: `${a.merk ?? ""} ${a.model ?? ""}`.trim(),
    sub: [a.bouwjaar, a.km ? `${a.km.toLocaleString("nl-NL")} km` : "", a.kenteken].filter(Boolean).join(", ") || "Geen kenmerken ingevuld",
    foto: a.fotos?.[0],
    rechts: a.prijs ? prijsTekst(a.prijs, a.prijsExclBtw) : undefined,
  };
}

export default function Dropdown({
  value,
  onChange,
  options,
  placeholder = "Kies…",
  disabled = false,
  className = "",
  style,
}: {
  value: string;
  onChange: (value: string) => void;
  options: DropdownOptie[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  style?: React.CSSProperties;
}) {
  const [open, setOpen] = useState(false);
  const vak = useRef<HTMLDivElement>(null);
  const gekozen = options.find((o) => o.value === value);

  // Klik-buiten en Escape sluiten de lijst — anders blijft hij openstaan.
  useEffect(() => {
    if (!open) return;
    const buiten = (e: MouseEvent) => {
      if (vak.current && !vak.current.contains(e.target as Node)) setOpen(false);
    };
    const ontsnap = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", buiten);
    document.addEventListener("keydown", ontsnap);
    return () => {
      document.removeEventListener("mousedown", buiten);
      document.removeEventListener("keydown", ontsnap);
    };
  }, [open]);

  const basis: React.CSSProperties = {
    backgroundColor: "#ffffff",
    border: "1px solid rgba(0,19,55,0.15)",
    color: "#001337",
    fontFamily: "var(--font-inter)",
    borderRadius: "var(--radius-control, 10px)",
    ...style,
  };

  return (
    <div ref={vak} className="relative w-full">
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`w-full flex items-center gap-2 text-left text-sm outline-none transition-all disabled:opacity-50 ${className}`}
        style={{ ...basis, paddingRight: 36 }}
      >
        {gekozen?.sub ? (
          <AutoRegel {...gekozen} />
        ) : (
          <span className="flex-1 min-w-0 truncate" style={{ color: gekozen ? "#001337" : "rgba(0,19,55,0.62)" }}>
            {gekozen?.label ?? placeholder}
          </span>
        )}
        <ChevronDown
          size={15}
          style={{
            position: "absolute",
            right: 12,
            color: "rgba(0,19,55,0.62)",
            transition: "transform 150ms ease",
            transform: open ? "rotate(180deg)" : "none",
          }}
        />
      </button>

      {open && (
        <div role="listbox" className="jg-lijst jg-scroll absolute left-0 z-40 mt-1.5 max-h-80 overflow-auto" style={{ minWidth: "100%", width: "max-content", maxWidth: "min(420px, calc(100vw - 48px))" }}>
          {options.map((o) => {
            const actief = o.value === value;
            return (
              <button
                key={o.value}
                type="button"
                onClick={() => {
                  onChange(o.value);
                  setOpen(false);
                }}
                role="option"
                aria-selected={actief}
                className="jg-optie"
              >
                {o.sub ? <AutoRegel {...o} /> : <span className="flex-1 min-w-0 truncate">{o.label}</span>}
                {actief && <Check size={14} style={{ flexShrink: 0 }} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
