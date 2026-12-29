"use client";

import { useState, useEffect } from "react";
import TaxatieTab from "./inkoop/TaxatieTab";
import ArchiefTab from "./inkoop/ArchiefTab";
import { Keuzes, Kop, euro } from "./Administratie";
import type { PrestatiesData } from "./inkoop/types";

export default function InkoopContent({ kenteken, km, aanvraagId, onTaxatieGekoppeld }: {
  /** Vanuit een aanvraag doorgestuurd: begin meteen op de taxatietool met dit kenteken. */
  kenteken?: string;
  km?: string;
  aanvraagId?: string;
  onTaxatieGekoppeld?: (aanvraagId: string) => void;
} = {}) {
  const [tab, setTab] = useState<"taxatie" | "archief">("taxatie");
  const [gemiddeld, setGemiddeld] = useState<number | null>(null);

  useEffect(() => {
    fetch("/api/admin/inkoop/prestaties")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: PrestatiesData | null) => d && setGemiddeld(d.kpis.gem_marge))
      .catch(() => {});
  }, []);

  return (
    <>
      <Kop titel="Taxatie" sub={gemiddeld != null ? `Tot nu toe hield je gemiddeld ${euro(gemiddeld)} per auto over` : "Wat je voor een auto mag betalen"}>
        <Keuzes gekozen={tab} kies={setTab} opties={[{ id: "taxatie", label: "Taxeren" }, { id: "archief", label: "Archief" }]} />
      </Kop>
      <div className="px-4 md:px-8 py-5">
        {tab === "taxatie"
          ? <TaxatieTab startKenteken={kenteken} startKm={km} aanvraagId={aanvraagId} onTaxatieGekoppeld={onTaxatieGekoppeld} />
          : <ArchiefTab />}
      </div>
    </>
  );
}
