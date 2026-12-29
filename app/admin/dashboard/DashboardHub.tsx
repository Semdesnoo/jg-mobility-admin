"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  LayoutDashboard,
  Car,
  Handshake,
  Share2,
  FileText,
  RefreshCw,
  LogOut,
  Plus,
  Calculator,
  Trash2,
  Users,
  Calendar,
  TrendingDown,
  BarChart2,
  Search,
  Pencil,
  CheckCircle2,
  Package,
  Wallet,
  Mail,
  AlertTriangle,
  Clock,
  ImageOff,
  Eye,
  EyeOff,
  TrendingUp,
  Cpu,
  Bell,
  ChevronRight,
  Inbox,
  Menu,
  X,
  Printer,
  Download,
  Send,
  MailCheck,
  Star,
  StickyNote,
} from "lucide-react";
import DeleteButton from "./DeleteButton";
import Dropdown from "./Dropdown";
import SnelZoeken from "./SnelZoeken";
import KlantenContent from "./KlantenContent";
import AfsprakenContent from "./AfsprakenContent";
import InkoopContent from "./InkoopContent";
import InruilContent from "./InruilContent";
import StatistiekenContent from "./StatistiekenContent";
import MoliboxPage from "./MoliboxPage";
import CosignatieContent from "./CosignatieContent";
import MerkAnalyseContent from "./MerkAnalyseContent";
import BoekhoudingContent from "./BoekhoudingContent";
import InkoopFacturenContent from "./InkoopFacturenContent";
import SocialContent from "./SocialContent";
import DealerFotosContent from "./DealerFotosContent";
import VerkopersContent from "./VerkopersContent";
import AanvragenContent from "./AanvragenContent";
import TaxatieAanvragenContent from "./TaxatieAanvragenContent";
import ContractenContent from "./ContractenContent";
import InkoopverklaringContent from "./InkoopverklaringContent";
import FotosOpruimen from "./FotosOpruimen";
import FotoStatus from "./FotoStatus";
import GmailWidget from "./GmailWidget";
import { useDialoog } from "./Dialoog";
import { prijsTekst } from "@/lib/prijs";
import { A4_CANVAS } from "@/lib/pdf-a4";

type Tab = "dashboard" | "voorraad" | "cosignatie" | "social" | "dealerfotos" | "facturen" | "calculator" | "klanten" | "afspraken" | "inkoop" | "inruil" | "statistieken" | "merkanalyse" | "boekhouding" | "inkoopfacturen" | "inkoopverklaring" | "molibox" | "email" | "verkopers" | "aanvragen" | "taxatieaanvragen" | "contracten";

type Auto = {
  id: number;
  slug: string;
  merk: string;
  model: string;
  bouwjaar: number;
  km: number;
  brandstof: string;
  prijs: number;
  verkocht: boolean;
  gereserveerd?: boolean;
  fotos: string[];
  apk?: string;              // "MM-JJJJ" of "Onbekend"
  kenteken?: string;
  vin?: string;              // chassisnummer — intern, komt niet op de website
  verborgen?: boolean;       // uit de etalage: blijft hier staan, verdwijnt van de website
  btw?: string;              // "Marge" of "BTW-auto"
  prijsExclBtw?: boolean;    // bedrijfswagen: prijs tonen zonder btw (prijs zelf blijft incl.)
  toegevoegd_op?: string;    // ISO — basis voor de standtijd
  verkocht_op?: string;
};

/** Uit /api/admin/inkoopfacturen: open facturen staan vooraan, eerst vervallende eerst. */
type TeBetalen = {
  openAantal: number;
  openTotaal: number;
  facturen: { id: string; leverancier: string; bedrag_incl: number; status: string; dagenOver: number | null }[];
};

type KostenRegel = { label: string; bedrag: string };

type Dossier = {
  id: number;
  auto_naam: string;
  inkoop: number;
  btw_type: "marge" | "21";
  verkoopprijs: number;
  kosten: KostenRegel[];
  aangemaakt: string;
  auto_id?: number | null;
  gearchiveerd?: boolean;
};

type IconProps = { size?: number; style?: React.CSSProperties; className?: string };

type NavItem = { id: Tab; label: string };

// Een groep met één pagina is een gewone knop; met meer pagina's klapt hij uit.
const NAV_GROUPS: { title: string; icon: React.ComponentType<IconProps>; items: NavItem[] }[] = [
  { title: "Overzicht", icon: LayoutDashboard, items: [{ id: "dashboard", label: "Overzicht" }] },
  {
    title: "Aanvragen",
    icon: Inbox,
    items: [
      { id: "aanvragen", label: "Alle aanvragen" },
      { id: "taxatieaanvragen", label: "Taxatieaanvragen" },
      { id: "email", label: "E-mail" },
    ],
  },
  {
    title: "Inkoop",
    icon: TrendingDown,
    items: [
      { id: "inkoop", label: "Inkoop en taxatie" },
      { id: "inruil", label: "Inruil" },
      { id: "cosignatie", label: "Consignatie" },
      { id: "verkopers", label: "Verkopersradar" },
    ],
  },
  {
    title: "Voorraad",
    icon: Car,
    items: [
      { id: "voorraad", label: "Alle auto's" },
      { id: "calculator", label: "Winst per auto" },
      { id: "molibox", label: "Molibox" },
    ],
  },
  { title: "Te betalen", icon: Wallet, items: [{ id: "inkoopfacturen", label: "Te betalen" }] },
  {
    title: "Marketing",
    icon: Share2,
    items: [
      { id: "social", label: "Social media" },
      { id: "dealerfotos", label: "Dealerfoto's" },
    ],
  },
  { title: "Notities", icon: StickyNote, items: [{ id: "afspraken", label: "Notities" }] },
  { title: "Statistieken", icon: BarChart2, items: [{ id: "statistieken", label: "Statistieken" }] },
  {
    title: "Administratie",
    icon: FileText,
    items: [
      { id: "boekhouding", label: "Boekhouding" },
      { id: "facturen", label: "Verkoopfacturen" },
      { id: "contracten", label: "Consignatiecontracten" },
      { id: "inkoopverklaring", label: "Inkoopverklaringen" },
      { id: "klanten", label: "Klanten" },
    ],
  },
];

const PAGINAS = NAV_GROUPS.flatMap((g) => g.items);

// De vier schermen die Jimi onderweg het meest opent; de rest zit achter Menu.
const ONDERBALK: { id: Tab; label: string; icon: React.ComponentType<IconProps> }[] = [
  { id: "dashboard", label: "Overzicht", icon: LayoutDashboard },
  { id: "aanvragen", label: "Aanvragen", icon: Inbox },
  { id: "inkoop", label: "Taxatie", icon: TrendingDown },
  { id: "voorraad", label: "Voorraad", icon: Car },
];

function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div
      className="px-4 md:px-8 py-4 md:py-5 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between "
    >
      <div className="min-w-0">
        <h2
          className="text-xl md:text-2xl font-semibold tracking-tight"
          style={{ fontFamily: "var(--font-playfair)", color: "#001337" }}
        >
          {title}
        </h2>
        {subtitle && (
          <p
            className="text-xs mt-0.5"
            style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}
          >
            {subtitle}
          </p>
        )}
      </div>
      {action && (
        <div className="flex items-center flex-wrap gap-2 w-full sm:w-auto">
          {action}
        </div>
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  icon: Icon,
  accent = "#001337",
}: {
  label: string;
  value: string | number;
  icon?: React.ComponentType<IconProps>;
  accent?: string;
}) {
  return (
    <div
      className="p-4 md:p-5"
      style={{
        backgroundColor: "#ffffff",
        border: "1px solid rgba(0,19,55,0.07)",
        borderRadius: "var(--radius-card)",
        boxShadow: "0 1px 2px rgba(0,19,55,0.04), 0 8px 24px -16px rgba(0,19,55,0.18)",
      }}
    >
      <div className="relative flex items-start justify-between gap-2 mb-3">
        <p
          className="text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}
        >
          {label}
        </p>
        {Icon && (
          <div
            className="flex items-center justify-center flex-shrink-0"
            style={{ width: 32, height: 32, backgroundColor: `${accent}14`, borderRadius: 9 }}
          >
            <Icon size={15} style={{ color: accent }} />
          </div>
        )}
      </div>
      <p
        className="text-[22px] md:text-[28px] font-semibold leading-none tracking-tight"
        style={{ fontFamily: "var(--font-playfair)", color: "#001337" }}
      >
        {value}
      </p>
    </div>
  );
}

// ── Hulp: standtijd & aandachtspunten ──────────────────────────
const MS_PER_DAG = 86_400_000;

function standtijdDagen(auto: Auto): number | null {
  if (!auto.toegevoegd_op) return null;
  const d = new Date(auto.toegevoegd_op);
  if (isNaN(d.getTime())) return null;
  return Math.max(0, Math.round((Date.now() - d.getTime()) / MS_PER_DAG));
}

// APK staat er in twee smaken in: "MM-JJJJ" (RDW-lookup) en "DD-MM-JJJJ" (handmatig
// ingevuld). Geeft het aantal maanden tot verval terug, of null als het onbekend is.
function maandenTotApk(apk: string | undefined): number | null {
  if (!apk || apk === "Onbekend") return null;
  const kort = apk.match(/^(\d{1,2})-(\d{4})$/);          // MM-JJJJ
  const lang = apk.match(/^\d{1,2}-(\d{1,2})-(\d{4})$/);  // DD-MM-JJJJ
  const m = kort ?? lang;
  if (!m) return null;
  const maand = parseInt(m[1]);
  const jaar = parseInt(m[2]);
  if (isNaN(maand) || isNaN(jaar) || maand < 1 || maand > 12) return null;
  const nu = new Date();
  return (jaar - nu.getFullYear()) * 12 + (maand - (nu.getMonth() + 1));
}

type Aandachtspunt = { auto: Auto; reden: string; kleur: string; icon: React.ComponentType<IconProps> };

// Alles wat een auto in de weg staat om te verkopen, op één hoop.
function verzamelAandachtspunten(beschikbaar: Auto[]): Aandachtspunt[] {
  const punten: Aandachtspunt[] = [];
  for (const a of beschikbaar) {
    if (!a.fotos || a.fotos.length === 0) {
      punten.push({ auto: a, reden: "Geen foto's", kleur: "#b91c1c", icon: ImageOff });
    } else if (a.fotos.length < 5) {
      punten.push({ auto: a, reden: `Maar ${a.fotos.length} foto's`, kleur: "#b45309", icon: ImageOff });
    }
    if (!a.prijs || a.prijs <= 0) {
      punten.push({ auto: a, reden: "Geen prijs ingevuld", kleur: "#b91c1c", icon: Wallet });
    }
    const apkMaanden = maandenTotApk(a.apk);
    if (apkMaanden != null && apkMaanden < 0) {
      punten.push({ auto: a, reden: "APK verlopen", kleur: "#b91c1c", icon: AlertTriangle });
    } else if (apkMaanden != null && apkMaanden <= 2) {
      punten.push({ auto: a, reden: `APK verloopt over ${apkMaanden} mnd`, kleur: "#b45309", icon: AlertTriangle });
    }
    const dagen = standtijdDagen(a);
    if (dagen != null && dagen >= 90) {
      punten.push({ auto: a, reden: `${dagen} dagen in voorraad`, kleur: "#b45309", icon: Clock });
    }
  }
  return punten;
}


// ── Zijbalk ─────────────────────────────────────────────────────
// Eén navigatie voor het hele paneel, hergebruikt door de vaste rail op de desktop en
// de lade op de telefoon, zodat de twee nooit uit elkaar lopen.
function Zijbalk({
  tab,
  teBetalen,
  onSelect,
  refresh,
  refreshing,
  countdown,
  lastRefresh,
  onClose,
}: {
  tab: Tab;
  /** Aantal openstaande inkoopfacturen, als teller in het menu. */
  teBetalen: number;
  onSelect: (id: Tab) => void;
  refresh: () => void;
  refreshing: boolean;
  countdown: number;
  lastRefresh: Date;
  onClose?: () => void;
}) {
  // null = volg de huidige pagina; anders de groep die je zelf open- of dichtklapte.
  const [open, setOpen] = useState<string | null>(null);
  const knop = "w-full flex items-center gap-3 px-3 text-sm text-left transition-colors hover:bg-white/10 hover:text-white";

  return (
    <div className="jg-menu flex flex-col h-full" style={{ backgroundColor: "#001337", borderRadius: 20 }}>
      <div className="px-5 pt-5 pb-4 flex items-start justify-between">
        <button type="button" onClick={() => onSelect("dashboard")} aria-label="JG Mobility, naar overzicht">
          <Image src="/logo-wit.png" alt="JG Mobility" width={46} height={42} priority />
        </button>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Menu sluiten" className="md:hidden flex items-center justify-center text-white" style={{ width: 44, height: 44, backgroundColor: "rgba(255,255,255,0.1)" }}>
            <X size={18} />
          </button>
        )}
      </div>

      <nav aria-label="Hoofdmenu" className="flex-1 px-3 overflow-y-auto jg-scroll-dark flex flex-col gap-1">
        {NAV_GROUPS.map(({ title, icon: Icon, items }) => {
          const hier = items.some((i) => i.id === tab);
          const enkel = items.length === 1;
          const uit = !enkel && (open === null ? hier : open === title);
          return (
            <div key={title}>
              <button
                type="button"
                onClick={() => (enkel ? onSelect(items[0].id) : setOpen(uit ? "" : title))}
                aria-expanded={enkel ? undefined : uit}
                aria-current={enkel && hier ? "page" : undefined}
                className={knop}
                style={{ minHeight: 42, color: hier ? "#ffffff" : "rgba(255,255,255,0.75)", fontWeight: hier ? 600 : 500, backgroundColor: enkel && hier ? "rgba(255,255,255,0.14)" : undefined }}
              >
                <Icon size={18} style={{ flexShrink: 0 }} />
                <span className="flex-1 truncate">{title}</span>
                {items[0].id === "inkoopfacturen" && teBetalen > 0 && (
                  <span className="px-2 text-xs font-semibold bg-white" style={{ color: "#001337", borderRadius: 999 }}>{teBetalen}</span>
                )}
                {!enkel && <ChevronRight size={15} style={{ opacity: 0.7, transform: uit ? "rotate(90deg)" : "none", transition: "transform 150ms" }} />}
              </button>
              {uit && (
                <div className="ml-5 pl-2 mt-1 mb-2 flex flex-col gap-0.5" style={{ borderLeft: "1px solid rgba(255,255,255,0.18)" }}>
                  {items.map((i) => (
                    <button
                      key={i.id}
                      type="button"
                      onClick={() => onSelect(i.id)}
                      aria-current={i.id === tab ? "page" : undefined}
                      className={knop}
                      style={{ minHeight: 38, fontSize: 13.5, color: i.id === tab ? "#ffffff" : "rgba(255,255,255,0.72)", fontWeight: i.id === tab ? 600 : 400, backgroundColor: i.id === tab ? "rgba(255,255,255,0.14)" : undefined }}
                    >
                      {i.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Voettekst — verversstatus + uitloggen */}
      <div className="px-4 py-3.5" style={{ borderTop: "1px solid rgba(255,255,255,0.07)" }}>
        <button
          onClick={refresh}
          disabled={refreshing}
          className="flex items-center gap-1.5 mb-2.5 text-[11px] transition-opacity hover:opacity-70"
          style={{ color: "rgba(255,255,255,0.68)", fontFamily: "var(--font-inter)" }}
        >
          <RefreshCw size={10} className={refreshing ? "animate-spin" : ""} />
          {refreshing
            ? "Verversen..."
            : `${countdown}s · ${lastRefresh.toLocaleTimeString("nl-NL", {
                hour: "2-digit",
                minute: "2-digit",
              })}`}
        </button>
        <form action="/api/admin/logout" method="POST">
          <button
            type="submit"
            className="w-full flex items-center justify-center gap-2 py-2 text-xs font-medium transition-colors duration-150"
            style={{
              backgroundColor: "rgba(255,255,255,0.06)",
              color: "rgba(255,255,255,0.8)",
              fontFamily: "var(--font-inter)",
              borderRadius: "var(--radius-control)",
              border: "1px solid rgba(255,255,255,0.08)",
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "rgba(255,255,255,0.11)")}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "rgba(255,255,255,0.06)")}
          >
            <LogOut size={12} />
            Uitloggen
          </button>
        </form>
      </div>
    </div>
  );
}


export default function DashboardHub() {
  const [tab, setTab] = useState<Tab>("dashboard");
  // Mobiel: de zijbalk zit standaard verstopt en schuift als lade open.
  // Op desktop staat de zijbalk altijd vast; deze vlag doet daar niets.
  const [menuOpen, setMenuOpen] = useState(false);

  // Spring naar een tab, optioneel met een focus-doel: naar welk dossier of welke
  // auto de bestemming moet springen. Zo brengt een knop op de ene pagina je
  // rechtstreeks naar de plek op de andere pagina waar je iets moet aanpassen,
  // in plaats van naar een kale lijst.
  const [navFocus, setNavFocus] = useState<{
    dossierId?: number;
    autoId?: number;
    /** Vanuit een aanvraag doortaxeren: de taxatietool begint dan met dit kenteken. */
    kenteken?: string;
    aanvraagId?: string;
    km?: string;
  } | null>(null);
  const gaNaarTab = (doel: Tab, focus?: { dossierId?: number; autoId?: number; kenteken?: string; aanvraagId?: string; km?: string }) => {
    setTab(doel);
    setNavFocus(focus ?? null);
    setMenuOpen(false);
  };
  const [autos, setAutos] = useState<Auto[]>([]);
  // Begint op true: de eerste lading loopt al vanaf de eerste render mee, dus de
  // verversknop hoort meteen "Verversen..." te tonen zonder dat het effect dat zet.
  const [refreshing, setRefreshing] = useState(true);
  const [countdown, setCountdown] = useState(60);
  const [lastRefresh, setLastRefresh] = useState(new Date());

  const [teBetalen, setTeBetalen] = useState<TeBetalen | null>(null);
  const laadTeBetalen = useCallback(() => {
    fetch("/api/admin/inkoopfacturen")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setTeBetalen(d))
      .catch(() => {});
  }, []);
  useEffect(laadTeBetalen, [laadTeBetalen]);

  const laadAutos = useCallback(async () => {
    const res = await fetch("/api/admin/autos");
    if (res.ok) setAutos(await res.json());
  }, []);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await laadAutos();
    setLastRefresh(new Date());
    setCountdown(60);
    setRefreshing(false);
  }, [laadAutos]);

  // Eerste lading: alleen een promise-keten starten, geen setState in de effectbody zelf.
  // Dezelfde stappen als refresh(), maar dan pas in de .then() — refresh() blijft bestaan
  // als verversfunctie voor de knop, de aftelklok en de onderliggende tabbladen.
  useEffect(() => {
    fetch("/api/admin/autos")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setAutos(data);
        setLastRefresh(new Date());
        setCountdown(60);
        setRefreshing(false);
      })
      // Ook als het ophalen mislukt moet de knop stoppen met draaien, anders blijft er
      // "Verversen..." staan terwijl er niets meer gebeurt.
      .catch(() => setRefreshing(false));
  }, []);

  useEffect(() => {
    const t = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          refresh();
          return 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [refresh]);

  const beschikbaar = autos.filter((a) => !a.verkocht);
  const verkocht = autos.filter((a) => a.verkocht);

  return (
    <div className="jg-app flex h-dvh overflow-hidden">
      {/* ── Zijbalk desktop: vast, altijd zichtbaar ── */}
      <aside
        className="hidden md:block flex-shrink-0 h-full py-3 pl-3"
        style={{ width: 244 }}
      >
        <Zijbalk
          key={tab}
          tab={tab}
          teBetalen={teBetalen?.openAantal ?? 0}
          onSelect={(id) => gaNaarTab(id)}
          refresh={refresh}
          refreshing={refreshing}
          countdown={countdown}
          lastRefresh={lastRefresh}
        />
      </aside>

      {/* ── Zijbalk mobiel: lade die over de inhoud schuift ── */}
      {menuOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          {/* Verduistering achter de lade — klik sluit */}
          <button
            aria-label="Menu sluiten"
            onClick={() => setMenuOpen(false)}
            className="absolute inset-0"
            style={{ backgroundColor: "rgba(0,8,25,0.5)", backdropFilter: "blur(2px)" }}
          />
          <aside className="relative w-[84%] max-w-[310px] h-full p-2">
            <Zijbalk
              tab={tab}
              teBetalen={teBetalen?.openAantal ?? 0}
          onSelect={(id) => gaNaarTab(id)}
              refresh={refresh}
              refreshing={refreshing}
              countdown={countdown}
              lastRefresh={lastRefresh}
              onClose={() => setMenuOpen(false)}
            />
          </aside>
        </div>
      )}

      {/* ── Hoofdinhoud ── */}
      <div className="flex-1 min-w-0 flex flex-col">
      <div className="relative z-40 flex items-center gap-3 px-4 md:px-8 pt-3 pb-2 flex-shrink-0">
        <SnelZoeken autos={autos} paginas={PAGINAS} onPagina={(id) => gaNaarTab(id)} />
        <Link
          href="/admin/auto-toevoegen"
          className="hidden md:inline-flex ml-auto items-center gap-2 px-5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
          style={{ height: 44, backgroundColor: "#001337", borderRadius: 999 }}
        >
          <Plus size={16} /> Nieuwe auto
        </Link>
      </div>
      <main key={tab} className="flex-1 min-h-0 overflow-y-auto jg-scroll">
        {tab === "dashboard" && (
          <DashboardContent
            autos={autos}
            beschikbaar={beschikbaar}
            verkocht={verkocht}
            lastRefresh={lastRefresh}
            refresh={refresh}
            onTab={gaNaarTab}
            teBetalen={teBetalen}
          />
        )}
        {tab === "voorraad" && (
          <>
            {/* Levert de opslag de foto's nog? Verdwijnt vanzelf zodra alles het weer doet. */}
            <FotoStatus />
            {/* Eenmalig onderhoud; verdwijnt vanzelf zodra er niets meer te verkleinen is. */}
            <FotosOpruimen />
            <VoorraadContent autos={autos} refresh={refresh} />
          </>
        )}
        {tab === "klanten" && <KlantenContent />}
        {tab === "afspraken" && <AfsprakenContent />}
        {tab === "inkoop" && (
          <InkoopContent
            kenteken={navFocus?.kenteken}
            km={navFocus?.km}
            aanvraagId={navFocus?.aanvraagId}
            onTaxatieGekoppeld={(aanvraagId) =>
              gaNaarTab("taxatieaanvragen", { aanvraagId })
            }
          />
        )}
        {tab === "inruil" && <InruilContent autos={autos} focus={navFocus} />}
        {tab === "contracten" && <ContractenContent />}
        {tab === "aanvragen" && (
          <AanvragenContent
            onNaarTaxatie={(kenteken) => gaNaarTab("inkoop", { kenteken })}
            onNaarInruil={(kenteken, autoId) =>
              gaNaarTab("inruil", { kenteken, autoId: autoId ?? undefined })
            }
          />
        )}
        {tab === "taxatieaanvragen" && (
          <TaxatieAanvragenContent
            focusId={navFocus?.aanvraagId}
            onOpenCalculator={({ id, kenteken, km }) =>
              gaNaarTab("inkoop", { aanvraagId: id, kenteken, km })
            }
          />
        )}
        {tab === "cosignatie" && <CosignatieContent />}
        {tab === "verkopers" && <VerkopersContent />}
        {tab === "facturen" && <FacturenContent />}
        {tab === "calculator" && <CalculatorContent autos={autos} focus={navFocus} onFocusGebruikt={() => setNavFocus(null)} />}
        {tab === "statistieken" && <StatistiekenContent />}
        {tab === "merkanalyse" && <MerkAnalyseContent />}
        {tab === "boekhouding" && <BoekhoudingContent onNavigeer={gaNaarTab} />}
        {tab === "inkoopfacturen" && <InkoopFacturenContent onGewijzigd={laadTeBetalen} />}
        {tab === "inkoopverklaring" && <InkoopverklaringContent />}
        {tab === "molibox" && <MoliboxPage />}
        {tab === "social" && <SocialContent />}
        {tab === "dealerfotos" && (
          <div>
            <PageHeader title="Dealerfoto's" subtitle="Autofoto's in een showroom — altijd 1600×1200 (4:3), auto ongewijzigd" />
            <DealerFotosContent />
          </div>
        )}
        {tab === "email" && (
          <div>
            <PageHeader title="E-mail" subtitle="Postvak van info@jgmobility.nl" />
            <div className="p-4 md:p-8">
              <GmailWidget />
            </div>
          </div>
        )}
      </main>
      <nav aria-label="Snelmenu" className="md:hidden flex-shrink-0 grid grid-cols-5 px-1 pt-1.5 bg-white" style={{ height: "var(--onderbalk)", paddingBottom: "calc(6px + env(safe-area-inset-bottom, 0px))", borderTop: "1px solid rgba(0,19,55,0.09)" }}>
        {[...ONDERBALK, { id: null, label: "Menu", icon: Menu }].map(({ id, label, icon: Icon }) => (
          <button
            key={label}
            type="button"
            onClick={() => (id ? gaNaarTab(id) : setMenuOpen(true))}
            aria-current={id === tab ? "page" : undefined}
            className="flex flex-col items-center justify-center gap-0.5 text-[11.5px]"
            style={{ color: id === tab ? "#001337" : "rgba(0,19,55,0.65)", fontWeight: id === tab ? 600 : 500, backgroundColor: id === tab ? "#e8eef9" : undefined }}
          >
            <Icon size={21} />
            {label}
          </button>
        ))}
      </nav>
      </div>
    </div>
  );
}

// ── Dashboard overzicht ─────────────────────────────────────────
function DashboardContent({
  autos,
  beschikbaar,
  verkocht,
  lastRefresh,
  refresh,
  onTab,
  teBetalen,
}: {
  autos: Auto[];
  beschikbaar: Auto[];
  verkocht: Auto[];
  lastRefresh: Date;
  refresh: () => void;
  onTab: (t: Tab) => void;
  teBetalen: TeBetalen | null;
}) {
  // Prijs- en statusbewerking zitten in VoorraadTabel — hier alleen het totaal.
  const totaalWaarde = beschikbaar.reduce((s, a) => s + a.prijs, 0);

  // Tijdsgebonden begroeting maakt van het Dashboard een echte startpagina.
  const uur = new Date().getHours();
  const groet = uur < 6 ? "Goedenacht" : uur < 12 ? "Goedemorgen" : uur < 18 ? "Goedemiddag" : "Goedenavond";
  const vandaag = new Date().toLocaleDateString("nl-NL", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  return (
    <div>
      {/* z-20 houdt de openklappende meldingen boven de kaarten eronder. */}
      <div className="relative z-20 px-4 md:px-8 pt-4 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-2xl md:text-[28px] font-semibold tracking-tight" style={{ color: "#001337" }}>
            {groet}, Jimi
          </h2>
          <p className="text-sm mt-1" style={{ color: "rgba(0,19,55,0.65)" }}>
            {vandaag}. {beschikbaar.length} {beschikbaar.length === 1 ? "auto" : "auto's"} in de verkoop, bijgewerkt om{" "}
            {lastRefresh.toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" })}.
          </p>
        </div>
        <MeldingenBel onGaNaar={onTab} />
      </div>

      <div className="p-4 md:p-8 flex flex-col gap-5 md:gap-7">
        {/* Statistieken */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="In aanbod" value={beschikbaar.length} icon={Car} accent="#15803d" />
          <StatCard label="Verkocht" value={verkocht.length} icon={CheckCircle2} accent="#1d4ed8" />
          <StatCard label="Totaal voertuigen" value={autos.length} icon={Package} accent="#7c3aed" />
          <StatCard
            label="Totale voorraadwaarde"
            value={totaalWaarde ? `€${totaalWaarde.toLocaleString("nl-NL")}` : "—"}
            icon={Wallet}
            accent="#b45309"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4 md:gap-5 items-start">
          <Paneel
            titel="Te betalen"
            icon={Wallet}
            actie={teBetalen && <span className="text-sm font-semibold" style={{ color: "#001337" }}>€{teBetalen.openTotaal.toLocaleString("nl-NL", { minimumFractionDigits: 2 })}</span>}
          >
            <div className="p-3">
              {teBetalen?.facturen.filter((f) => f.status === "open").slice(0, 4).map((f) => (
                <button key={f.id} type="button" onClick={() => onTab("inkoopfacturen")} className="jg-optie justify-between">
                  <span className="min-w-0">
                    <span className="block font-semibold truncate">{f.leverancier || "Onbekende leverancier"}</span>
                    <span className="block text-xs" style={{ color: (f.dagenOver ?? -1) > 0 ? "#b91c1c" : "rgba(0,19,55,0.62)" }}>
                      {f.dagenOver === null ? "Geen vervaldatum" : f.dagenOver > 0 ? `${f.dagenOver} ${f.dagenOver === 1 ? "dag" : "dagen"} te laat` : f.dagenOver === 0 ? "Vervalt vandaag" : `Nog ${-f.dagenOver} ${f.dagenOver === -1 ? "dag" : "dagen"}`}
                    </span>
                  </span>
                  <span className="font-semibold whitespace-nowrap">€{f.bedrag_incl.toLocaleString("nl-NL", { minimumFractionDigits: 2 })}</span>
                </button>
              ))}
              <button type="button" onClick={() => onTab("inkoopfacturen")} className="w-full mt-2 py-2.5 text-sm font-semibold" style={{ backgroundColor: "#e8eef9", color: "#001337" }}>
                {!teBetalen ? "Bekijk facturen" : teBetalen.openAantal === 0 ? "Alles is betaald" : `Alle ${teBetalen.openAantal} bekijken`}
              </button>
            </div>
          </Paneel>
          <MaandWidget />
          <AandachtWidget beschikbaar={beschikbaar} />
        </div>

        {/* Kenteken check */}
        <KentekenWidget />

        {/* Voorraad — compacte tabel */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2.5">
              <div className="flex items-center justify-center" style={{ width: 28, height: 28, backgroundColor: "rgba(0,19,55,0.06)", borderRadius: 7 }}>
                <Car size={14} style={{ color: "#001337" }} />
              </div>
              <h3 className="text-sm font-bold" style={{ color: "#001337", fontFamily: "var(--font-playfair)" }}>
                Op voorraad
              </h3>
              <span className="text-[11px] font-semibold px-2 py-0.5" style={{ backgroundColor: "rgba(0,19,55,0.05)", color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)", borderRadius: 6 }}>{beschikbaar.length}</span>
            </div>
            <Link
              href="/admin/auto-toevoegen"
              className="md:hidden flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-all hover:opacity-90"
              style={{ backgroundColor: "#001337", color: "#ffffff", fontFamily: "var(--font-inter)", borderRadius: "var(--radius-control, 10px)" }}
            >
              <Plus size={12} /> Nieuwe auto
            </Link>
          </div>
          <VoorraadTabel autos={autos} refresh={refresh} compact alleenLezen toon="voorraad" />
        </div>
      </div>
    </div>
  );
}

// ── Compacte voorraadtabel ──────────────────────────────────────
type SorteerVeld = "auto" | "bouwjaar" | "km" | "prijs" | "standtijd";

/**
 * Duimnagel van een auto, met terugval.
 *
 * Levert de opslag de foto niet, dan verschijnt hetzelfde vlakje als bij een auto zonder
 * foto's in plaats van het kapotte-plaatje icoontje van de browser. Waaróm hij niet laadt
 * staat in de melding bovenaan de pagina; hier hoort alleen dat het er netjes uitziet.
 */
function Duimnagel({ src, sizes = "48px" }: { src?: string; sizes?: string }) {
  const [mislukt, setMislukt] = useState(false);
  if (!src || mislukt) {
    return (
      <div className="w-full h-full flex items-center justify-center">
        <ImageOff size={12} style={{ color: "rgba(255,255,255,0.3)" }} />
      </div>
    );
  }
  return (
    <Image src={src} alt="" fill sizes={sizes} className="object-cover" onError={() => setMislukt(true)} />
  );
}

function statusVan(a: Auto): "beschikbaar" | "gereserveerd" | "verkocht" {
  if (a.verkocht) return "verkocht";
  if (a.gereserveerd) return "gereserveerd";
  return "beschikbaar";
}

const STATUS_STIJL: Record<string, { bg: string; color: string; label: string }> = {
  beschikbaar:  { bg: "#dcfce7", color: "#15803d", label: "Beschikbaar" },
  gereserveerd: { bg: "#fef3c7", color: "#b45309", label: "Gereserveerd" },
  verkocht:     { bg: "#e0e7ff", color: "#3730a3", label: "Verkocht" },
};

// Korte labels: drie knoppen naast elkaar passen niet met de volledige woorden.
const STATUS_KORT: Record<string, string> = {
  beschikbaar: "Beschikb.",
  gereserveerd: "Geres.",
  verkocht: "Verkocht",
};
const STATUS_BREEDTE = 230;

/**
 * Breedte van de actiekolom, in de kop én in de rij hetzelfde.
 *
 * Drie icoonknoppen naast elkaar (verbergen, bewerken, verwijderen), elk ~38px
 * plus de tussenruimte. Houd dit gelijk aan de klasse `md:w-[140px]` op de rij.
 */
const ACTIE_BREEDTE = 140;

/** Kolommen mogen niet krimpen: doen ze dat wel, dan krimpen kop en rij verschillend
 *  (een kop als "STANDTIJD" is nu eenmaal breder dan "4 dgn") en loopt het scheef. */
const VAST = { flexShrink: 0 } as const;

/** Sorteerbare kolomkop. Buiten de tabel gedefinieerd zodat React hem niet bij
 *  elke render als nieuw componenttype ziet (dat remount de hele kop). */
function SorteerKop({
  veld, label, actief, oplopend, rechts = false, midden = false, onClick,
}: {
  veld: SorteerVeld;
  label: string;
  actief: boolean;
  oplopend: boolean;
  rechts?: boolean;
  midden?: boolean;
  onClick: (veld: SorteerVeld) => void;
}) {
  return (
    <button
      onClick={() => onClick(veld)}
      className={`flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider transition-all hover:opacity-70 ${rechts ? "ml-auto" : ""} ${midden ? "mx-auto" : ""}`}
      style={{ color: actief ? "#001337" : "rgba(0,19,55,0.4)", fontFamily: "var(--font-inter)" }}
    >
      {label}
      {actief && <span style={{ fontSize: 8 }}>{oplopend ? "▲" : "▼"}</span>}
    </button>
  );
}

function VoorraadTabel({
  autos: alleAutos,
  refresh,
  compact = false,
  alleenLezen = false,
  toon = "voorraad",
}: {
  autos: Auto[];
  refresh: () => void;
  compact?: boolean;
  /** Dashboard-modus: alleen kijken, niets aanpassen. */
  alleenLezen?: boolean;
  /** Welke map: wat er nu staat, of wat verkocht is. Nooit door elkaar. */
  toon?: "voorraad" | "verkocht";
}) {
  // Gereserveerde auto's staan er fysiek nog, dus die vallen onder voorraad.
  const autos = alleAutos.filter((a) => (toon === "verkocht" ? a.verkocht : !a.verkocht));
  const [zoek, setZoek] = useState("");
  const [merk, setMerk] = useState("");
  const [brandstof, setBrandstof] = useState("");
  const [maxPrijs, setMaxPrijs] = useState("");
  const [status, setStatus] = useState("");
  const [kaarten, setKaarten] = useState(false);
  const [sorteer, setSorteer] = useState<SorteerVeld>("standtijd");
  // Oplopende standtijd = kortst op voorraad bovenaan, oftewel de nieuwste auto's eerst.
  const [oplopend, setOplopend] = useState(true);
  // Alles bewerken loopt via de Bewerken-knop naar de bewerkpagina. Alleen de
  // status kan hier direct om — dat is de handeling die je het vaakst doet.
  const [statusBezig, setStatusBezig] = useState<number | null>(null);
  const { vraag, vraagTekst } = useDialoog();

  const zetStatus = async (id: number, status: "beschikbaar" | "gereserveerd" | "verkocht") => {
    // Zet de auto in de vraag bij naam, zodat je in een lange lijst ziet welke rij je omzet.
    const auto = autos.find((a) => a.id === id);
    const naam = auto
      ? `${auto.merk} ${auto.model}${auto.kenteken ? ` (${auto.kenteken})` : ""}`
      : "Deze auto";

    if (status === "gereserveerd" && !(await vraag({
      titel: `${naam} reserveren?`,
      tekst: "De auto blijft gewoon in de voorraad staan en krijgt op de website het label Gereserveerd. Je kunt de status later terugzetten.",
      bevestig: "Reserveren",
    }))) return;

    if (status === "verkocht" && !(await vraag({
      titel: `${naam} op verkocht zetten?`,
      tekst: "De auto verhuist naar het overzicht Verkocht en krijgt op de website het label Verkocht. Als verkoopdatum wordt vandaag genoteerd. Je kunt de status later terugzetten.",
      bevestig: "Verkocht melden",
    }))) return;

    // Waarvoor hij werkelijk wegging. Dit is het enige moment waarop je het zeker weet, en
    // het is het getal waarop de taxatietool zichzelf ijkt: zonder verkoopprijzen blijft
    // die rekenen met een aanname in plaats van met wat er bij JG in het echt gebeurt.
    //
    // Overslaan mag. Weet je het bedrag nu niet, dan gaat de auto gewoon op verkocht en
    // staat hij op het Prijsgeheugen in het rijtje "waarvoor zijn deze weggegaan?".
    // Liever een gat dan de vraagprijs die stilzwijgend als verkoopprijs wordt geboekt —
    // dan meet je je eigen aanname en denk je dat je nooit zakt.
    let verkoopprijs = 0;
    if (status === "verkocht") {
      const ingevuld = await vraagTekst({
        titel: "Voor welk bedrag is hij weggegaan?",
        tekst:
          "Alleen de auto zelf — zonder garantie, extra's of afleverkosten. Hiermee leert de taxatietool wat jouw auto's in het echt opbrengen.\n\nWeet je het nu niet? Klik Annuleren; je kunt het later invullen bij Inkoop & Taxatie → Prijsgeheugen.",
        plaats: auto?.prijs ? String(auto.prijs) : "0",
        beginwaarde: auto?.prijs ? String(auto.prijs) : "",
        bevestig: "Vastleggen",
      });
      verkoopprijs = ingevuld ? parseInt(ingevuld.replace(/\D/g, "")) || 0 : 0;
    }

    setStatusBezig(id);
    try {
      await fetch(`/api/admin/autos/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(verkoopprijs > 0 ? { status, verkoopprijs } : { status }),
      });
      refresh();
    } finally {
      setStatusBezig(null);
    }
  };

  // Uit de etalage halen of terugzetten. Geen "weet je het zeker?": één klik erheen,
  // dezelfde klik terug, en de rij laat meteen zien hoe hij er nu bij staat.
  const zetVerborgen = async (id: number, verborgen: boolean) => {
    setStatusBezig(id);
    try {
      await fetch(`/api/admin/autos/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ verborgen }),
      });
      refresh();
    } finally {
      setStatusBezig(null);
    }
  };

  // Streepjes tellen niet mee: een kenteken wordt met en zonder getypt.
  const term = zoek.trim().toLowerCase().replace(/-/g, "");
  const gefilterd = autos.filter(
    (a) =>
      (!merk || a.merk === merk) &&
      (!brandstof || a.brandstof === brandstof) &&
      (!maxPrijs || a.prijs <= Number(maxPrijs)) &&
      (!status || statusVan(a) === status) &&
      `${a.merk} ${a.model} ${a.bouwjaar} ${a.brandstof} ${a.kenteken ?? ""} ${a.vin ?? ""}`.toLowerCase().replace(/-/g, "").includes(term)
  );
  const filterAan = !!(term || merk || brandstof || maxPrijs || status);
  const keuzes = (veld: "merk" | "brandstof", leeg: string) => [
    { value: "", label: leeg },
    ...[...new Set(autos.map((a) => a[veld]))].filter(Boolean).sort().map((v) => ({ value: v, label: v })),
  ];
  const wisFilters = () => { setZoek(""); setMerk(""); setBrandstof(""); setMaxPrijs(""); setStatus(""); };

  const gesorteerd = [...gefilterd].sort((a, b) => {
    const richting = oplopend ? 1 : -1;
    switch (sorteer) {
      case "auto":     return richting * `${a.merk} ${a.model}`.localeCompare(`${b.merk} ${b.model}`);
      case "bouwjaar": return richting * (a.bouwjaar - b.bouwjaar);
      case "km":       return richting * (a.km - b.km);
      case "prijs":    return richting * (a.prijs - b.prijs);
      case "standtijd": {
        const da = standtijdDagen(a);
        const db = standtijdDagen(b);
        // Onbekende standtijd zakt altijd naar beneden — een auto zonder
        // toevoegdatum is niet "de nieuwste", die weten we simpelweg niet.
        if (da === null && db === null) return 0;
        if (da === null) return 1;
        if (db === null) return -1;
        return richting * (da - db);
      }
    }
  });

  const lijst = compact ? gesorteerd.slice(0, 8) : gesorteerd;

  const sorteerOp = (veld: SorteerVeld) => {
    if (sorteer === veld) setOplopend((o) => !o);
    else { setSorteer(veld); setOplopend(false); }
  };

  return (
    <div style={{ backgroundColor: "#ffffff", border: "1px solid rgba(0,19,55,0.07)", borderRadius: "var(--radius-card)", boxShadow: "0 1px 2px rgba(0,19,55,0.04), 0 8px 24px -16px rgba(0,19,55,0.18)", overflow: compact ? "hidden" : undefined }}>
      {/* Zoeken + filteren — op het dashboard overbodig, daar is het een overzicht */}
      <div
        className={`px-4 py-3 flex-col md:flex-row md:items-center gap-3 ${compact ? "hidden" : "flex"}`}
        style={{ borderBottom: "1px solid rgba(0,19,55,0.07)" }}
      >
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <Search size={13} style={{ color: "rgba(0,19,55,0.62)", flexShrink: 0 }} />
          <input
            value={zoek}
            onChange={(e) => setZoek(e.target.value)}
            placeholder="Zoek op merk, model, jaar, kenteken of VIN..."
            className="flex-1 min-w-0 text-sm outline-none bg-transparent"
            style={{ color: "#001337", fontFamily: "var(--font-inter)" }}
          />
        </div>
        <span className="text-[11px] font-semibold flex-shrink-0" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
          {gefilterd.length} van {autos.length}
        </span>
      </div>
      {!compact && (
        <div className="grid grid-cols-2 md:flex md:flex-wrap items-center gap-2 px-4 py-3" style={{ borderBottom: "1px solid rgba(0,19,55,0.07)" }}>
          <div className="md:w-[170px]"><Dropdown value={merk} onChange={setMerk} options={keuzes("merk", "Elk merk")} className="px-3 py-2" /></div>
          <div className="md:w-[170px]"><Dropdown value={brandstof} onChange={setBrandstof} options={keuzes("brandstof", "Elke brandstof")} className="px-3 py-2" /></div>
          <div className="md:w-[150px]">
            <Dropdown
              value={maxPrijs}
              onChange={setMaxPrijs}
              options={[{ value: "", label: "Elke prijs" }, ...[5000, 10000, 15000, 20000, 30000].map((p) => ({ value: String(p), label: `Tot €${p.toLocaleString("nl-NL")}` }))]}
              className="px-3 py-2"
            />
          </div>
          {toon === "voorraad" && (
            <div className="md:w-[160px]">
              <Dropdown value={status} onChange={setStatus} options={[{ value: "", label: "Elke status" }, { value: "beschikbaar", label: "Beschikbaar" }, { value: "gereserveerd", label: "Gereserveerd" }]} className="px-3 py-2" />
            </div>
          )}
          {filterAan && (
            <button type="button" onClick={wisFilters} className="px-3 py-2 text-sm font-semibold" style={{ color: "#1d4ed8" }}>Wis filters</button>
          )}
          <button type="button" onClick={() => setKaarten((k) => !k)} className="px-4 py-2 text-sm font-semibold md:ml-auto" style={{ backgroundColor: "#e8eef9", color: "#001337" }}>
            {kaarten ? "Toon lijst" : "Toon kaarten"}
          </button>
        </div>
      )}

      {/* Kolomkoppen — alleen op desktop, mobiel wordt het een lijst.
          De datakolommen (jaar t/m status) zijn gecentreerd en zitten in het midden:
          na de auto-naam duwt een flex-spacer het datablok naar het midden, de acties
          blijven rechts. */}
      <div
        className={`hidden ${kaarten ? "" : "md:flex"} items-center gap-3 px-4 py-2`}
        style={{ borderBottom: "1px solid rgba(0,19,55,0.07)", backgroundColor: "#fafbfc" }}
      >
        <div style={{ width: 48, ...VAST }} />
        <div style={{ width: 220, ...VAST }}><SorteerKop veld="auto" label="Auto" actief={sorteer === "auto"} oplopend={oplopend} onClick={sorteerOp} /></div>
        <div className="flex-1" />
        <div style={{ width: 64, ...VAST }} className="flex justify-center"><SorteerKop veld="bouwjaar" label="Jaar" actief={sorteer === "bouwjaar"} oplopend={oplopend} midden onClick={sorteerOp} /></div>
        <div style={{ width: 90, ...VAST }} className="flex justify-center"><SorteerKop veld="km" label="Km" actief={sorteer === "km"} oplopend={oplopend} midden onClick={sorteerOp} /></div>
        <div style={{ width: 84, ...VAST }} className="flex justify-center"><SorteerKop veld="standtijd" label="Standtijd" actief={sorteer === "standtijd"} oplopend={oplopend} midden onClick={sorteerOp} /></div>
        <div style={{ width: 100, ...VAST }} className="flex justify-center"><SorteerKop veld="prijs" label="Prijs" actief={sorteer === "prijs"} oplopend={oplopend} midden onClick={sorteerOp} /></div>
        <div style={{ width: STATUS_BREEDTE, ...VAST }} className="flex justify-center">
          <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>Status</p>
        </div>
        <div className="flex-1" />
        {!alleenLezen && <div style={{ width: ACTIE_BREEDTE, ...VAST }} />}
      </div>

      {/* Rijen */}
      {lijst.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16">
          <Car size={32} style={{ color: "rgba(0,19,55,0.1)" }} />
          <p className="text-sm font-bold mt-3" style={{ fontFamily: "var(--font-playfair)", color: "#001337" }}>
            {autos.length === 0 ? "Nog geen auto's" : "Geen auto's gevonden"}
          </p>
          {filterAan && (
            <p className="text-[11px] mt-1" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
              Pas de filters aan of wis ze
            </p>
          )}
        </div>
      ) : kaarten ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3 p-3">
          {lijst.map((a) => (
            <Link key={a.id} href={`/admin/auto-bewerken/${a.id}`} className="p-2 transition-colors hover:bg-[#edf2fb]" style={{ border: "1px solid rgba(0,19,55,0.08)", borderRadius: "var(--radius-card)", color: "#001337" }}>
              <div className="relative overflow-hidden" style={{ aspectRatio: "16 / 10", borderRadius: 12, backgroundColor: "#001337" }}>
                <Duimnagel src={a.fotos?.[0]} sizes="(max-width: 640px) 100vw, 320px" />
                <span className="absolute left-2 top-2 px-2.5 py-1 text-xs font-semibold" style={{ borderRadius: 999, backgroundColor: STATUS_STIJL[statusVan(a)].bg, color: STATUS_STIJL[statusVan(a)].color }}>
                  {a.verborgen ? "Verborgen" : STATUS_STIJL[statusVan(a)].label}
                </span>
              </div>
              <div className="px-1.5 pt-2.5 pb-1">
                <p className="text-[15px] font-semibold truncate">{a.merk} {a.model}</p>
                <p className="text-[13px] truncate" style={{ color: "rgba(0,19,55,0.62)" }}>{a.bouwjaar}, {a.km.toLocaleString("nl-NL")} km, {a.brandstof}</p>
                <p className="flex items-baseline justify-between mt-2">
                  <span className="text-[17px] font-semibold">{prijsTekst(a.prijs, a.prijsExclBtw)}</span>
                  <span className="text-[13px]" style={{ color: "rgba(0,19,55,0.62)" }}>{standtijdDagen(a) ?? "?"} dagen</span>
                </p>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        lijst.map((auto) => {
          const st = statusVan(auto);
          const dagen = standtijdDagen(auto);
          const lang = dagen != null && dagen >= 90;
          return (
            <div
              key={auto.id}
              className="flex flex-col md:flex-row md:items-center gap-2 md:gap-3 px-4 py-2.5 transition-all hover:bg-slate-50 last:rounded-b-[18px]"
              style={{ borderBottom: "1px solid rgba(0,19,55,0.05)" }}
            >
              {/* Foto + naam. Op desktop lost md:contents de wrapper op zodat foto en
                  naam directe flex-kinderen van de rij worden — gelijk aan de koprij. */}
              <div className="flex items-center gap-3 md:contents">
                <div
                  className="relative flex-shrink-0 overflow-hidden"
                  style={{ width: 48, height: 34, backgroundColor: "#001337", borderRadius: 6, opacity: auto.verborgen ? 0.4 : 1, ...VAST }}
                >
                  <Duimnagel src={auto.fotos?.[0]} />
                </div>

                {/* Naam — platte tekst; bewerken loopt via de knop rechts. Vaste breedte
                    op desktop (gelijk aan de kop), zodat de datakolommen erna netjes
                    uitlijnen. */}
                <div className="flex-1 min-w-0 md:flex-none md:w-[220px]">
                  <p className="text-sm font-bold flex items-center gap-2 min-w-0" style={{ color: "#001337", fontFamily: "var(--font-playfair)" }}>
                    <span className="truncate" style={{ opacity: auto.verborgen ? 0.45 : 1 }}>
                      {auto.merk} {auto.model}
                    </span>
                    {/* Zonder dit label ziet een verborgen auto er precies zo uit als de rest,
                        en vraag je je over een week af waarom hij niet op de site staat. */}
                    {auto.verborgen && (
                      <span
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider flex-shrink-0"
                        style={{ backgroundColor: "rgba(0,19,55,0.07)", color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}
                      >
                        <EyeOff size={9} /> Verborgen
                      </span>
                    )}
                  </p>
                  <p className="md:hidden text-[11px]" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                    {auto.bouwjaar} · {auto.km.toLocaleString("nl-NL")} km · {auto.brandstof}
                  </p>
                  {/* Kenteken + VIN: intern kenmerk, staat hier zodat je hem kunt overnemen
                      zonder de auto te openen. Verschijnt alleen als hij is ingevuld. */}
                  {(auto.kenteken || auto.vin) && (
                    <p
                      className="text-[10px] truncate select-text"
                      style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)", letterSpacing: "0.03em" }}
                      title={[auto.kenteken, auto.vin].filter(Boolean).join(" · ")}
                    >
                      {[auto.kenteken, auto.vin].filter(Boolean).join(" · ")}
                    </p>
                  )}
                </div>
              </div>

              {/* Spacer duwt het datablok naar het midden (desktop). */}
              <div className="hidden md:block flex-1" />

              {/* Kolommen — desktop, gecentreerd en op dezelfde breedtes als de kop */}
              <p className="hidden md:block text-xs text-center" style={{ width: 64, ...VAST, color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                {auto.bouwjaar}
              </p>
              <p className="hidden md:block text-xs text-center" style={{ width: 90, ...VAST, color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                {auto.km.toLocaleString("nl-NL")}
              </p>
              <p
                className="hidden md:block text-xs font-semibold text-center"
                style={{ width: 84, ...VAST, color: lang ? "#b45309" : "rgba(0,19,55,0.55)", fontFamily: "var(--font-inter)" }}
              >
                {dagen != null ? `${dagen} dgn` : "—"}
              </p>

              {/* Prijs — bij een bedrijfswagen het bedrag zonder btw, net als op de website,
                  zodat je hier hetzelfde getal leest als wat de klant ziet. */}
              <p className="hidden md:block text-sm font-bold text-center" style={{ width: 100, ...VAST, color: "#001337", fontFamily: "var(--font-playfair)" }}>
                {prijsTekst(auto.prijs, auto.prijsExclBtw)}
              </p>

              {/* Status — klikbaar: dit is de handeling die het vaakst nodig is */}
              <div style={{ width: STATUS_BREEDTE, ...VAST }} className="hidden md:flex items-center justify-center gap-1">
                {alleenLezen ? (
                  <span
                    className="inline-block px-2 py-1 text-[10px] font-semibold uppercase tracking-wide"
                    style={{ fontFamily: "var(--font-inter)", backgroundColor: STATUS_STIJL[st].bg, color: STATUS_STIJL[st].color }}
                  >
                    {STATUS_STIJL[st].label}
                  </span>
                ) : (
                  (["beschikbaar", "gereserveerd", "verkocht"] as const).map((s) => {
                    const actief = st === s;
                    return (
                      <button
                        key={s}
                        onClick={() => !actief && zetStatus(auto.id, s)}
                        disabled={statusBezig === auto.id}
                        title={`Markeer als ${STATUS_STIJL[s].label}`}
                        className="px-2 py-1 text-[9px] font-bold uppercase tracking-wide transition-all hover:opacity-80 disabled:opacity-40"
                        style={{
                          fontFamily: "var(--font-inter)",
                          backgroundColor: actief ? STATUS_STIJL[s].bg : "transparent",
                          color: actief ? STATUS_STIJL[s].color : "rgba(0,19,55,0.3)",
                          border: `1px solid ${actief ? STATUS_STIJL[s].color : "rgba(0,19,55,0.12)"}`,
                          cursor: actief ? "default" : "pointer",
                        }}
                      >
                        {STATUS_KORT[s]}
                      </button>
                    );
                  })
                )}
              </div>

              {/* Mobiel: prijs + status op één regel */}
              <div className="md:hidden flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold" style={{ color: "#001337", fontFamily: "var(--font-playfair)" }}>
                  {prijsTekst(auto.prijs, auto.prijsExclBtw)}
                </span>
                {alleenLezen ? (
                  <span
                    className="px-1.5 py-0.5 text-[9px] font-semibold uppercase"
                    style={{ backgroundColor: STATUS_STIJL[st].bg, color: STATUS_STIJL[st].color, fontFamily: "var(--font-inter)" }}
                  >
                    {STATUS_STIJL[st].label}
                  </span>
                ) : (
                  (["beschikbaar", "gereserveerd", "verkocht"] as const).map((s) => {
                    const actief = st === s;
                    return (
                      <button
                        key={s}
                        onClick={() => !actief && zetStatus(auto.id, s)}
                        disabled={statusBezig === auto.id}
                        className="px-2 py-1 text-[9px] font-bold uppercase transition-all disabled:opacity-40"
                        style={{
                          fontFamily: "var(--font-inter)",
                          backgroundColor: actief ? STATUS_STIJL[s].bg : "transparent",
                          color: actief ? STATUS_STIJL[s].color : "rgba(0,19,55,0.3)",
                          border: `1px solid ${actief ? STATUS_STIJL[s].color : "rgba(0,19,55,0.12)"}`,
                        }}
                      >
                        {STATUS_KORT[s]}
                      </button>
                    );
                  })
                )}
              </div>

              {/* Spacer tussen status en acties (desktop), zodat de acties rechts blijven. */}
              <div className="hidden md:block flex-1" />

              {/* Acties — icoonknoppen: verbergen, bewerken (potlood), verwijderen (prullenbak).
                  Vaste breedte op desktop, gelijk aan ACTIE_BREEDTE in de kop. */}
              {!alleenLezen && (
                <div className="flex items-center gap-1.5 flex-wrap w-full md:w-[140px] md:flex-none md:flex-nowrap md:justify-end">
                  {/* Uit de etalage halen. De auto blijft hier gewoon staan met al zijn
                      gegevens; alleen de website slaat hem over. */}
                  <button
                    type="button"
                    onClick={() => zetVerborgen(auto.id, !auto.verborgen)}
                    disabled={statusBezig === auto.id}
                    title={
                      auto.verborgen
                        ? "Verborgen — klik om hem weer op de website te zetten"
                        : "Staat op de website — klik om hem te verbergen"
                    }
                    aria-label={auto.verborgen ? "Weer op de website zetten" : "Verbergen van de website"}
                    className="inline-flex items-center justify-center transition-all hover:-translate-y-0.5 disabled:opacity-40"
                    style={{
                      width: 38,
                      height: 38,
                      border: `1px solid ${auto.verborgen ? "rgba(0,19,55,0.3)" : "rgba(0,19,55,0.15)"}`,
                      backgroundColor: auto.verborgen ? "rgba(0,19,55,0.06)" : "#ffffff",
                      color: auto.verborgen ? "#001337" : "rgba(0,19,55,0.45)",
                    }}
                  >
                    {auto.verborgen ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                  <Link
                    href={`/admin/auto-bewerken/${auto.id}`}
                    aria-label="Bewerken"
                    title="Bewerken"
                    className="inline-flex items-center justify-center transition-all hover:-translate-y-0.5"
                    style={{ width: 38, height: 38, backgroundColor: "#001337", color: "#ffffff", borderRadius: "var(--radius-control)" }}
                  >
                    <Pencil size={15} />
                  </Link>
                  <DeleteButton id={auto.id} naam={`${auto.merk} ${auto.model}`} />
                </div>
              )}
            </div>
          );
        })
      )}

      {compact && (
        <p className="px-4 py-2.5 text-[11px] text-center" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
          {gesorteerd.length > lijst.length
            ? `Nog ${gesorteerd.length - lijst.length} auto's — aanpassen doe je in de Auto Voorraad tab`
            : "Aanpassen doe je in de Auto Voorraad tab"}
        </p>
      )}
    </div>
  );
}

// ── Kaartje met kop ─────────────────────────────────────────────
function Paneel({
  titel,
  icon: Icon,
  actie,
  children,
}: {
  titel: string;
  icon: React.ComponentType<IconProps>;
  actie?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div style={{ backgroundColor: "#ffffff", border: "1px solid rgba(0,19,55,0.07)", borderRadius: "var(--radius-card)", boxShadow: "0 1px 2px rgba(0,19,55,0.04), 0 8px 24px -16px rgba(0,19,55,0.18)", overflow: "hidden" }}>
      <div className="px-5 py-4 flex items-center gap-2.5" style={{ borderBottom: "1px solid rgba(0,19,55,0.07)" }}>
        <div className="flex items-center justify-center" style={{ width: 28, height: 28, backgroundColor: "rgba(0,19,55,0.06)", borderRadius: 7 }}>
          <Icon size={14} style={{ color: "#001337" }} />
        </div>
        <h2 className="text-sm font-bold" style={{ fontFamily: "var(--font-playfair)", color: "#001337" }}>{titel}</h2>
        {actie && <div className="ml-auto">{actie}</div>}
      </div>
      {children}
    </div>
  );
}

// ── Snelle acties ───────────────────────────────────────────────
function SnelleActies({ onTab }: { onTab: (t: Tab) => void }) {
  const knoppen: { label: string; icon: React.ComponentType<IconProps>; actie: () => void; href?: string }[] = [
    { label: "Nieuwe auto", icon: Plus, actie: () => {}, href: "/admin/auto-toevoegen" },
    { label: "Nieuwe factuur", icon: FileText, actie: () => onTab("facturen") },
    { label: "Nieuwe taxatie", icon: TrendingDown, actie: () => onTab("inkoop") },
    { label: "Nieuwe klant", icon: Users, actie: () => onTab("klanten") },
    { label: "Nieuwe notitie", icon: StickyNote, actie: () => onTab("afspraken") },
    { label: "Winst per auto", icon: Calculator, actie: () => onTab("calculator") },
  ];

  const stijl = {
    backgroundColor: "#ffffff",
    border: "1px solid rgba(0,19,55,0.07)",
    borderRadius: "var(--radius-control)",
    boxShadow: "0 1px 2px rgba(0,19,55,0.04), 0 8px 24px -16px rgba(0,19,55,0.18)",
    fontFamily: "var(--font-inter)",
    color: "#001337",
  };

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
      {knoppen.map(({ label, icon: Icon, actie, href }) =>
        href ? (
          <Link
            key={label}
            href={href}
            className="flex items-center gap-2.5 px-4 py-3 text-xs font-semibold transition-all duration-200 hover:-translate-y-0.5"
            style={stijl}
          >
            <Icon size={14} style={{ color: "#1d4ed8" }} />
            {label}
          </Link>
        ) : (
          <button
            key={label}
            onClick={actie}
            className="flex items-center gap-2.5 px-4 py-3 text-xs font-semibold text-left transition-all duration-200 hover:-translate-y-0.5"
            style={stijl}
          >
            <Icon size={14} style={{ color: "#1d4ed8" }} />
            {label}
          </button>
        )
      )}
    </div>
  );
}

// ── Omzet & marge deze maand ────────────────────────────────────
type Stats = {
  verkochtDezeMaand: number;
  omzetDezeMaand: number;
  omzetPerMaand: Record<string, number>;
  verkopenPerMaand: Record<string, number>;
  gemStandtijdVoorraad: number | null;
  gemStandtijdVerkocht: number | null;
};

// Eén regel in het maandoverzicht. Delta = verschil met vorige maand in procenten.
function MaandRegel({ label, waarde, delta }: { label: string; waarde: string; delta: number | null }) {
  return (
    <div className="flex items-baseline justify-between py-2.5" style={{ borderBottom: "1px solid rgba(0,19,55,0.05)" }}>
      <p className="text-xs" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>{label}</p>
      <div className="flex items-baseline gap-2">
        <p className="text-base font-bold" style={{ color: "#001337", fontFamily: "var(--font-playfair)" }}>{waarde}</p>
        {delta != null && (
          <span
            className="text-[10px] font-semibold px-1.5 py-0.5"
            style={{
              fontFamily: "var(--font-inter)",
              backgroundColor: delta >= 0 ? "#dcfce7" : "#fee2e2",
              color: delta >= 0 ? "#15803d" : "#b91c1c",
            }}
          >
            {delta >= 0 ? "+" : ""}{delta}%
          </span>
        )}
      </div>
    </div>
  );
}

function MaandWidget() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [dossiers, setDossiers] = useState<Dossier[]>([]);

  useEffect(() => {
    fetch("/api/admin/statistieken").then((r) => (r.ok ? r.json() : null)).then(setStats).catch(() => {});
    fetch("/api/admin/dossiers").then((r) => (r.ok ? r.json() : [])).then(setDossiers).catch(() => {});
  }, []);

  // Zelfde marge-formule als de calculator: margeregeling vs. 21% BTW.
  const winstVan = (d: Dossier): number => {
    const kostprijs = d.inkoop + d.kosten.reduce((s, k) => s + (parseFloat(k.bedrag) || 0), 0);
    if (d.verkoopprijs <= 0) return 0;
    if (d.btw_type === "marge") {
      const m = d.verkoopprijs - kostprijs;
      return m > 0 ? Math.round((m - (m * 21) / 121) * 100) / 100 : m;
    }
    return Math.round((Math.round((d.verkoopprijs / 1.21) * 100) / 100 - kostprijs) * 100) / 100;
  };

  const nu = new Date();
  const maandKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  const vorige = new Date(nu.getFullYear(), nu.getMonth() - 1, 1);

  const omzetVorig = stats?.omzetPerMaand?.[maandKey(vorige)] ?? 0;
  const verkochtVorig = stats?.verkopenPerMaand?.[maandKey(vorige)] ?? 0;
  const omzet = stats?.omzetDezeMaand ?? 0;
  const aantal = stats?.verkochtDezeMaand ?? 0;

  const totaleMarge = dossiers.reduce((s, d) => s + winstVan(d), 0);
  const gemMarge = dossiers.length ? Math.round(totaleMarge / dossiers.length) : 0;

  const euro = (n: number) => `€${Math.round(n).toLocaleString("nl-NL")}`;

  // Verschil t.o.v. vorige maand, als percentage. Null als vorige maand leeg was.
  const verschil = (nieuw: number, oud: number): number | null =>
    oud > 0 ? Math.round(((nieuw - oud) / oud) * 100) : null;

  const omzetVerschil = verschil(omzet, omzetVorig);
  const aantalVerschil = verschil(aantal, verkochtVorig);

  const maandNaam = nu.toLocaleDateString("nl-NL", { month: "long" });

  return (
    <Paneel titel={`Deze maand — ${maandNaam}`} icon={TrendingUp}>
      <div className="px-5 py-2">
        <MaandRegel label="Omzet (betaalde facturen)" waarde={euro(omzet)} delta={omzetVerschil} />
        <MaandRegel label="Auto's verkocht" waarde={String(aantal)} delta={aantalVerschil} />
        <MaandRegel
          label="Gem. standtijd voorraad"
          waarde={stats?.gemStandtijdVoorraad != null ? `${stats.gemStandtijdVoorraad} dgn` : "—"}
          delta={null}
        />
        <MaandRegel
          label={`Gem. marge (${dossiers.length} dossier${dossiers.length === 1 ? "" : "s"})`}
          waarde={dossiers.length ? euro(gemMarge) : "—"}
          delta={null}
        />
      </div>
      {!stats && (
        <p className="px-5 pb-4 text-[11px]" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
          Cijfers laden...
        </p>
      )}
    </Paneel>
  );
}

// ── Meldingen ───────────────────────────────────────────────────
type Melding = {
  id: string;
  soort: "afspraak" | "auto" | "cosignatie" | "factuur" | "kwartaal";
  titel: string;
  detail: string;
  urgent: boolean;
  tab: string;
};

const MELDING_ICOON: Record<Melding["soort"], React.ComponentType<IconProps>> = {
  afspraak: Calendar,
  auto: Car,
  cosignatie: Handshake,
  factuur: FileText,
  // Kwartaal afgesloten → zip voor de boekhouder downloaden.
  kwartaal: Wallet,
};

/** Belletje rechtsboven in de hub. Toont afspraken die eraan komen, auto's die
 *  aandacht vragen, nieuwe cosignaties en openstaande facturen. */
function MeldingenBel({ onGaNaar }: { onGaNaar: (tab: Tab) => void }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<{ totaal: number; urgent: number; meldingen: Melding[] } | null>(null);
  const paneel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const laad = () =>
      fetch("/api/admin/meldingen")
        .then((r) => (r.ok ? r.json() : null))
        .then(setData)
        .catch(() => {});
    laad();
    // Elke 2 minuten bijwerken — vaker heeft geen zin voor afspraken en facturen.
    const t = setInterval(laad, 120_000);
    return () => clearInterval(t);
  }, []);

  // Klik buiten het paneel sluit het.
  useEffect(() => {
    if (!open) return;
    const sluit = (e: MouseEvent) => {
      if (paneel.current && !paneel.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", sluit);
    return () => document.removeEventListener("mousedown", sluit);
  }, [open]);

  const aantal = data?.totaal ?? 0;
  const urgent = data?.urgent ?? 0;

  return (
    <div className="relative" ref={paneel}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={`Meldingen${aantal > 0 ? ` (${aantal})` : ""}`}
        className="relative flex items-center justify-center transition-all hover:opacity-80"
        style={{
          width: 44,
          height: 44,
          borderRadius: 999,
          backgroundColor: "#ffffff",
        }}
      >
        <Bell size={18} style={{ color: "#001337" }} />
        {aantal > 0 && (
          <span
            className="absolute flex items-center justify-center text-[10px] font-bold"
            style={{
              top: -7,
              right: -7,
              minWidth: 19,
              height: 19,
              padding: "0 5px",
              borderRadius: 99,
              backgroundColor: urgent > 0 ? "#dc2626" : "#b45309",
              color: "#ffffff",
              fontFamily: "var(--font-inter)",
              border: "2px solid #ffffff",
            }}
          >
            {aantal > 99 ? "99+" : aantal}
          </span>
        )}
      </button>

      {/* Op een telefoon een laag over het scherm, zodat een tik ernaast sluit en het
          duidelijk is dat je in de meldingen zit. Op een groot scherm niet nodig: daar is
          het een uitklapper naast de bel. */}
      {open && (
        <div
          className="fixed inset-0 z-40 md:hidden"
          style={{ backgroundColor: "rgba(0,19,55,0.35)" }}
          onMouseDown={() => setOpen(false)}
        />
      )}

      {open && (
        <div
          className="fixed md:absolute left-3 right-3 md:left-auto md:right-0 md:w-[420px] top-[86px] md:top-[46px] z-50 flex flex-col overflow-hidden"
          style={{
            // Op de telefoon VAST aan het scherm en niet aan de bel. De bel staat in een
            // balk die zelf scrolt (overflow-y-auto), en zo'n container knipt ook aan de
            // zijkant af — daardoor viel de helft van het paneel buiten beeld. Daar bepalen
            // left-3 en right-3 de breedte, en dat gaat goed.
            //
            // Op een groot scherm hing het paneel aan de bel, en die bel is 38 pixels
            // breed. Met een automatische breedte krimpt een zwevend paneel tot de smalst
            // mogelijke tekst, en dan breekt "Factuur JGM-2026-009" over drie regels. Daarom
            // staat de breedte daar vast (md:w-[420px] in de klassen hierboven, niet hier —
            // een breedte in deze stijlregels zou de telefoonvariant kapotmaken, omdat een
            // vaste breedte wint van left en right).
            //
            // De maximumbreedte overschrijft bovendien de globale `* { max-width: 100% }`
            // uit globals.css, die het paneel anders alsnog inperkt tot die 38 pixels.
            maxWidth: "calc(100vw - 24px)",
            maxHeight: "min(72vh, 560px)",
            backgroundColor: "#ffffff",
            border: "1px solid rgba(0,19,55,0.12)",
            borderRadius: 12,
            boxShadow: "0 18px 44px rgba(0,19,55,0.28)",
          }}
        >
          {/* Kop */}
          <div
            className="px-4 py-3 flex items-center gap-2.5 flex-shrink-0"
            style={{ borderBottom: "1px solid rgba(0,19,55,0.08)", backgroundColor: "rgba(0,19,55,0.02)" }}
          >
            <Bell size={15} style={{ color: "#001337", flexShrink: 0 }} />
            <p className="text-sm font-bold" style={{ color: "#001337", fontFamily: "var(--font-playfair)" }}>
              Meldingen
            </p>
            {aantal > 0 && (
              <span
                className="ml-auto inline-flex items-center px-2 py-0.5 text-[10px] font-bold whitespace-nowrap"
                style={{
                  backgroundColor: urgent > 0 ? "#fee2e2" : "rgba(0,19,55,0.06)",
                  color: urgent > 0 ? "#b91c1c" : "rgba(0,19,55,0.5)",
                  fontFamily: "var(--font-inter)",
                  borderRadius: 99,
                }}
              >
                {urgent > 0 ? `${urgent} urgent` : `${aantal} open`}
              </span>
            )}
          </div>

          {/* Lijst — scrollt binnen de popup, niet het hele venster */}
          <div className="overflow-y-auto" style={{ flex: 1 }}>
            {!data ? (
              <div className="flex items-center justify-center gap-2 py-8">
                <span
                  className="inline-block rounded-full animate-spin"
                  style={{ width: 15, height: 15, border: "2px solid rgba(0,19,55,0.12)", borderTopColor: "#001337" }}
                />
                <span className="text-[11px]" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                  Laden…
                </span>
              </div>
            ) : aantal === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 px-6">
                <CheckCircle2 size={30} style={{ color: "#86efac" }} />
                <p className="text-sm font-bold mt-3" style={{ color: "#001337", fontFamily: "var(--font-playfair)" }}>
                  Niets te doen
                </p>
                <p className="text-[11px] mt-1 text-center max-w-[260px]" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)", lineHeight: 1.6 }}>
                  Geen afspraken vandaag of morgen, geen openstaande facturen of nieuwe aanvragen.
                </p>
              </div>
            ) : (
              data.meldingen.map((m) => {
                const Icon = MELDING_ICOON[m.soort];
                return (
                  <button
                    key={m.id}
                    onClick={() => { onGaNaar(m.tab as Tab); setOpen(false); }}
                    className="group relative w-full flex items-start gap-3 pl-4 pr-3 py-3.5 md:py-3 text-left transition-all hover:bg-slate-50 active:bg-slate-100"
                    style={{ borderBottom: "1px solid rgba(0,19,55,0.05)" }}
                  >
                    {/* Rode accentbalk maakt urgente meldingen meteen herkenbaar */}
                    {m.urgent && (
                      <span className="absolute left-0 top-0 bottom-0" style={{ width: 3, backgroundColor: "#dc2626" }} />
                    )}
                    <div
                      className="flex items-center justify-center flex-shrink-0 mt-0.5"
                      style={{
                        width: 30,
                        height: 30,
                        backgroundColor: m.urgent ? "#fee2e2" : "rgba(0,19,55,0.05)",
                        borderRadius: 8,
                      }}
                    >
                      <Icon size={14} style={{ color: m.urgent ? "#b91c1c" : "rgba(0,19,55,0.5)" }} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p
                        className="text-[14px] md:text-[12.5px] font-bold"
                        style={{ color: "#001337", fontFamily: "var(--font-inter)", lineHeight: 1.35 }}
                      >
                        {m.titel}
                      </p>
                      {/* Geen afkapping meer op twee regels. Op een telefoon is de kolom
                          zo smal dat een melding daar al na een half zinnetje ophield —
                          precies de reden dat je niet kon zien wat er stond. Ze zijn kort
                          genoeg om helemaal te tonen. */}
                      <p
                        className="text-[12.5px] md:text-[11px] mt-1 md:mt-0.5"
                        style={{
                          color: "rgba(0,19,55,0.62)",
                          fontFamily: "var(--font-inter)",
                          lineHeight: 1.5,
                        }}
                      >
                        {m.detail}
                      </p>
                    </div>
                    <ChevronRight
                      size={15}
                      className="transition-transform group-hover:translate-x-0.5"
                      style={{ color: "rgba(0,19,55,0.62)", flexShrink: 0, marginTop: 8 }}
                    />
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Claude Code verbruik ────────────────────────────────────────
type ClaudeVerbruik = {
  valuta?: string;
  totaalUSD?: number;
  prognoseUSD?: number;
  perDag?: { datum: string; usd: number }[];
  perModel?: { model: string; usd: number }[];
  tokens?: { invoer: number; uitvoer: number; cache: number };
  periode?: { van: string; tot: string };
  error?: string;
  ontbrekendeSleutel?: boolean;
};

function ClaudeVerbruikWidget() {
  const [data, setData] = useState<ClaudeVerbruik | null>(null);
  const [laden, setLaden] = useState(true);

  useEffect(() => {
    fetch("/api/admin/claude-usage")
      .then((r) => r.json())
      .then(setData)
      .catch((e) => setData({ error: String(e) }))
      .finally(() => setLaden(false));
  }, []);

  const usd = (n: number) =>
    `$${n.toLocaleString("nl-NL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const kort = (n: number) =>
    n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1_000 ? `${Math.round(n / 1_000)}k` : String(n);

  const perDag = data?.perDag ?? [];
  const maxDag = Math.max(...perDag.map((d) => d.usd), 0.01);

  return (
    <Paneel titel="Claude Code verbruik" icon={Cpu}>
      <div className="p-5">
        {laden && (
          <p className="text-[11px]" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
            Verbruik laden...
          </p>
        )}

        {!laden && data?.ontbrekendeSleutel && (
          <div className="flex items-start gap-2.5 px-3 py-2.5" style={{ backgroundColor: "#fffbeb", border: "1px solid #fde68a" }}>
            <AlertTriangle size={13} style={{ color: "#b45309", flexShrink: 0, marginTop: 2 }} />
            <div>
              <p className="text-[11px] font-semibold" style={{ color: "#b45309", fontFamily: "var(--font-inter)" }}>
                Nog niet gekoppeld
              </p>
              <p className="text-[11px] mt-1" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)", lineHeight: 1.6 }}>
                Zet <code>ANTHROPIC_ADMIN_KEY</code> in de omgevingsvariabelen. Die maak je aan in de
                Anthropic Console onder Settings → Admin keys.
              </p>
            </div>
          </div>
        )}

        {!laden && data?.error && !data.ontbrekendeSleutel && (
          <p className="text-[11px]" style={{ color: "#b91c1c", fontFamily: "var(--font-inter)" }}>
            {data.error}
          </p>
        )}

        {!laden && data?.totaalUSD != null && (
          <>
            {/* Kerncijfer */}
            <div className="flex items-end justify-between mb-1">
              <div>
                <p className="text-[10px] uppercase tracking-wider mb-1" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                  Verbruikt deze maand
                </p>
                <p className="text-3xl font-bold leading-none" style={{ color: "#001337", fontFamily: "var(--font-playfair)" }}>
                  {usd(data.totaalUSD)}
                </p>
              </div>
              {data.prognoseUSD != null && data.prognoseUSD > 0 && (
                <div className="text-right">
                  <p className="text-[10px] uppercase tracking-wider mb-1" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                    Verwacht hele maand
                  </p>
                  <p className="text-base font-bold" style={{ color: "rgba(0,19,55,0.6)", fontFamily: "var(--font-playfair)" }}>
                    {usd(data.prognoseUSD)}
                  </p>
                </div>
              )}
            </div>

            {/* Verloop per dag — sequentiële blauwe balken */}
            {perDag.length > 0 && (
              <div className="mt-5">
                <p className="text-[10px] font-bold uppercase tracking-wider mb-2" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                  Per dag
                </p>
                <div className="flex items-end gap-[3px]" style={{ height: 56 }}>
                  {perDag.map((d) => (
                    <div
                      key={d.datum}
                      title={`${d.datum} — ${usd(d.usd)}`}
                      className="flex-1 transition-all hover:opacity-70"
                      style={{
                        height: `${Math.max((d.usd / maxDag) * 100, d.usd > 0 ? 4 : 1)}%`,
                        backgroundColor: d.usd > 0 ? "#1d4ed8" : "rgba(0,19,55,0.08)",
                        borderTopLeftRadius: 3,
                        borderTopRightRadius: 3,
                        minHeight: 2,
                      }}
                    />
                  ))}
                </div>
                <div className="flex justify-between mt-1.5">
                  <span className="text-[9px]" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                    {data.periode?.van}
                  </span>
                  <span className="text-[9px]" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                    {data.periode?.tot}
                  </span>
                </div>
              </div>
            )}

            {/* Tokens */}
            {data.tokens && (
              <div className="grid grid-cols-3 gap-2 mt-5">
                {[
                  { label: "Invoer", waarde: data.tokens.invoer },
                  { label: "Uitvoer", waarde: data.tokens.uitvoer },
                  { label: "Cache", waarde: data.tokens.cache },
                ].map((t) => (
                  <div key={t.label} className="px-3 py-2" style={{ backgroundColor: "#f8fafc" }}>
                    <p className="text-sm font-bold" style={{ color: "#001337", fontFamily: "var(--font-playfair)" }}>
                      {kort(t.waarde)}
                    </p>
                    <p className="text-[9px] uppercase tracking-wider" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                      {t.label}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {/* Per model */}
            {data.perModel && data.perModel.length > 0 && (
              <div className="mt-5">
                <p className="text-[10px] font-bold uppercase tracking-wider mb-2" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                  Per model
                </p>
                {data.perModel.slice(0, 5).map((m) => (
                  <div key={m.model} className="flex items-baseline justify-between gap-3 py-1" style={{ borderBottom: "1px solid rgba(0,19,55,0.05)" }}>
                    <p className="text-[11px] truncate" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                      {m.model}
                    </p>
                    <p className="text-[11px] font-semibold flex-shrink-0" style={{ color: "#001337", fontFamily: "var(--font-inter)" }}>
                      {usd(m.usd)}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <p className="text-[10px] mt-4" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)", lineHeight: 1.6 }}>
              Bedragen in USD, zoals Anthropic factureert. Je resterende tegoed is niet via de API
              op te vragen — dat staat alleen in de Console onder Billing.
            </p>
          </>
        )}
      </div>
    </Paneel>
  );
}

// ── Aandachtspunten ─────────────────────────────────────────────
function AandachtWidget({ beschikbaar }: { beschikbaar: Auto[] }) {
  const punten = verzamelAandachtspunten(beschikbaar);

  return (
    <Paneel
      titel="Vraagt aandacht"
      icon={AlertTriangle}
      actie={
        <span
          className="text-[11px] font-semibold px-2 py-0.5"
          style={{
            fontFamily: "var(--font-inter)",
            backgroundColor: punten.length ? "#fef3c7" : "#dcfce7",
            color: punten.length ? "#b45309" : "#15803d",
          }}
        >
          {punten.length}
        </span>
      }
    >
      {punten.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-10">
          <CheckCircle2 size={28} style={{ color: "#bbf7d0" }} />
          <p className="text-sm font-bold mt-3" style={{ fontFamily: "var(--font-playfair)", color: "#001337" }}>
            Alles op orde
          </p>
          <p className="text-[11px] mt-1" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
            Geen auto&apos;s die actie nodig hebben
          </p>
        </div>
      ) : (
        <div className="max-h-72 overflow-y-auto">
          {punten.map((p, i) => {
            const Icon = p.icon;
            return (
              <Link
                key={`${p.auto.id}-${i}`}
                href={`/admin/auto-bewerken/${p.auto.id}`}
                className="flex items-center gap-3 px-5 py-2.5 transition-all hover:bg-slate-50"
                style={{ borderBottom: "1px solid rgba(0,19,55,0.05)" }}
              >
                <Icon size={14} style={{ color: p.kleur, flexShrink: 0 }} />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold truncate" style={{ color: "#001337", fontFamily: "var(--font-inter)" }}>
                    {p.auto.merk} {p.auto.model}
                  </p>
                </div>
                <p className="text-[11px] font-semibold flex-shrink-0" style={{ color: p.kleur, fontFamily: "var(--font-inter)" }}>
                  {p.reden}
                </p>
              </Link>
            );
          })}
        </div>
      )}
    </Paneel>
  );
}


// Eén pagina, twee gescheiden lijsten. De schakelaar bovenaan bepaalt welke je
// ziet — voorraad en verkocht lopen nooit door elkaar heen.
function VoorraadContent({ autos, refresh }: { autos: Auto[]; refresh: () => void }) {
  const [toon, setToon] = useState<"voorraad" | "verkocht">("voorraad");

  const opVoorraad = autos.filter((a) => !a.verkocht);
  const verkocht = autos.filter((a) => a.verkocht);
  const gereserveerd = opVoorraad.filter((a) => a.gereserveerd);

  const subtitel =
    toon === "voorraad"
      ? gereserveerd.length > 0
        ? `${opVoorraad.length} op voorraad · waarvan ${gereserveerd.length} gereserveerd`
        : `${opVoorraad.length} op voorraad`
      : `${verkocht.length} verkocht · archief`;

  return (
    <div>
      <PageHeader
        title="Voorraad"
        subtitle={subtitel}
        action={
          <Link
            href="/admin/auto-toevoegen"
            className="md:hidden flex items-center gap-2 px-5 py-2.5 text-sm font-semibold transition-all duration-150 hover:-translate-y-0.5"
            style={{
              backgroundColor: "#001337",
              color: "#ffffff",
              fontFamily: "var(--font-inter)",
              borderRadius: "var(--radius-control, 10px)",
              boxShadow: "0 6px 16px -8px rgba(0,19,55,0.5)",
            }}
          >
            <Plus size={14} /> Nieuwe auto
          </Link>
        }
      />

      <div className="p-4 md:p-8">
        {/* Schakelaar tussen de twee lijsten */}
        <div className="flex items-center gap-1 mb-5">
          {([
            { key: "voorraad", label: "Op voorraad", aantal: opVoorraad.length, icon: Car },
            { key: "verkocht", label: "Verkocht", aantal: verkocht.length, icon: CheckCircle2 },
          ] as const).map((w) => {
            const actief = toon === w.key;
            const Icon = w.icon;
            return (
              <button
                key={w.key}
                onClick={() => setToon(w.key)}
                className="flex items-center gap-2 px-4 py-2.5 text-sm font-semibold transition-all hover:opacity-80"
                style={{
                  fontFamily: "var(--font-inter)",
                  backgroundColor: actief ? "#001337" : "#ffffff",
                  color: actief ? "#ffffff" : "rgba(0,19,55,0.5)",
                  border: `1px solid ${actief ? "#001337" : "rgba(0,19,55,0.12)"}`,
                }}
              >
                <Icon size={14} />
                {w.label}
                <span
                  className="px-1.5 py-0.5 text-[10px] font-bold"
                  style={{
                    backgroundColor: actief ? "rgba(255,255,255,0.18)" : "rgba(0,19,55,0.06)",
                    color: actief ? "#ffffff" : "rgba(0,19,55,0.5)",
                    borderRadius: 999,
                  }}
                >
                  {w.aantal}
                </span>
              </button>
            );
          })}
        </div>

        <VoorraadTabel autos={autos} refresh={refresh} toon={toon} />
      </div>
    </div>
  );
}

// ── Facturen ────────────────────────────────────────────────────
type FactuurRegel = { omschrijving: string; prijs: string };

type Factuur = {
  id: string;
  factuur_nr: string;
  datum: string;
  vervaldatum: string;
  klant_naam: string;
  klant_adres: string;
  klant_postcode: string;
  klant_stad: string;
  klant_email: string;
  klant_telefoon: string;
  auto_merk: string;
  auto_model: string;
  auto_bouwjaar: string;
  auto_kenteken: string;
  auto_km: string;
  auto_kleur: string;
  auto_vin: string;
  verkoopprijs: number;
  btw_type: string;
  betaalwijze: string;
  notitie: string;
  status: string;
  regels: string;
  factuurmail_verstuurd_op?: string;
  bedankmail_verstuurd_op?: string;
  reviewmail_verstuurd_op?: string;
};

const FACTUUR_STATUS: Record<string, { label: string; color: string; bg: string }> = {
  concept:   { label: "Concept",   color: "#92400e", bg: "#fef3c7" },
  verzonden: { label: "Verzonden", color: "#1d4ed8", bg: "#dbeafe" },
  betaald:   { label: "Betaald",   color: "#15803d", bg: "#dcfce7" },
};

// Toont een opgeslagen ISO-verzendmoment als "2 juni 2026, 14:30" (leeg = nog niet verstuurd)
const formatVerstuurd = (val?: string): string => {
  if (!val) return "";
  const d = new Date(val);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleString("nl-NL", {
    day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
};

type FactuurForm = {
  klant_naam: string; klant_adres: string; klant_postcode: string; klant_stad: string;
  klant_email: string; klant_telefoon: string;
  auto_merk: string; auto_model: string; auto_bouwjaar: string; auto_kenteken: string;
  auto_km: string; auto_kleur: string; auto_vin: string;
  verkoopprijs: string;
  btw_type: string; betaalwijze: string;
  datum: string; vervaldatum: string; notitie: string;
};

const LEEG_REGELS: FactuurRegel[] = [
  { omschrijving: "", prijs: "" },
  { omschrijving: "", prijs: "" },
  { omschrijving: "", prijs: "" },
];

const LEEG_FORM: FactuurForm = {
  klant_naam: "", klant_adres: "", klant_postcode: "", klant_stad: "",
  klant_email: "", klant_telefoon: "",
  auto_merk: "", auto_model: "", auto_bouwjaar: "", auto_kenteken: "",
  auto_km: "", auto_kleur: "", auto_vin: "",
  verkoopprijs: "",
  btw_type: "marge", betaalwijze: "bank",
  datum: new Date().toLocaleDateString("nl-NL"),
  vervaldatum: "", notitie: "",
};

function genereerFactuurHTML(
  f: Factuur,
  logoSrc: string,
  opts: { betaald?: boolean; stempel?: "origineel" | "kopie" } = {},
): string {
  const autoBasePrijs = Number(f.verkoopprijs);
  let extraRegels: FactuurRegel[] = [];
  try { extraRegels = JSON.parse(f.regels || "[]").filter((r: FactuurRegel) => r.omschrijving && Number(r.prijs) > 0); } catch { /* */ }

  const is21 = f.btw_type === "21";
  // Ingevoerde prijzen zijn incl. BTW. In de regeltabel staat het bedrag ex. BTW;
  // bij 21% reken je dat terug (prijs / 1,21), bij marge blijft het gelijk.
  const exBtw = (incl: number): number => (is21 ? Math.round((incl / 1.21) * 100) / 100 : incl);
  const fmtBedrag = (n: number): string =>
    n.toLocaleString("nl-NL", is21 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {});

  const subtotaalExAuto = exBtw(autoBasePrijs);
  const brutoTotaal = autoBasePrijs + extraRegels.reduce((s, r) => s + Number(r.prijs), 0);
  const subtotaal = subtotaalExAuto + extraRegels.reduce((s, r) => s + exBtw(Number(r.prijs)), 0);
  const btwBedrag = is21 ? Math.round((brutoTotaal - subtotaal) * 100) / 100 : 0;
  const eindtotaal = brutoTotaal;

  const autoOmschrijving = [f.auto_merk, f.auto_model, f.auto_bouwjaar].filter(Boolean).join(" ") || "Voertuig";
  const autoKenteken = f.auto_kenteken ? ` &middot; ${f.auto_kenteken.toUpperCase()}` : "";
  const autoVin = f.auto_vin ? `<br><span style="font-size:8pt;color:#94a3b8">VIN: ${f.auto_vin.toUpperCase()}</span>` : "";

  // Geen voertuigvelden ingevuld én geen verkoopprijs → factuur zonder voertuig (bv. een dienst)
  const heeftVoertuig = Boolean(
    f.auto_merk || f.auto_model || f.auto_bouwjaar || f.auto_kenteken || f.auto_vin
  ) || autoBasePrijs > 0;

  const betaald = opts.betaald === true;
  const margeNote = f.btw_type === "marge" && heeftVoertuig
    ? `<br><span style="font-size:8pt;color:#94a3b8">Op dit voertuig is de margeregeling van toepassing. BTW is niet afzonderlijk vermeld (art. 28b t/m 28h Wet OB 1968).</span>`
    : "";
  const betaaldBadge = betaald
    ? `<div style="display:inline-block;margin-top:10px;padding:5px 13px;background:#dcfce7;border:1px solid #15803d;font-size:8.5pt;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#15803d">&#10003; Betaald</div>`
    : "";

  // Stempel rechtsboven: origineel is voor onze administratie, kopie voor de klant.
  // Elke keer dat je afdrukt rolt er dus één origineel én één kopie uit de printer.
  const stempelBadge = opts.stempel
    ? `<div style="display:block;margin-top:10px;font-size:8pt;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:${
        opts.stempel === "origineel" ? "#001337" : "#94a3b8"
      }">${opts.stempel === "origineel" ? "Origineel &middot; administratie" : "Kopie &middot; klant"}</div>`
    : "";

  const regelRijen = [
    heeftVoertuig
      ? `<tr>
      <td style="padding:11px 0;border-bottom:1px solid #e8eaf0;color:#1e293b;font-size:10pt">${autoOmschrijving}${autoKenteken}${autoVin}</td>
      <td style="padding:11px 0;border-bottom:1px solid #e8eaf0;text-align:center;color:#1e293b;font-size:10pt">€&nbsp;${fmtBedrag(subtotaalExAuto)}</td>
      <td style="padding:11px 0;border-bottom:1px solid #e8eaf0;text-align:center;color:#1e293b;font-size:10pt;width:60px">1</td>
      <td style="padding:11px 0;border-bottom:1px solid #e8eaf0;text-align:center;color:#1e293b;font-size:10pt">€&nbsp;${fmtBedrag(subtotaalExAuto)}</td>
    </tr>`
      : "",
    ...extraRegels.map((r) => {
      const regelEx = fmtBedrag(exBtw(Number(r.prijs)));
      return `<tr>
      <td style="padding:11px 0;border-bottom:1px solid #e8eaf0;color:#1e293b;font-size:10pt">${r.omschrijving}</td>
      <td style="padding:11px 0;border-bottom:1px solid #e8eaf0;text-align:center;color:#1e293b;font-size:10pt">€&nbsp;${regelEx}</td>
      <td style="padding:11px 0;border-bottom:1px solid #e8eaf0;text-align:center;color:#1e293b;font-size:10pt">1</td>
      <td style="padding:11px 0;border-bottom:1px solid #e8eaf0;text-align:center;color:#1e293b;font-size:10pt">€&nbsp;${regelEx}</td>
    </tr>`;
    }),
  ].filter(Boolean).join("");

  return `<!DOCTYPE html>
<html lang="nl">
<head>
<meta charset="UTF-8">
<title>Factuur ${f.factuur_nr}</title>
<style>
  * { margin:0; padding:0; box-sizing:border-box; -webkit-print-color-adjust:exact !important; print-color-adjust:exact !important; }
  body { font-family:'Helvetica Neue',Arial,sans-serif; color:#1e293b; background:#fff; width:794px; margin:0 auto; }
  @media print { @page { size:A4; margin:0; } body { width:100%; } }
  table { border-collapse:collapse; }
</style>
</head>
<body>

<!-- HEADER: transparant logo op de blauwe balk; ongelijke padding omdat het logo te laag in zijn plaatje staat (balk wordt geforceerd geprint via print-color-adjust) -->
<div style="width:100%;background-color:#001337;text-align:center;line-height:0;padding:10.5px 0 17.5px">
  <img src="${logoSrc}" alt="JG Mobility"
       style="height:80px;object-fit:contain;display:inline-block">
</div>

<!-- BODY -->
<div style="padding:44px 48px 44px">

  <!-- Bedrijf links + FACTUUR rechts -->
  <table style="width:100%;margin-bottom:32px">
    <tr>
      <td style="vertical-align:top;width:55%">
        <div style="font-size:10.5pt;font-weight:700;color:#001337;margin-bottom:2px">JG MOBILITY</div>
        <div style="font-size:9pt;color:#64748b;line-height:1.75">
          Arnhemseweg 10a<br>
          2994LA Barendrecht<br>
          info@jgmobility.nl<br>
          www.jgmobility.nl
        </div>
      </td>
      <td style="text-align:right;vertical-align:top;width:45%">
        <div style="font-size:28pt;font-weight:300;letter-spacing:8px;color:#001337;line-height:1;text-transform:uppercase">Factuur</div>
        <div style="font-size:10pt;color:#94a3b8;margin-top:6px;letter-spacing:.5px">#${f.factuur_nr}</div>
        ${betaaldBadge}
        ${stempelBadge}
      </td>
    </tr>
  </table>

  <!-- KVK/BTW/IBAN + datum links | Klant rechts -->
  <table style="width:100%">
    <tr>
      <td style="vertical-align:top;width:50%">
        <table style="font-size:9pt">
          <tr>
            <td style="color:#475569;font-weight:600;padding:2px 14px 2px 0;width:64px">KVK nr.</td>
            <td style="color:#1e293b">42042275</td>
          </tr>
          <tr>
            <td style="color:#475569;font-weight:600;padding:2px 14px 2px 0">BTW nr.</td>
            <td style="color:#1e293b">NL005450398B70</td>
          </tr>
          <tr>
            <td style="color:#475569;font-weight:600;padding:2px 14px 2px 0">IBAN</td>
            <td style="color:#1e293b">NL94 ABNA 0154171638</td>
          </tr>
        </table>
        <div style="font-size:9pt;font-weight:700;letter-spacing:.8px;text-transform:uppercase;color:#001337;margin-top:13px">
          Datum: ${f.datum}${f.vervaldatum ? `<br>Vervalt: ${f.vervaldatum}` : ""}
        </div>
      </td>
      <td style="vertical-align:top;padding-left:120px;width:50%">
        <div style="font-size:11pt;font-weight:700;letter-spacing:.5px;text-transform:uppercase;color:#001337;margin-bottom:6px">${f.klant_naam || "—"}</div>
        <div style="font-size:9.5pt;color:#475569;line-height:1.75">
          ${f.klant_adres ? f.klant_adres + "<br>" : ""}
          ${[f.klant_postcode, f.klant_stad].filter(Boolean).join(" ")}${(f.klant_postcode || f.klant_stad) ? "<br>" : ""}
          ${f.klant_email ? f.klant_email + "<br>" : ""}
          ${f.klant_telefoon || ""}
        </div>
      </td>
    </tr>
  </table>

  <!-- Scheidingslijn: ruim onder de klantgegevens (telefoonnummer), net boven de kolomtitels -->
  <div style="border-bottom:1.5px solid #001337;margin-top:40px;margin-bottom:36px"></div>

  <!-- Regelstabel -->
  <table style="width:100%;margin-bottom:4px">
    <thead>
      <tr style="border-bottom:1.5px solid #001337">
        <th style="font-size:7.5pt;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#001337;padding:0 0 9px;text-align:left">Omschrijving</th>
        <th style="font-size:7.5pt;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#001337;padding:0 0 9px;text-align:center;width:115px">Tarief</th>
        <th style="font-size:7.5pt;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#001337;padding:0 0 9px;text-align:center;width:55px">Aantal</th>
        <th style="font-size:7.5pt;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#001337;padding:0 0 9px;text-align:center;width:115px">Subtotaal</th>
      </tr>
    </thead>
    <tbody>
      ${regelRijen}
    </tbody>
  </table>

  <!-- Totalen rechts uitgelijnd -->
  <table style="width:270px;margin-left:auto;margin-bottom:30px;margin-top:10px">
    <tr>
      <td style="font-size:9.5pt;color:#64748b;padding:4px 0">Subtotaal</td>
      <td style="font-size:9.5pt;color:#64748b;text-align:right;padding:4px 0">€&nbsp;${fmtBedrag(subtotaal)}</td>
    </tr>
    ${f.btw_type === "21"
      ? `<tr>
          <td style="font-size:9.5pt;color:#1d4ed8;padding:4px 0;border-bottom:1px solid #e2e8f0">BTW (21%)</td>
          <td style="font-size:9.5pt;color:#1d4ed8;text-align:right;padding:4px 0;border-bottom:1px solid #e2e8f0">€&nbsp;${fmtBedrag(btwBedrag)}</td>
        </tr>`
      : `<tr><td colspan="2" style="border-bottom:1px solid #e2e8f0;padding:3px 0"></td></tr>`}
    <tr>
      <td style="font-size:12pt;font-weight:700;letter-spacing:.5px;text-transform:uppercase;color:#001337;padding:9px 0 0">Eindtotaal</td>
      <td style="font-size:12pt;font-weight:700;color:#001337;text-align:right;padding:9px 0 0">€&nbsp;${fmtBedrag(eindtotaal)}</td>
    </tr>
  </table>

  <!-- Betaaltekst -->
  <div style="font-size:9pt;color:#475569;line-height:1.85;border-top:1px solid #e2e8f0;padding-top:16px;margin-bottom:12px">
    ${betaald
      ? `Deze factuur is volledig voldaan. Hartelijk dank voor uw betaling en het vertrouwen in JG Mobility &mdash; wij wensen u heel veel rijplezier!${margeNote}`
      : `Vriendelijk verzoeken wij u bovengenoemd bedrag direct na het ontvangen van de factuur ${f.betaalwijze === "bank" ? "over te maken op IBAN rekening<br><strong>NL94 ABNA 0154171638</strong><br>onder vermelding van factuurnummer <strong>" + f.factuur_nr + "</strong>" : "per contant te voldoen"}.
    <br>Zolang het bedrag niet binnen is kunt u het voertuig niet komen ophalen en/of laten bezorgen door ons. Verzeker het voertuig voordat u gaat rijden!
    <br>Factuur uitgereikt door JG MOBILITY.${margeNote}`}
  </div>

  ${f.notitie ? `<div style="font-size:9pt;color:#475569;font-style:italic;margin-bottom:16px;padding:10px 14px;background:#f8fafc;border-left:3px solid #cbd5e1">${f.notitie}</div>` : ""}

  <!-- Footer -->
  <div style="text-align:center;font-size:8pt;font-weight:700;letter-spacing:2.5px;text-transform:uppercase;color:#001337;border-top:1px solid #e2e8f0;padding-top:16px">
    HARTELIJK DANK VOOR HET VERTROUWEN IN JG MOBILITY
  </div>

</div>
</body>
</html>`;
}

// Auto uit de voorraad, zoals de facturen-autokiezer hem nodig heeft. Bewust een
// eigen, ruime vorm: /api/admin/autos geeft het volledige Auto-object terug en we
// lezen alleen de velden die op de factuur terechtkomen.
type VerkoopAuto = {
  id: number;
  merk?: string;
  model?: string;
  bouwjaar?: number;
  km?: number;
  prijs?: number;
  kleur?: string;
  kenteken?: string;
  vin?: string;
  btw?: string;
  verkocht?: boolean;
  verkocht_op?: string; // ISO-datum; bepaalt de volgorde (laatst verkocht bovenaan)
  fotos?: string[];
};

// Een openstaande "weet je het zeker?"-vraag. De bevestigknop voert `actie` uit;
// tijdens het uitvoeren staat `bezig` op true zodat de knop een spinner toont.
type Bevestiging = {
  titel: string;
  tekst: string;
  bevestigLabel: string;
  kleur: string;
  bezig?: boolean;
  actie: () => void | Promise<void>;
};

// Een informatieve melding (vervangt de kale browser-alert). `toon` bepaalt de
// kleur en het icoon; er is één "Sluiten"-knop. (Losstaand van het `Melding`-type
// van de meldingenbel hierboven — vandaar de eigen naam.)
type InfoMelding = {
  titel: string;
  tekst: string;
  toon: "info" | "waarschuwing" | "fout";
};

function FacturenContent() {
  const [facturen, setFacturen] = useState<Factuur[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<"lijst" | "nieuw" | "archief">("lijst");
  const [selectedJaar, setSelectedJaar] = useState<string>("");
  const [selectie, setSelectie] = useState<Set<string>>(new Set());
  const [exportBezig, setExportBezig] = useState(false);
  const [form, setForm] = useState<FactuurForm>(LEEG_FORM);
  const [regels, setRegels] = useState<FactuurRegel[]>(LEEG_REGELS);
  const [saving, setSaving] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [nieuwsteFactuur, setNieuwsteFactuur] = useState<Factuur | null>(null);
  const [bewerkFactuur, setBewerkFactuur] = useState<Factuur | null>(null);
  const [rdwLaden, setRdwLaden] = useState(false);
  const [rdwStatus, setRdwStatus] = useState<"idle" | "gevonden" | "niet_gevonden">("idle");
  const [adresStatus, setAdresStatus] = useState<"idle" | "bezig" | "gevonden" | "onbekend" | "mislukt">("idle");
  const [periode, setPeriode] = useState<"alles" | "week" | "maand" | "kwartaal" | "jaar">("alles");
  const [mailStatus, setMailStatus] = useState<Record<string, "laden" | "ok" | "fout">>({});
  const [bedankStatus, setBedankStatus] = useState<Record<string, "laden" | "ok" | "fout">>({});
  const [reviewStatus, setReviewStatus] = useState<Record<string, "laden" | "ok" | "fout">>({});
  const [downloadStatus, setDownloadStatus] = useState<Record<string, "laden" | "ok" | "fout">>({});
  // Voorraad voor de autokiezer + welke auto gekozen is + de zoekterm daarin.
  const [autos, setAutos] = useState<VerkoopAuto[]>([]);
  const [autoKeuze, setAutoKeuze] = useState<number | null>(null);
  const [autoZoek, setAutoZoek] = useState("");
  // De openstaande bevestigingspopup (of null als er geen vraag open staat).
  const [bevestig, setBevestig] = useState<Bevestiging | null>(null);
  // Een openstaande informatieve melding (vervangt de browser-alert).
  const [melding, setMelding] = useState<InfoMelding | null>(null);

  const laad = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/admin/facturen");
    if (res.ok) setFacturen(await res.json());
    setLoading(false);
  }, []);

  useEffect(() => { laad(); }, [laad]);

  // Voorraad ophalen voor de autokiezer. Faalt stil: de kiezer is een hulpmiddel,
  // je kunt de velden altijd nog met de hand invullen.
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/admin/autos");
        if (res.ok) setAutos(await res.json());
      } catch { /* voorraad optioneel */ }
    })();
  }, []);

  const zoekRdw = useCallback(async (kenteken: string) => {
    const schoon = kenteken.replace(/[-\s]/g, "").toUpperCase();
    if (schoon.length < 4) return;
    setRdwLaden(true);
    setRdwStatus("idle");
    try {
      const res = await fetch(`https://opendata.rdw.nl/resource/m9d7-ebf2.json?kenteken=${schoon}`);
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        const v = data[0];
        const cap = (s: string) => s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : "";
        setForm((prev) => ({
          ...prev,
          auto_merk: v.merk ? cap(v.merk) : prev.auto_merk,
          auto_model: v.handelsbenaming ? cap(v.handelsbenaming) : prev.auto_model,
          auto_bouwjaar: v.datum_eerste_toelating ? String(v.datum_eerste_toelating).slice(0, 4) : prev.auto_bouwjaar,
          auto_kleur: v.eerste_kleur ? cap(v.eerste_kleur) : prev.auto_kleur,
        }));
        setRdwStatus("gevonden");
      } else {
        setRdwStatus("niet_gevonden");
      }
    } catch {
      setRdwStatus("niet_gevonden");
    } finally {
      setRdwLaden(false);
    }
  }, []);

  useEffect(() => {
    const schoon = form.auto_kenteken.replace(/[-\s]/g, "");
    if (schoon.length < 4) { setRdwStatus("idle"); return; }
    const t = setTimeout(() => zoekRdw(form.auto_kenteken), 700);
    return () => clearTimeout(t);
  }, [form.auto_kenteken, zoekRdw]);

  // Chassisnummer erbij zoeken op kenteken. De RDW geeft geen VIN — wij wel, want het
  // staat bij de auto in de voorraad. Dit is de vangnetroute: tik je het kenteken met de
  // hand in in plaats van de auto uit de lijst te kiezen, dan komt het VIN alsnog mee.
  // Een al ingevuld veld blijft staan; wat jij typt wint altijd van wat wij weten.
  useEffect(() => {
    const sleutel = (k: string) => k.replace(/[^a-z0-9]/gi, "").toUpperCase();
    const schoon = sleutel(form.auto_kenteken);
    if (schoon.length < 4) return;
    const gevonden = autos.find((a) => a.vin && sleutel(a.kenteken ?? "") === schoon);
    if (!gevonden?.vin) return;
    setForm((prev) => (prev.auto_vin.trim() ? prev : { ...prev, auto_vin: gevonden.vin! }));
  }, [form.auto_kenteken, autos]);

  const startBewerken = (f: Factuur) => {
    let parsedRegels: FactuurRegel[] = [];
    try { parsedRegels = JSON.parse(f.regels || "[]"); } catch { /* */ }
    while (parsedRegels.length < 3) parsedRegels.push({ omschrijving: "", prijs: "" });
    setBewerkFactuur(f);
    setForm({
      klant_naam: f.klant_naam, klant_adres: f.klant_adres, klant_postcode: f.klant_postcode,
      klant_stad: f.klant_stad, klant_email: f.klant_email, klant_telefoon: f.klant_telefoon,
      auto_merk: f.auto_merk, auto_model: f.auto_model, auto_bouwjaar: f.auto_bouwjaar,
      auto_kenteken: f.auto_kenteken, auto_km: f.auto_km, auto_kleur: f.auto_kleur, auto_vin: f.auto_vin,
      verkoopprijs: String(f.verkoopprijs),
      btw_type: f.btw_type, betaalwijze: f.betaalwijze,
      datum: f.datum, vervaldatum: f.vervaldatum, notitie: f.notitie,
    });
    setRegels(parsedRegels);
    setFout(null);
    setView("nieuw");
  };

  // Vult de voertuiggegevens en de verkoopprijs met één klik uit een auto in de
  // voorraad — scheelt overtypen (of het aan de AI vragen). Het chassisnummer komt
  // mee zodra het bij de auto is ingevuld; staat het daar niet, dan blijft het veld leeg
  // met de rode "vergeet dit niet"-hint erbij.
  const kiesAuto = (a: VerkoopAuto) => {
    setAutoKeuze(a.id);
    setForm((prev) => ({
      ...prev,
      auto_merk: a.merk ?? prev.auto_merk,
      auto_model: a.model ?? prev.auto_model,
      auto_bouwjaar: a.bouwjaar ? String(a.bouwjaar) : prev.auto_bouwjaar,
      auto_kenteken: a.kenteken ?? prev.auto_kenteken,
      auto_km: a.km ? String(a.km) : prev.auto_km,
      auto_kleur: a.kleur ?? prev.auto_kleur,
      auto_vin: a.vin || prev.auto_vin,
      // De verkoopprijs is het bedrag INCLUSIEF btw — de factuur rekent zelf terug met
      // /1,21 zodra btw_type op 21% staat. Daarom ook die soort meenemen: een
      // bedrijfswagen die als marge op de factuur belandt kost je de btw.
      verkoopprijs: a.prijs ? String(a.prijs) : prev.verkoopprijs,
      btw_type: a.btw ? (/marge/i.test(a.btw) ? "marge" : "21") : prev.btw_type,
    }));
    setFout(null);
  };

  const sla = async () => {
    setFout(null);
    // Het VIN is niet hard verplicht — soms hoeft het niet. Wel staat er een rode
    // "vergeet dit niet"-herinnering bij het veld, maar opslaan blokkeren we niet.
    setSaving(true);
    try {
      const actieveRegels = regels.filter((r) => r.omschrijving && Number(r.prijs) > 0);
      if (bewerkFactuur) {
        const res = await fetch(`/api/admin/facturen/${bewerkFactuur.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...form, verkoopprijs: Number(form.verkoopprijs) || 0, regels: actieveRegels, fullUpdate: true }),
        });
        if (!res.ok) {
          const txt = await res.text().catch(() => "");
          setFout(`Opslaan mislukt (${res.status})${txt ? ": " + txt.slice(0, 200) : ""}.`);
          return;
        }
        const bijgewerkt: Factuur = await res.json();
        setFacturen((prev) => prev.map((f) => (f.id === bijgewerkt.id ? bijgewerkt : f)));
        setNieuwsteFactuur(bijgewerkt);
        setBewerkFactuur(null);
      } else {
        const res = await fetch("/api/admin/facturen", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...form, verkoopprijs: Number(form.verkoopprijs) || 0, regels: actieveRegels }),
        });
        if (!res.ok) {
          const txt = await res.text().catch(() => "");
          setFout(`Opslaan mislukt (${res.status})${txt ? ": " + txt.slice(0, 200) : ""}. Controleer of init-db is uitgevoerd.`);
          return;
        }
        const nieuw: Factuur = await res.json();
        setFacturen((prev) => [nieuw, ...prev]);
        setNieuwsteFactuur(nieuw);
      }
      setView("lijst");
      setForm(LEEG_FORM);
      setRegels(LEEG_REGELS);
      setAutoKeuze(null);
      setAutoZoek("");
    } catch (err) {
      setFout(`Netwerkfout: ${String(err)}`);
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (id: string, status: string) => {
    await fetch(`/api/admin/facturen/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    setFacturen((prev) => prev.map((f) => (f.id === id ? { ...f, status } : f)));
  };

  // Zet het verzendmoment direct in beeld (lijst + "nieuwste factuur"-banner) zonder refresh
  const markVerstuurd = (
    id: string,
    veld: "factuurmail_verstuurd_op" | "bedankmail_verstuurd_op" | "reviewmail_verstuurd_op",
    iso: string,
  ) => {
    setFacturen((prev) => prev.map((f) => (f.id === id ? { ...f, [veld]: iso } : f)));
    setNieuwsteFactuur((prev) => (prev && prev.id === id ? { ...prev, [veld]: iso } : prev));
  };

  /** Geeft een geblokkeerde mail weer vrij. Bewust een aparte, expliciete
   *  handeling: zo is dubbel versturen nooit een ongeluk, maar wel mogelijk
   *  als een mail echt niet is aangekomen. */
  const draaiVerzendingTerug = (
    f: Factuur,
    veld: "factuurmail_verstuurd_op" | "bedankmail_verstuurd_op" | "reviewmail_verstuurd_op",
  ) => {
    const wat =
      veld === "factuurmail_verstuurd_op" ? "factuurmail" :
      veld === "bedankmail_verstuurd_op" ? "bedankmail" : "reviewmail";
    setBevestig({
      titel: `Verzending van de ${wat} terugdraaien?`,
      tekst: `De registratie wordt gewist zodat je hem opnieuw kunt versturen. De klant heeft de eerder verstuurde mail nog steeds ontvangen.`,
      bevestigLabel: "Ja, terugdraaien",
      kleur: "#b45309",
      actie: () => doeDraaiVerzendingTerug(f, veld),
    });
  };

  const doeDraaiVerzendingTerug = async (
    f: Factuur,
    veld: "factuurmail_verstuurd_op" | "bedankmail_verstuurd_op" | "reviewmail_verstuurd_op",
  ) => {
    await fetch(`/api/admin/facturen/${f.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [veld]: "" }),
    });
    setFacturen((prev) => prev.map((x) => (x.id === f.id ? { ...x, [veld]: "" } : x)));
    setNieuwsteFactuur((prev) => (prev && prev.id === f.id ? { ...prev, [veld]: "" } : prev));
  };

  const verwijder = (id: string) => {
    setBevestig({
      titel: "Factuur definitief verwijderen?",
      tekst: "Deze factuur wordt permanent verwijderd. Dit kan niet ongedaan worden gemaakt.",
      bevestigLabel: "Ja, verwijderen",
      kleur: "#b91c1c",
      actie: () => doeVerwijder(id),
    });
  };

  const doeVerwijder = async (id: string) => {
    await fetch(`/api/admin/facturen/${id}`, { method: "DELETE" });
    setFacturen((prev) => prev.filter((f) => f.id !== id));
    if (openId === id) setOpenId(null);
  };

  const haalLogoSrc = async (): Promise<string> => {
    try {
      // Transparante versie (wit logo, geen ingebakken achtergrond). Zo staat het
      // logo direct op de blauwe balk in plaats van als los blauw vakje — dat
      // vakje viel op bij het printen, waar de balkkleur en de ingebakken
      // logo-achtergrond net niet gelijk uitkwamen.
      const res = await fetch(encodeURI("/JG Mobility Transparant.png"));
      if (!res.ok) return "";
      const blob = await res.blob();
      return await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => resolve("");
        reader.readAsDataURL(blob);
      });
    } catch { return ""; }
  };

  // Rendert factuur-HTML naar een base64 PDF via html2pdf.js (client-side)
  const factuurNaarPdfBase64 = async (html: string, filename: string): Promise<string> => {
    const html2pdf = (await import("html2pdf.js")).default;
    const iframe = document.createElement("iframe");
    iframe.style.cssText = "position:fixed;top:-9999px;left:-9999px;width:794px;height:1123px;border:none;visibility:hidden;";
    document.body.appendChild(iframe);
    return await new Promise<string>((resolve, reject) => {
      iframe.onload = async () => {
        try {
          const body = iframe.contentDocument?.body;
          if (!body) { reject(new Error("Render mislukt")); return; }
          const dataUri = await html2pdf().set({
            margin: 0,
            filename,
            image: { type: "jpeg", quality: 0.98 },
            html2canvas: A4_CANVAS,
            jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
          }).from(body).output("datauristring");
          document.body.removeChild(iframe);
          resolve((dataUri as string).split(",")[1]);
        } catch (err) {
          if (document.body.contains(iframe)) document.body.removeChild(iframe);
          reject(err);
        }
      };
      const doc = iframe.contentDocument;
      if (doc) { doc.open(); doc.write(html); doc.close(); }
    });
  };

  // Afdrukken levert TWEE pagina's in één printtaak: een origineel voor onze eigen
  // administratie en een kopie voor de klant. Zo rolt er bij elke afdruk precies één
  // van elk uit de printer, herkenbaar aan het stempel rechtsboven.
  const printFactuur = async (f: Factuur) => {
    const logoSrc = await haalLogoSrc();
    const origineel = genereerFactuurHTML(f, logoSrc, { stempel: "origineel" });
    const kopie = genereerFactuurHTML(f, logoSrc, { stempel: "kopie" });

    // Beide documenten los renderen, dan alleen hun <body>-inhoud samenvoegen met een
    // harde pagina-einde ertussen. De losse <html>/<head> van de tweede pagina hoort
    // niet middenin het gecombineerde document.
    const pak = (html: string): string => {
      const m = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
      return m ? m[1] : html;
    };
    const gecombineerd = `<!DOCTYPE html>
<html lang="nl">
<head>
<meta charset="UTF-8">
<title>Factuur ${f.factuur_nr}</title>
<style>
  * { margin:0; padding:0; box-sizing:border-box; -webkit-print-color-adjust:exact !important; print-color-adjust:exact !important; }
  body { font-family:'Helvetica Neue',Arial,sans-serif; color:#1e293b; background:#fff; }
  .vel { width:794px; margin:0 auto; }
  .paginabreuk { page-break-after:always; break-after:page; }
  @media print { @page { size:A4; margin:0; } .vel { width:100%; } }
  table { border-collapse:collapse; }
</style>
</head>
<body>
  <div class="vel paginabreuk">${pak(origineel)}</div>
  <div class="vel">${pak(kopie)}</div>
</body>
</html>`;

    const iframe = document.createElement("iframe");
    iframe.style.cssText = "position:fixed;top:-9999px;left:-9999px;width:1px;height:1px;border:none;";
    document.body.appendChild(iframe);
    const doc = iframe.contentDocument ?? iframe.contentWindow?.document;
    if (!doc) return;
    doc.open();
    doc.write(gecombineerd);
    doc.close();
    iframe.contentWindow?.focus();
    setTimeout(() => {
      iframe.contentWindow?.print();
      setTimeout(() => {
        if (document.body.contains(iframe)) document.body.removeChild(iframe);
      }, 2000);
    }, 500);
  };

  // Slaat de factuur als PDF-bestand op (download), via dezelfde PDF-generatie als de mailbijlage
  const downloadFactuur = async (f: Factuur) => {
    setDownloadStatus((prev) => ({ ...prev, [f.id]: "laden" }));
    try {
      const logoSrc = await haalLogoSrc();
      const html = genereerFactuurHTML(f, logoSrc);
      const filename = `Factuur-${f.factuur_nr}.pdf`;
      const pdfBase64 = await factuurNaarPdfBase64(html, filename);

      const bytes = atob(pdfBase64);
      const arr = new Uint8Array(bytes.length);
      for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([arr], { type: "application/pdf" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 2000);

      setDownloadStatus((prev) => ({ ...prev, [f.id]: "ok" }));
      setTimeout(() => setDownloadStatus((prev) => { const n = { ...prev }; delete n[f.id]; return n; }), 3000);
    } catch (err) {
      setDownloadStatus((prev) => ({ ...prev, [f.id]: "fout" }));
      setMelding({ titel: "Opslaan mislukt", tekst: `De PDF kon niet worden opgeslagen: ${String(err)}`, toon: "fout" });
      setTimeout(() => setDownloadStatus((prev) => { const n = { ...prev }; delete n[f.id]; return n; }), 3000);
    }
  };

  // Poort vóór het versturen: eerst de harde controles (geen mailadres / al
  // verstuurd), daarna een "weet je het zeker?"-popup. Pas als je die bevestigt
  // gaat de mail écht de deur uit via doeVerstuurMail.
  const verstuurMail = (f: Factuur) => {
    if (!f.klant_email) {
      setMelding({ titel: "Geen e-mailadres", tekst: "Deze factuur heeft geen e-mailadres voor de klant. Vul dit eerst in via Bewerken.", toon: "waarschuwing" });
      return;
    }
    // Harde blokkade: een klant twee keer dezelfde factuur sturen is een fout die
    // je niet wilt kúnnen maken. Opnieuw sturen kan alleen na expliciet vrijgeven.
    if (f.factuurmail_verstuurd_op) {
      setMelding({
        titel: "Factuurmail al verstuurd",
        tekst: `Deze factuurmail is al verstuurd op ${formatVerstuurd(f.factuurmail_verstuurd_op)}. Opnieuw versturen is geblokkeerd. Gebruik "Verzending terugdraaien" als je zeker weet dat de klant hem niet heeft ontvangen.`,
        toon: "waarschuwing",
      });
      return;
    }
    setBevestig({
      titel: "Factuur per e-mail versturen?",
      tekst: `De factuur ${f.factuur_nr} wordt als PDF-bijlage verstuurd naar ${f.klant_email}. Dit kan niet ongedaan worden gemaakt.`,
      bevestigLabel: "Ja, verstuur de factuur",
      kleur: "#1d4ed8",
      actie: () => doeVerstuurMail(f),
    });
  };

  const doeVerstuurMail = async (f: Factuur) => {
    setMailStatus((prev) => ({ ...prev, [f.id]: "laden" }));
    try {
      const logoSrc = await haalLogoSrc();
      // De bijlage is de KOPIE-versie ("Kopie · klant"): het origineel blijft bij ons
      // in de administratie, de klant krijgt zijn eigen exemplaar.
      const html = genereerFactuurHTML(f, logoSrc, { stempel: "kopie" });
      const pdfBase64 = await factuurNaarPdfBase64(html, `Factuur-${f.factuur_nr}.pdf`);

      const res = await fetch(`/api/admin/facturen/${f.id}/mail`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pdfBase64 }),
      });

      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        setMailStatus((prev) => ({ ...prev, [f.id]: "ok" }));
        markVerstuurd(f.id, "factuurmail_verstuurd_op", data.verstuurd_op ?? new Date().toISOString());
        await updateStatus(f.id, "verzonden");
        setTimeout(() => setMailStatus((prev) => { const n = { ...prev }; delete n[f.id]; return n; }), 4000);
      } else {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Onbekende fout");
      }
    } catch (err) {
      setMailStatus((prev) => ({ ...prev, [f.id]: "fout" }));
      setMelding({ titel: "Versturen mislukt", tekst: `De factuurmail kon niet worden verstuurd: ${String(err)}`, toon: "fout" });
      setTimeout(() => setMailStatus((prev) => { const n = { ...prev }; delete n[f.id]; return n; }), 3000);
    }
  };

  // Bedankmail: stuurt de factuur met "Betaald"-stempel als blijvend bewijs voor
  // de klant. Verstuur je pas als de klant betaald heeft of de auto is opgehaald —
  // vandaar dezelfde "weet je het zeker?"-popup vóór het versturen.
  const verstuurBedankmail = (f: Factuur) => {
    if (!f.klant_email) {
      setMelding({ titel: "Geen e-mailadres", tekst: "Deze factuur heeft geen e-mailadres voor de klant. Vul dit eerst in via Bewerken.", toon: "waarschuwing" });
      return;
    }
    if (f.bedankmail_verstuurd_op) {
      setMelding({
        titel: "Bedankmail al verstuurd",
        tekst: `Deze bedankmail is al verstuurd op ${formatVerstuurd(f.bedankmail_verstuurd_op)}. Opnieuw versturen is geblokkeerd. Gebruik "Verzending terugdraaien" als je zeker weet dat de klant hem niet heeft ontvangen.`,
        toon: "waarschuwing",
      });
      return;
    }
    setBevestig({
      titel: "Bedankmail versturen?",
      tekst: `Verstuur dit alleen als ${f.klant_naam || "de klant"} betaald heeft of de auto is opgehaald. De factuur met "Betaald"-stempel gaat naar ${f.klant_email} en de factuur wordt op "betaald" gezet.`,
      bevestigLabel: "Ja, verstuur de bedankmail",
      kleur: "#047857",
      actie: () => doeVerstuurBedankmail(f),
    });
  };

  const doeVerstuurBedankmail = async (f: Factuur) => {
    setBedankStatus((prev) => ({ ...prev, [f.id]: "laden" }));
    try {
      const logoSrc = await haalLogoSrc();
      // Ook hier de kopie-versie mee: betaald-stempel plus "Kopie · klant".
      const html = genereerFactuurHTML(f, logoSrc, { betaald: true, stempel: "kopie" });
      const pdfBase64 = await factuurNaarPdfBase64(html, `Factuur-${f.factuur_nr}-betaald.pdf`);

      const res = await fetch(`/api/admin/facturen/${f.id}/mail`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pdfBase64, type: "bedankt" }),
      });

      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        setBedankStatus((prev) => ({ ...prev, [f.id]: "ok" }));
        markVerstuurd(f.id, "bedankmail_verstuurd_op", data.verstuurd_op ?? new Date().toISOString());
        await updateStatus(f.id, "betaald");
        setTimeout(() => setBedankStatus((prev) => { const n = { ...prev }; delete n[f.id]; return n; }), 4000);
      } else {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Onbekende fout");
      }
    } catch (err) {
      setBedankStatus((prev) => ({ ...prev, [f.id]: "fout" }));
      setMelding({ titel: "Versturen mislukt", tekst: `De bedankmail kon niet worden verstuurd: ${String(err)}`, toon: "fout" });
      setTimeout(() => setBedankStatus((prev) => { const n = { ...prev }; delete n[f.id]; return n; }), 3000);
    }
  };

  // Reviewmail: los reviewverzoek (sterren-opmaak) voor klanten die al langer geleden
  // kochten. Geen PDF-bijlage en raakt de factuurstatus niet — het is geen boekhoudstuk
  // maar een vriendelijke vraag. Zelfde dubbel-verstuur-grendel als de andere mails.
  const verstuurReviewmail = (f: Factuur) => {
    if (!f.klant_email) {
      setMelding({ titel: "Geen e-mailadres", tekst: "Deze factuur heeft geen e-mailadres voor de klant. Vul dit eerst in via Bewerken.", toon: "waarschuwing" });
      return;
    }
    if (f.reviewmail_verstuurd_op) {
      setMelding({
        titel: "Reviewmail al verstuurd",
        tekst: `Deze reviewmail is al verstuurd op ${formatVerstuurd(f.reviewmail_verstuurd_op)}. Opnieuw versturen is geblokkeerd. Gebruik "Verzending terugdraaien" als je zeker weet dat de klant hem niet heeft ontvangen.`,
        toon: "waarschuwing",
      });
      return;
    }
    setBevestig({
      titel: "Reviewverzoek versturen?",
      tekst: `${f.klant_naam || "De klant"} krijgt een vriendelijke mail met de vraag om een Google-review, over de ${[f.auto_merk, f.auto_model].filter(Boolean).join(" ") || "auto"}. Er gaat geen factuur mee.`,
      bevestigLabel: "Ja, vraag om een review",
      kleur: "#001337",
      actie: () => doeVerstuurReviewmail(f),
    });
  };

  const doeVerstuurReviewmail = async (f: Factuur) => {
    setReviewStatus((prev) => ({ ...prev, [f.id]: "laden" }));
    try {
      const res = await fetch(`/api/admin/facturen/${f.id}/mail`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "review" }),
      });

      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        setReviewStatus((prev) => ({ ...prev, [f.id]: "ok" }));
        markVerstuurd(f.id, "reviewmail_verstuurd_op", data.verstuurd_op ?? new Date().toISOString());
        setTimeout(() => setReviewStatus((prev) => { const n = { ...prev }; delete n[f.id]; return n; }), 4000);
      } else {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Onbekende fout");
      }
    } catch (err) {
      setReviewStatus((prev) => ({ ...prev, [f.id]: "fout" }));
      setMelding({ titel: "Versturen mislukt", tekst: `De reviewmail kon niet worden verstuurd: ${String(err)}`, toon: "fout" });
      setTimeout(() => setReviewStatus((prev) => { const n = { ...prev }; delete n[f.id]; return n; }), 3000);
    }
  };

  const berekenTotalen = (f: Factuur) => {
    let bruto = Number(f.verkoopprijs) || 0;
    try {
      const regels = JSON.parse(f.regels || "[]");
      bruto += regels.reduce((s: number, r: { prijs: string }) => s + (Number(r.prijs) || 0), 0);
    } catch { /* */ }
    // Prijzen zijn incl. BTW. Bij 21% reken je het ex-BTW bedrag en de BTW terug uit het bruto.
    const subtotaal = f.btw_type === "21" ? Math.round((bruto / 1.21) * 100) / 100 : bruto;
    const btw = f.btw_type === "21" ? Math.round((bruto - subtotaal) * 100) / 100 : 0;
    return { subtotaal, btw, eindtotaal: bruto };
  };

  // Exporteert de facturen als CSV (semicolon + komma-decimaal + BOM → opent direct in Excel NL)
  // Genereert een net opgemaakt Excel-bestand (.xlsx) met logo via de server-route.
  const exportFacturenExcel = async (lijst: Factuur[], jaar: string) => {
    if (lijst.length === 0) return;
    setExportBezig(true);
    try {
      const logo = await haalLogoSrc();
      const res = await fetch("/api/admin/facturen/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ facturen: lijst, jaar, logo }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || `Fout ${res.status}`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `JG-Mobility-facturen-${jaar}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (err) {
      setMelding({ titel: "Export mislukt", tekst: `De Excel-export is mislukt: ${String(err instanceof Error ? err.message : err)}`, toon: "fout" });
    } finally {
      setExportBezig(false);
    }
  };

  const printJaaroverzicht = (jaar: string, lijst: Factuur[]) => {
    const totalen = lijst.reduce((acc, f) => {
      const t = berekenTotalen(f);
      return { omzet: acc.omzet + t.subtotaal, btw: acc.btw + t.btw, totaal: acc.totaal + t.eindtotaal };
    }, { omzet: 0, btw: 0, totaal: 0 });

    const rijen = lijst.map((f, i) => {
      const t = berekenTotalen(f);
      const voertuig = [f.auto_merk, f.auto_model, f.auto_bouwjaar].filter(Boolean).join(" ");
      const bg = i % 2 === 0 ? "#ffffff" : "#f8fafc";
      return `<tr style="background:${bg}">
        <td style="padding:8px 10px;font-size:9pt;border-bottom:1px solid #f1f5f9">${f.factuur_nr}</td>
        <td style="padding:8px 10px;font-size:9pt;border-bottom:1px solid #f1f5f9">${f.datum}</td>
        <td style="padding:8px 10px;font-size:9pt;border-bottom:1px solid #f1f5f9">${f.klant_naam || "—"}</td>
        <td style="padding:8px 10px;font-size:9pt;border-bottom:1px solid #f1f5f9">${voertuig || "—"}${f.auto_kenteken ? ` · ${f.auto_kenteken.toUpperCase()}` : ""}</td>
        <td style="padding:8px 10px;font-size:9pt;border-bottom:1px solid #f1f5f9;text-align:center">${f.betaalwijze === "bank" ? "Bank" : "Contant"}</td>
        <td style="padding:8px 10px;font-size:9pt;border-bottom:1px solid #f1f5f9;text-align:center">${f.btw_type === "21" ? "21%" : "Marge"}</td>
        <td style="padding:8px 10px;font-size:9pt;border-bottom:1px solid #f1f5f9;text-align:right">€ ${t.subtotaal.toLocaleString("nl-NL", { minimumFractionDigits: 2 })}</td>
        <td style="padding:8px 10px;font-size:9pt;border-bottom:1px solid #f1f5f9;text-align:right">${t.btw > 0 ? `€ ${t.btw.toLocaleString("nl-NL", { minimumFractionDigits: 2 })}` : "—"}</td>
        <td style="padding:8px 10px;font-size:9pt;font-weight:600;border-bottom:1px solid #f1f5f9;text-align:right;color:#001337">€ ${t.eindtotaal.toLocaleString("nl-NL", { minimumFractionDigits: 2 })}</td>
      </tr>`;
    }).join("");

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8">
<title>Jaaroverzicht ${jaar} – JG Mobility</title>
<style>
  body { font-family: Arial, sans-serif; color: #1e293b; margin: 0; padding: 32px; }
  @page { margin: 20mm; }
  @media print { body { padding: 0; } }
</style></head><body>
<table style="width:100%;margin-bottom:28px"><tr>
  <td><div style="font-size:22pt;font-weight:700;color:#001337;letter-spacing:3px">JG MOBILITY</div>
      <div style="font-size:9pt;color:#94a3b8;margin-top:4px">Arnhemseweg 10a · 2994 LA Barendrecht · info@jgmobility.nl</div></td>
  <td style="text-align:right;vertical-align:top">
    <div style="font-size:18pt;font-weight:300;color:#001337">Jaaroverzicht ${jaar}</div>
    <div style="font-size:9pt;color:#94a3b8;margin-top:4px">Gegenereerd op ${new Date().toLocaleDateString("nl-NL")}</div>
  </td>
</tr></table>
<table style="width:100%;margin-bottom:28px;border-collapse:collapse">
  <tr style="background:#001337">
    <td style="padding:10px;color:#ffffff;font-size:9pt;font-weight:700">Aantal facturen</td>
    <td style="padding:10px;color:#ffffff;font-size:9pt;font-weight:700;text-align:right">${lijst.length}</td>
    <td style="padding:10px;color:#ffffff;font-size:9pt;font-weight:700">Omzet excl. BTW</td>
    <td style="padding:10px;color:#ffffff;font-size:9pt;font-weight:700;text-align:right">€ ${totalen.omzet.toLocaleString("nl-NL", { minimumFractionDigits: 2 })}</td>
    <td style="padding:10px;color:#ffffff;font-size:9pt;font-weight:700">BTW</td>
    <td style="padding:10px;color:#ffffff;font-size:9pt;font-weight:700;text-align:right">€ ${totalen.btw.toLocaleString("nl-NL", { minimumFractionDigits: 2 })}</td>
    <td style="padding:10px;color:#ffffff;font-size:9pt;font-weight:700">Totaal incl. BTW</td>
    <td style="padding:10px;color:#ffffff;font-size:14pt;font-weight:700;text-align:right">€ ${totalen.totaal.toLocaleString("nl-NL", { minimumFractionDigits: 2 })}</td>
  </tr>
</table>
<table style="width:100%;border-collapse:collapse">
  <thead><tr style="border-bottom:2px solid #001337">
    <th style="padding:9px 10px;font-size:8pt;text-align:left;color:#001337;text-transform:uppercase;letter-spacing:1px">Factuur nr.</th>
    <th style="padding:9px 10px;font-size:8pt;text-align:left;color:#001337;text-transform:uppercase;letter-spacing:1px">Datum</th>
    <th style="padding:9px 10px;font-size:8pt;text-align:left;color:#001337;text-transform:uppercase;letter-spacing:1px">Klant</th>
    <th style="padding:9px 10px;font-size:8pt;text-align:left;color:#001337;text-transform:uppercase;letter-spacing:1px">Voertuig</th>
    <th style="padding:9px 10px;font-size:8pt;text-align:center;color:#001337;text-transform:uppercase;letter-spacing:1px">Betaling</th>
    <th style="padding:9px 10px;font-size:8pt;text-align:center;color:#001337;text-transform:uppercase;letter-spacing:1px">BTW</th>
    <th style="padding:9px 10px;font-size:8pt;text-align:right;color:#001337;text-transform:uppercase;letter-spacing:1px">Excl. BTW</th>
    <th style="padding:9px 10px;font-size:8pt;text-align:right;color:#001337;text-transform:uppercase;letter-spacing:1px">BTW</th>
    <th style="padding:9px 10px;font-size:8pt;text-align:right;color:#001337;text-transform:uppercase;letter-spacing:1px">Totaal</th>
  </thead><tbody>${rijen}</tbody>
  <tfoot><tr style="border-top:2px solid #001337;background:#f8fafc">
    <td colspan="6" style="padding:10px;font-size:9pt;font-weight:700;color:#001337">Totaal ${lijst.length} facturen</td>
    <td style="padding:10px;font-size:9pt;font-weight:700;text-align:right;color:#001337">€ ${totalen.omzet.toLocaleString("nl-NL", { minimumFractionDigits: 2 })}</td>
    <td style="padding:10px;font-size:9pt;font-weight:700;text-align:right;color:#001337">€ ${totalen.btw.toLocaleString("nl-NL", { minimumFractionDigits: 2 })}</td>
    <td style="padding:10px;font-size:14pt;font-weight:700;text-align:right;color:#001337">€ ${totalen.totaal.toLocaleString("nl-NL", { minimumFractionDigits: 2 })}</td>
  </tr></tfoot>
</table></body></html>`;

    const win = window.open("", "_blank");
    if (win) { win.document.write(html); win.document.close(); win.focus(); setTimeout(() => win.print(), 400); }
  };

  const inp = (field: keyof FactuurForm) => ({
    value: form[field],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm((p) => ({ ...p, [field]: e.target.value })),
  });

  const veldStijl: React.CSSProperties = {
    border: "1px solid rgba(0,19,55,0.15)",
    color: "#001337",
    fontFamily: "var(--font-inter)",
    backgroundColor: "#fafafa",
  };

  const labelStijl: React.CSSProperties = {
    color: "rgba(0,19,55,0.62)",
    fontFamily: "var(--font-inter)",
  };

  // Kleur per meldingstoon. Eén plek zodat icoon en accent altijd bij elkaar passen.
  const meldingKleur = melding
    ? melding.toon === "fout" ? "#b91c1c" : melding.toon === "waarschuwing" ? "#b45309" : "#1d4ed8"
    : "#1d4ed8";

  // Beide popups samen als één fragment, zodat ze in élke weergave (nieuw, archief,
  // lijst) meerenderen. Het zijn fixed overlays, dus ze verschijnen altijd bovenop.
  const modals = (
    <>
      {/* "Weet je het zeker?"-bevestiging (mailen, verwijderen, terugdraaien). */}
      {bevestig && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(0,19,55,0.45)" }}
          onClick={() => { if (!bevestig.bezig) setBevestig(null); }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ backgroundColor: "#ffffff", width: "100%", maxWidth: "440px", border: "1px solid rgba(0,19,55,0.1)", boxShadow: "0 24px 60px rgba(0,19,55,0.28)" }}
          >
            <div className="px-6 pt-6 pb-3 flex items-start gap-3">
              <span
                className="flex items-center justify-center"
                style={{ width: 40, height: 40, borderRadius: 999, backgroundColor: `${bevestig.kleur}18`, flexShrink: 0 }}
              >
                <Mail size={18} style={{ color: bevestig.kleur }} />
              </span>
              <p className="text-base font-bold mt-1" style={{ color: "#001337", fontFamily: "var(--font-inter)" }}>
                {bevestig.titel}
              </p>
            </div>
            <div className="px-6 pb-5">
              <p className="text-sm" style={{ color: "rgba(0,19,55,0.7)", fontFamily: "var(--font-inter)", lineHeight: 1.6 }}>
                {bevestig.tekst}
              </p>
            </div>
            <div className="px-6 py-4 flex justify-end gap-2" style={{ borderTop: "1px solid rgba(0,19,55,0.06)", backgroundColor: "rgba(0,19,55,0.02)" }}>
              <button
                onClick={() => setBevestig(null)}
                disabled={bevestig.bezig}
                className="px-4 py-2 text-sm font-semibold transition-all hover:opacity-70 disabled:opacity-50"
                style={{ border: "1px solid rgba(0,19,55,0.15)", color: "#001337", fontFamily: "var(--font-inter)" }}
              >
                Annuleren
              </button>
              <button
                onClick={async () => {
                  const actie = bevestig.actie;
                  setBevestig((b) => (b ? { ...b, bezig: true } : b));
                  try { await actie(); } finally { setBevestig(null); }
                }}
                disabled={bevestig.bezig}
                className="px-5 py-2 text-sm font-semibold transition-all hover:opacity-90 disabled:opacity-70"
                style={{ backgroundColor: bevestig.kleur, color: "#ffffff", fontFamily: "var(--font-inter)" }}
              >
                {bevestig.bezig ? "Bezig…" : bevestig.bevestigLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Informatieve melding (vervangt de browser-alert): één "Sluiten"-knop. */}
      {melding && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(0,19,55,0.45)" }}
          onClick={() => setMelding(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ backgroundColor: "#ffffff", width: "100%", maxWidth: "440px", border: "1px solid rgba(0,19,55,0.1)", boxShadow: "0 24px 60px rgba(0,19,55,0.28)" }}
          >
            <div className="px-6 pt-6 pb-3 flex items-start gap-3">
              <span
                className="flex items-center justify-center"
                style={{ width: 40, height: 40, borderRadius: 999, backgroundColor: `${meldingKleur}18`, flexShrink: 0 }}
              >
                <AlertTriangle size={18} style={{ color: meldingKleur }} />
              </span>
              <p className="text-base font-bold mt-1" style={{ color: "#001337", fontFamily: "var(--font-inter)" }}>
                {melding.titel}
              </p>
            </div>
            <div className="px-6 pb-5">
              <p className="text-sm" style={{ color: "rgba(0,19,55,0.7)", fontFamily: "var(--font-inter)", lineHeight: 1.6 }}>
                {melding.tekst}
              </p>
            </div>
            <div className="px-6 py-4 flex justify-end" style={{ borderTop: "1px solid rgba(0,19,55,0.06)", backgroundColor: "rgba(0,19,55,0.02)" }}>
              <button
                onClick={() => setMelding(null)}
                className="px-5 py-2 text-sm font-semibold transition-all hover:opacity-90"
                style={{ backgroundColor: meldingKleur, color: "#ffffff", fontFamily: "var(--font-inter)" }}
              >
                Sluiten
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );

  /**
   * Postcode plus huisnummer omzetten naar straat en plaats.
   *
   * Een adres van een rijbewijs overtypen gaat net iets te vaak mis — een straatnaam met
   * een spatie erin, een plaatsnaam met een letter te weinig. Op een factuur is dat geen
   * schoonheidsfoutje: die moet kloppen voor de administratie van allebei de partijen.
   *
   * Het huisnummer haalt hij uit wat er al in het adresveld staat, want daar typ je het
   * toch in. Levert het niets op, dan gebeurt er niets en typ je het gewoon zelf.
   */
  const zoekAdres = async () => {
    const pc = form.klant_postcode.replace(/\s+/g, "").toUpperCase();
    if (!/^[1-9][0-9]{3}[A-Z]{2}$/.test(pc)) return;
    const nummer = form.klant_adres.match(/\d+\s*[a-zA-Z]?/)?.[0]?.trim() ?? "";
    setAdresStatus("bezig");
    try {
      const res = await fetch(`/api/admin/adres?postcode=${encodeURIComponent(pc)}&nummer=${encodeURIComponent(nummer)}`);
      if (!res.ok) { setAdresStatus("mislukt"); return; }
      const d = await res.json();
      if (!d.gevonden) { setAdresStatus("onbekend"); return; }
      setForm((f) => ({
        ...f,
        // Alleen aanvullen wat de dienst zeker weet. Stond er al een huisnummer, dan blijft
        // dat staan -- die weet jij beter dan een register dat op de postcode zoekt.
        klant_adres: `${d.straat} ${nummer || d.huisnummer}`.trim(),
        klant_postcode: d.postcode || f.klant_postcode,
        klant_stad: d.stad || f.klant_stad,
      }));
      setAdresStatus("gevonden");
    } catch {
      setAdresStatus("mislukt");
    }
  };

  // ── Nieuwe factuur ──────────────────────────────────────────
  if (view === "nieuw") {
    const secties: { titel: string; velden: { label: string; field: keyof FactuurForm; col?: number }[] }[] = [
      {
        titel: "Klantgegevens",
        velden: [
          { label: "Volledige naam", field: "klant_naam", col: 2 },
          { label: "Adres", field: "klant_adres", col: 2 },
          { label: "Postcode", field: "klant_postcode" },
          { label: "Stad", field: "klant_stad" },
          { label: "E-mailadres", field: "klant_email" },
          { label: "Telefoonnummer", field: "klant_telefoon" },
        ],
      },
      {
        titel: "Voertuig",
        velden: [
          { label: "Merk", field: "auto_merk" },
          { label: "Model", field: "auto_model" },
          { label: "Bouwjaar", field: "auto_bouwjaar" },
          { label: "Kenteken", field: "auto_kenteken" },
          { label: "Kilometerstand", field: "auto_km" },
          { label: "Kleur", field: "auto_kleur" },
          { label: "VIN-nummer", field: "auto_vin", col: 2 },
        ],
      },
    ];

    return (
      <div>
        <PageHeader
          title={bewerkFactuur ? `Bewerken: ${bewerkFactuur.factuur_nr}` : "Nieuwe factuur"}
          subtitle={bewerkFactuur ? "Wijzig de gegevens en sla op — factuurnummer blijft ongewijzigd" : "Vul de gegevens in en genereer de factuur"}
          action={
            <button
              onClick={() => { setView("lijst"); setForm(LEEG_FORM); setRegels(LEEG_REGELS); setBewerkFactuur(null); setAutoKeuze(null); setAutoZoek(""); setFout(null); }}
              className="text-xs px-4 py-2 transition-all hover:opacity-70"
              style={{ border: "1px solid rgba(0,19,55,0.15)", color: "#001337", fontFamily: "var(--font-inter)" }}
            >
              ← Annuleer
            </button>
          }
        />
        <div className="p-4 md:p-8 md:max-w-[720px]">
          {fout && (
            <div className="mb-5 px-4 py-3 text-sm" style={{ backgroundColor: "#fee2e2", border: "1px solid #fecaca", color: "#b91c1c", fontFamily: "var(--font-inter)", lineHeight: 1.6 }}>
              <strong>Fout:</strong> {fout}
            </div>
          )}

          {/* Autokiezer: klik de verkochte auto aan en de voertuiggegevens +
              verkoopprijs worden ingevuld. Scheelt overtypen of AI-vragen. */}
          {(() => {
            const zoek = autoZoek.trim().toLowerCase();
            // Volgorde: verkochte auto's eerst, en daarbinnen de laatst verkochte
            // bovenaan (op verkoopdatum). Auto's zonder verkoopdatum en niet-verkochte
            // vallen terug op nieuwste-id. verkocht_op is een ISO-datum.
            const verkoopTijd = (a: VerkoopAuto) => {
              if (!a.verkocht_op) return 0;
              const t = new Date(a.verkocht_op).getTime();
              return Number.isNaN(t) ? 0 : t;
            };
            const gesorteerd = [...autos].sort((a, b) => {
              const av = a.verkocht ? 1 : 0;
              const bv = b.verkocht ? 1 : 0;
              if (av !== bv) return bv - av;              // verkocht eerst
              const at = verkoopTijd(a), bt = verkoopTijd(b);
              if (at !== bt) return bt - at;              // laatst verkocht bovenaan
              return b.id - a.id;                          // gelijk → nieuwste toegevoegd
            });
            const zichtbaar = zoek
              ? gesorteerd.filter((a) =>
                  `${a.merk ?? ""} ${a.model ?? ""} ${a.kenteken ?? ""} ${a.vin ?? ""}`.toLowerCase().includes(zoek)
                )
              : gesorteerd;
            return (
              <div className="mb-5" style={{ backgroundColor: "#ffffff", border: "1px solid rgba(29,78,216,0.25)" }}>
                <div className="px-5 py-3 flex items-center justify-between gap-3 flex-wrap" style={{ borderBottom: "1px solid rgba(0,19,55,0.06)", backgroundColor: "rgba(29,78,216,0.05)" }}>
                  <div className="flex items-center gap-2">
                    <Car size={14} style={{ color: "#1d4ed8" }} />
                    <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "#1d4ed8", fontFamily: "var(--font-inter)" }}>
                      Auto uit voorraad kiezen
                    </p>
                  </div>
                  {autos.length > 4 && (
                    <input
                      type="text"
                      value={autoZoek}
                      onChange={(e) => setAutoZoek(e.target.value)}
                      placeholder="Zoek op merk, model, kenteken of VIN…"
                      className="px-3 py-1.5 text-xs outline-none"
                      style={{ ...veldStijl, minWidth: "220px", flex: "1 1 220px" }}
                    />
                  )}
                </div>
                <div className="px-5 pt-3">
                  <p className="text-xs" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)", lineHeight: 1.5 }}>
                    Klik op de auto die je hebt verkocht — merk, model, bouwjaar, kenteken, km, kleur, prijs én het chassisnummer worden automatisch ingevuld. Staat het VIN niet bij de auto, dan blijft dat ene veld rood: vul het dan bij de auto in, dan heb je het voortaan meteen.
                  </p>
                </div>
                <div className="p-3 md:p-4 flex flex-col gap-2" style={{ maxHeight: "280px", overflowY: "auto" }}>
                  {autos.length === 0 ? (
                    <p className="px-2 py-3 text-xs" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                      Geen auto&apos;s in de voorraad gevonden — vul de gegevens hieronder handmatig in.
                    </p>
                  ) : zichtbaar.length === 0 ? (
                    <p className="px-2 py-3 text-xs" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                      Geen auto gevonden voor &ldquo;{autoZoek}&rdquo;.
                    </p>
                  ) : (
                    zichtbaar.map((a) => {
                      const actief = autoKeuze === a.id;
                      const foto = a.fotos?.[0];
                      return (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => kiesAuto(a)}
                          className="flex items-center gap-3 px-2.5 py-2 text-left transition-all hover:opacity-90"
                          style={{
                            border: `1px solid ${actief ? "#1d4ed8" : "rgba(0,19,55,0.1)"}`,
                            backgroundColor: actief ? "rgba(29,78,216,0.06)" : "#ffffff",
                          }}
                        >
                          <div style={{ width: "52px", height: "40px", flexShrink: 0, backgroundColor: "rgba(0,19,55,0.05)", overflow: "hidden", position: "relative" }}>
                            {foto ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={foto}
                                alt=""
                                style={{ width: "100%", height: "100%", objectFit: "cover" }}
                                // Levert de opslag hem niet, dan blijft het lege vlakje staan;
                                // dat oogt rustiger dan het kapotte-plaatje icoontje.
                                onError={(e) => { e.currentTarget.style.display = "none"; }}
                              />
                            ) : (
                              <span className="flex items-center justify-center w-full h-full">
                                <Car size={16} style={{ color: "rgba(0,19,55,0.25)" }} />
                              </span>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold truncate" style={{ color: "#001337", fontFamily: "var(--font-inter)" }}>
                              {a.merk} {a.model}
                            </p>
                            <p className="text-[11px] truncate" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                              {[a.bouwjaar || null, a.kenteken || null, a.prijs ? `€ ${a.prijs.toLocaleString("nl-NL")}` : null].filter(Boolean).join(" · ")}
                            </p>
                          </div>
                          {a.verkocht && (
                            <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5" style={{ backgroundColor: "#dcfce7", color: "#15803d" }}>
                              Verkocht
                            </span>
                          )}
                          {actief && <CheckCircle2 size={16} style={{ color: "#1d4ed8", flexShrink: 0 }} />}
                        </button>
                      );
                    })
                  )}
                </div>
                {autoKeuze !== null && (
                  <div className="px-5 py-2.5 text-[11px] font-medium flex items-center gap-1.5" style={{ borderTop: "1px solid rgba(0,19,55,0.06)", color: "#15803d", fontFamily: "var(--font-inter)" }}>
                    <CheckCircle2 size={13} />{" "}
                    {form.auto_vin.trim()
                      ? "Gegevens overgenomen, chassisnummer erbij — controleer ze hieronder."
                      : "Gegevens overgenomen — controleer ze hieronder en vul het VIN nog in."}
                  </div>
                )}
              </div>
            );
          })()}

          {secties.map(({ titel, velden }) => (
            <div key={titel} className="mb-5" style={{ backgroundColor: "#ffffff", border: "1px solid rgba(0,19,55,0.07)", borderRadius: "var(--radius-card)" }}>
              <div className="px-5 py-3 flex items-center justify-between" style={{ borderBottom: "1px solid rgba(0,19,55,0.06)", backgroundColor: "rgba(0,19,55,0.02)" }}>
                <p className="text-[10px] font-bold uppercase tracking-wider" style={labelStijl}>{titel}</p>
                {titel === "Klantgegevens" && adresStatus === "bezig" && (
                  <span className="text-[10px] flex items-center gap-1.5" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                    <span className="inline-block w-2.5 h-2.5 rounded-full border border-current border-t-transparent animate-spin" />
                    Adres opzoeken...
                  </span>
                )}
                {titel === "Klantgegevens" && adresStatus === "gevonden" && (
                  <span className="text-[10px]" style={{ color: "#15803d", fontFamily: "var(--font-inter)" }}>
                    ✓ Adres gevonden
                  </span>
                )}
                {titel === "Klantgegevens" && adresStatus === "onbekend" && (
                  <span className="text-[10px]" style={{ color: "#b45309", fontFamily: "var(--font-inter)" }}>
                    Postcode niet gevonden — vul het adres zelf in
                  </span>
                )}
                {titel === "Voertuig" && rdwLaden && (
                  <span className="text-[10px] flex items-center gap-1.5" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                    <span className="inline-block w-2.5 h-2.5 rounded-full border border-current border-t-transparent animate-spin" />
                    RDW ophalen...
                  </span>
                )}
                {titel === "Voertuig" && !rdwLaden && rdwStatus === "gevonden" && (
                  <span className="text-[10px]" style={{ color: "#15803d", fontFamily: "var(--font-inter)" }}>
                    ✓ Gevonden via RDW
                  </span>
                )}
                {titel === "Voertuig" && !rdwLaden && rdwStatus === "niet_gevonden" && (
                  <span className="text-[10px]" style={{ color: "#b91c1c", fontFamily: "var(--font-inter)" }}>
                    Kenteken niet gevonden
                  </span>
                )}
              </div>
              <div className="p-4 md:p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {velden.map(({ label, field, col }) => {
                  const vinVeld = field === "auto_vin";
                  const vinLeeg = vinVeld && !form.auto_vin.trim();
                  return (
                    <div key={field} style={{ gridColumn: col ? `span ${col}` : undefined }}>
                      <label className="block text-[10px] font-semibold uppercase tracking-wider mb-1.5" style={labelStijl}>
                        {label}
                        {vinLeeg && (
                          <span style={{ color: "#b91c1c", textTransform: "none", fontWeight: 600 }} className="ml-1">
                            — Let op: vergeet dit niet in te voeren
                          </span>
                        )}
                      </label>
                      <input
                        type="text"
                        {...inp(field)}
                        // Zoeken zodra je uit het postcodeveld klikt. Niet tijdens het
                        // typen: dan vuurt hij zes keer op een halve postcode.
                        onBlur={field === "klant_postcode" ? zoekAdres : undefined}
                        placeholder={
                          vinVeld
                            ? "Chassisnummer (17 tekens)"
                            : field === "klant_postcode"
                              ? "1234 AB — straat en plaats worden opgezocht"
                              : field === "klant_adres"
                                ? "Straat en huisnummer"
                                : undefined
                        }
                        className="w-full px-3 py-2 text-sm outline-none"
                        style={vinLeeg ? { ...veldStijl, border: "1px solid #fca5a5", backgroundColor: "#fff5f5" } : veldStijl}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          ))}

          {/* Financieel */}
          <div className="mb-5" style={{ backgroundColor: "#ffffff", border: "1px solid rgba(0,19,55,0.07)", borderRadius: "var(--radius-card)" }}>
            <div className="px-5 py-3" style={{ borderBottom: "1px solid rgba(0,19,55,0.06)", backgroundColor: "rgba(0,19,55,0.02)" }}>
              <p className="text-[10px] font-bold uppercase tracking-wider" style={labelStijl}>Financieel</p>
            </div>
            <div className="p-5 grid grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider mb-1.5" style={labelStijl}>Verkoopprijs (€)</label>
                <input type="number" {...inp("verkoopprijs")} className="w-full px-3 py-2 text-sm outline-none" style={veldStijl} />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider mb-1.5" style={labelStijl}>BTW type</label>
                <Dropdown
                  value={form.btw_type}
                  onChange={(v) => setForm((p) => ({ ...p, btw_type: v }))}
                  options={[
                    { value: "marge", label: "Margeregeling (geen BTW)" },
                    { value: "21", label: "21% BTW" },
                  ]}
                  className="px-3 py-2"
                  style={{ backgroundColor: "#fafafa" }}
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider mb-1.5" style={labelStijl}>Betaalwijze</label>
                <Dropdown
                  value={form.betaalwijze}
                  onChange={(v) => setForm((p) => ({ ...p, betaalwijze: v }))}
                  options={[
                    { value: "bank", label: "Bankoverschrijving" },
                    { value: "contant", label: "Contant" },
                  ]}
                  className="px-3 py-2"
                  style={{ backgroundColor: "#fafafa" }}
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider mb-1.5" style={labelStijl}>Factuurdatum</label>
                <input type="text" {...inp("datum")} className="w-full px-3 py-2 text-sm outline-none" style={veldStijl} />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider mb-1.5" style={labelStijl}>Vervaldatum</label>
                <input type="text" {...inp("vervaldatum")} placeholder="bijv. 30-05-2026" className="w-full px-3 py-2 text-sm outline-none" style={veldStijl} />
              </div>
            </div>
          </div>

          {/* Extra regels */}
          <div className="mb-5" style={{ backgroundColor: "#ffffff", border: "1px solid rgba(0,19,55,0.07)", borderRadius: "var(--radius-card)" }}>
            <div className="px-5 py-3" style={{ borderBottom: "1px solid rgba(0,19,55,0.06)", backgroundColor: "rgba(0,19,55,0.02)" }}>
              <p className="text-[10px] font-bold uppercase tracking-wider" style={labelStijl}>Extra regels (optioneel — bv. banden, garantie)</p>
            </div>
            <div className="p-5 flex flex-col gap-3">
              {regels.map((r, i) => (
                <div key={i} className="flex gap-3">
                  <div className="flex-1">
                    {i === 0 && <label className="block text-[10px] font-semibold uppercase tracking-wider mb-1.5" style={labelStijl}>Omschrijving</label>}
                    <input
                      type="text"
                      value={r.omschrijving}
                      onChange={(e) => setRegels((prev) => prev.map((x, j) => j === i ? { ...x, omschrijving: e.target.value } : x))}
                      placeholder="bijv. Banden, Garantie, Service..."
                      className="w-full px-3 py-2 text-sm outline-none"
                      style={veldStijl}
                    />
                  </div>
                  <div style={{ width: "130px" }}>
                    {i === 0 && <label className="block text-[10px] font-semibold uppercase tracking-wider mb-1.5" style={labelStijl}>Prijs (€)</label>}
                    <input
                      type="number"
                      value={r.prijs}
                      onChange={(e) => setRegels((prev) => prev.map((x, j) => j === i ? { ...x, prijs: e.target.value } : x))}
                      placeholder="0"
                      className="w-full px-3 py-2 text-sm outline-none"
                      style={veldStijl}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Notitie */}
          <div className="mb-7" style={{ backgroundColor: "#ffffff", border: "1px solid rgba(0,19,55,0.07)", borderRadius: "var(--radius-card)" }}>
            <div className="px-5 py-3" style={{ borderBottom: "1px solid rgba(0,19,55,0.06)", backgroundColor: "rgba(0,19,55,0.02)" }}>
              <p className="text-[10px] font-bold uppercase tracking-wider" style={labelStijl}>Notitie (optioneel)</p>
            </div>
            <div className="p-5">
              <textarea
                {...inp("notitie")}
                rows={3}
                placeholder="Extra opmerkingen die op de factuur verschijnen..."
                className="w-full px-3 py-2 text-sm outline-none resize-none"
                style={{ ...veldStijl, lineHeight: 1.6 }}
              />
            </div>
          </div>

          <button
            onClick={sla}
            disabled={saving}
            className="px-8 py-3.5 text-sm font-semibold transition-all hover:opacity-90 disabled:opacity-50"
            style={{ backgroundColor: "#001337", color: "#ffffff", fontFamily: "var(--font-inter)" }}
          >
            {saving ? "Opslaan..." : bewerkFactuur ? "Wijzigingen opslaan" : "Factuur aanmaken & afdrukken"}
          </button>
        </div>
        {modals}
      </div>
    );
  }

  // ── Archief ─────────────────────────────────────────────────
  if (view === "archief") {
    const betaald = facturen.filter(f => f.status === "betaald");
    const jaren = [...new Set(betaald.map(f => f.datum.split("-").at(-1) ?? ""))].filter(Boolean).sort((a, b) => b.localeCompare(a));
    const actuelJaar = selectedJaar || jaren[0] || String(new Date().getFullYear());
    const jaarLijst = betaald
      .filter(f => f.datum.split("-").at(-1) === actuelJaar)
      .sort((a, b) => {
        const parse = (d: string) => { const p = d.split("-").map(Number); return new Date(p[2], p[1] - 1, p[0]).getTime(); };
        return parse(a.datum) - parse(b.datum);
      });
    const totalen = jaarLijst.reduce((acc, f) => {
      const t = berekenTotalen(f);
      return { omzet: acc.omzet + t.subtotaal, btw: acc.btw + t.btw, totaal: acc.totaal + t.eindtotaal };
    }, { omzet: 0, btw: 0, totaal: 0 });

    // Selectie: aangevinkte facturen, anders het hele jaar exporteren
    const geselecteerd = jaarLijst.filter(f => selectie.has(f.id));
    const exportLijst = geselecteerd.length ? geselecteerd : jaarLijst;
    const alleGeselecteerd = jaarLijst.length > 0 && geselecteerd.length === jaarLijst.length;
    const selectieTotaal = geselecteerd.reduce((s, f) => s + berekenTotalen(f).eindtotaal, 0);
    const toggleAlle = () => setSelectie(prev => {
      const n = new Set(prev);
      if (alleGeselecteerd) jaarLijst.forEach(f => n.delete(f.id));
      else jaarLijst.forEach(f => n.add(f.id));
      return n;
    });
    const toggleEen = (id: string) => setSelectie(prev => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });

    return (
      <div>
        <PageHeader
          title="Archief betaalde facturen"
          subtitle={`${betaald.length} betaalde facturen`}
          action={
            <div className="flex gap-2">
              <button
                onClick={() => exportFacturenExcel(exportLijst, actuelJaar)}
                disabled={exportLijst.length === 0 || exportBezig}
                className="flex items-center gap-2 px-4 py-2 text-xs font-semibold transition-all hover:opacity-80 disabled:opacity-40"
                style={{ backgroundColor: "#15803d", color: "#ffffff", fontFamily: "var(--font-inter)" }}
              >
                {exportBezig ? "Bezig…" : `Excel${geselecteerd.length ? ` (${geselecteerd.length})` : ""}`}
              </button>
              <button
                onClick={() => printJaaroverzicht(actuelJaar, exportLijst)}
                disabled={exportLijst.length === 0}
                className="flex items-center gap-2 px-4 py-2 text-xs font-semibold transition-all hover:opacity-80 disabled:opacity-40"
                style={{ border: "1px solid #001337", color: "#001337", fontFamily: "var(--font-inter)" }}
              >
                PDF{geselecteerd.length ? ` (${geselecteerd.length})` : ""}
              </button>
              <button
                onClick={() => setView("lijst")}
                className="px-4 py-2 text-xs font-semibold transition-all hover:opacity-70"
                style={{ border: "1px solid rgba(0,19,55,0.15)", color: "#001337", fontFamily: "var(--font-inter)" }}
              >
                ← Terug
              </button>
            </div>
          }
        />
        <div className="p-4 md:p-8">
          {betaald.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-28" style={{ backgroundColor: "#ffffff", border: "1px solid rgba(0,19,55,0.07)", borderRadius: "var(--radius-card)" }}>
              <p className="text-lg font-bold mt-5 mb-2" style={{ fontFamily: "var(--font-playfair)", color: "#001337" }}>Nog geen betaalde facturen</p>
              <p className="text-sm" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>Zet een factuur op &quot;Betaald&quot; om hem hier te zien.</p>
            </div>
          ) : (
            <>
              {/* Jaar tabs */}
              <div className="flex gap-1.5 mb-6 flex-wrap">
                {jaren.map(j => (
                  <button key={j} onClick={() => setSelectedJaar(j)}
                    className="px-4 py-2 text-sm font-semibold transition-all"
                    style={{
                      backgroundColor: actuelJaar === j ? "#001337" : "transparent",
                      color: actuelJaar === j ? "#ffffff" : "rgba(0,19,55,0.5)",
                      border: `1px solid ${actuelJaar === j ? "#001337" : "rgba(0,19,55,0.12)"}`,
                      fontFamily: "var(--font-inter)",
                    }}
                  >
                    {j} <span style={{ opacity: 0.6, fontSize: "11px" }}>({betaald.filter(f => f.datum.split("-").at(-1) === j).length})</span>
                  </button>
                ))}
              </div>

              {/* Statistieken */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
                {[
                  { label: "Facturen", value: String(jaarLijst.length) },
                  { label: "Omzet excl. BTW", value: `€ ${totalen.omzet.toLocaleString("nl-NL", { minimumFractionDigits: 2 })}` },
                  { label: "BTW totaal", value: `€ ${totalen.btw.toLocaleString("nl-NL", { minimumFractionDigits: 2 })}` },
                  { label: "Totaal incl. BTW", value: `€ ${totalen.totaal.toLocaleString("nl-NL", { minimumFractionDigits: 2 })}` },
                ].map(({ label, value }) => (
                  <div key={label} className="px-4 py-3" style={{ backgroundColor: "#ffffff", border: "1px solid rgba(0,19,55,0.07)", borderRadius: "var(--radius-card)" }}>
                    <p className="text-[10px] font-semibold uppercase tracking-wider mb-1" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>{label}</p>
                    <p className="text-base font-bold" style={{ color: "#001337", fontFamily: "var(--font-playfair)" }}>{value}</p>
                  </div>
                ))}
              </div>

              {/* Selectie-balk */}
              {jaarLijst.length > 0 && (
                <div className="flex items-center justify-between gap-3 mb-3 px-4 py-2.5" style={{ backgroundColor: geselecteerd.length ? "#f0fdf4" : "#ffffff", border: `1px solid ${geselecteerd.length ? "#86efac" : "rgba(0,19,55,0.07)"}` }}>
                  <p className="text-xs" style={{ color: "rgba(0,19,55,0.6)", fontFamily: "var(--font-inter)" }}>
                    {geselecteerd.length ? (
                      <><strong style={{ color: "#15803d" }}>{geselecteerd.length} geselecteerd</strong> · € {selectieTotaal.toLocaleString("nl-NL", { minimumFractionDigits: 2 })} — Excel/PDF exporteert alleen deze.</>
                    ) : (
                      "Vink facturen aan om alleen díe te exporteren. Niets aangevinkt = alle facturen van dit jaar."
                    )}
                  </p>
                  {geselecteerd.length > 0 && (
                    <button onClick={() => setSelectie(new Set())} className="text-xs font-semibold whitespace-nowrap transition-all hover:opacity-70" style={{ color: "#1d4ed8", fontFamily: "var(--font-inter)" }}>
                      Selectie wissen
                    </button>
                  )}
                </div>
              )}

              {/* Tabel */}
              {jaarLijst.length === 0 ? (
                <div className="flex items-center justify-center py-16" style={{ backgroundColor: "#ffffff", border: "1px solid rgba(0,19,55,0.07)", borderRadius: "var(--radius-card)" }}>
                  <p className="text-sm" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>Geen betaalde facturen in {actuelJaar}.</p>
                </div>
              ) : (
                <div style={{ backgroundColor: "#ffffff", border: "1px solid rgba(0,19,55,0.07)", overflowX: "auto" }}>
                  {/* minWidth zodat de brede tabel op mobiel horizontaal scrollt i.p.v. te
                      knijpen — de globale `* { max-width:100% }` zou 'm anders afkappen. */}
                  <table className="w-full" style={{ fontFamily: "var(--font-inter)", borderCollapse: "collapse", minWidth: 820 }}>
                    <thead>
                      <tr style={{ borderBottom: "1.5px solid #001337" }}>
                        <th className="px-3 py-3" style={{ width: "34px" }}>
                          <input type="checkbox" checked={alleGeselecteerd} onChange={toggleAlle} aria-label="Alles selecteren" style={{ width: 15, height: 15, cursor: "pointer", accentColor: "#001337" }} />
                        </th>
                        {["Factuur nr.", "Datum", "Klant", "Voertuig", "Betaling", "BTW-type", "Excl. BTW", "BTW", "Totaal"].map((h, i) => (
                          <th key={i} className={`px-3 py-3 ${i >= 6 ? "text-right" : i >= 4 ? "text-center" : "text-left"}`} style={{ fontSize: "10px", fontWeight: 700, letterSpacing: "1px", textTransform: "uppercase", color: "#001337", whiteSpace: "nowrap" }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {jaarLijst.map((f, i) => {
                        const t = berekenTotalen(f);
                        const voertuig = [f.auto_merk, f.auto_model].filter(Boolean).join(" ");
                        return (
                          <tr key={f.id} style={{ backgroundColor: selectie.has(f.id) ? "#eff6ff" : (i % 2 === 0 ? "#ffffff" : "#f8fafc"), borderBottom: "1px solid #f1f5f9" }}>
                            <td className="px-3 py-2.5" style={{ width: "34px" }}>
                              <input type="checkbox" checked={selectie.has(f.id)} onChange={() => toggleEen(f.id)} aria-label={`Selecteer ${f.factuur_nr}`} style={{ width: 15, height: 15, cursor: "pointer", accentColor: "#001337" }} />
                            </td>
                            <td className="px-3 py-2.5 text-xs font-semibold" style={{ color: "#001337", whiteSpace: "nowrap" }}>{f.factuur_nr}</td>
                            <td className="px-3 py-2.5 text-xs" style={{ color: "#475569", whiteSpace: "nowrap" }}>{f.datum}</td>
                            <td className="px-3 py-2.5 text-xs" style={{ color: "#1e293b" }}>{f.klant_naam || "—"}</td>
                            <td className="px-3 py-2.5 text-xs" style={{ color: "#475569" }}>
                              {voertuig || "—"}{f.auto_kenteken ? ` · ${f.auto_kenteken.toUpperCase()}` : ""}
                            </td>
                            <td className="px-3 py-2.5 text-xs text-center" style={{ color: "#475569" }}>{f.betaalwijze === "bank" ? "Bank" : "Contant"}</td>
                            <td className="px-3 py-2.5 text-xs text-center">
                              <span className="px-2 py-0.5 text-[10px] font-semibold" style={{ backgroundColor: f.btw_type === "21" ? "#dbeafe" : "#f1f5f9", color: f.btw_type === "21" ? "#1d4ed8" : "#64748b" }}>
                                {f.btw_type === "21" ? "21%" : "Marge"}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-xs text-right" style={{ color: "#475569", whiteSpace: "nowrap" }}>€ {t.subtotaal.toLocaleString("nl-NL", { minimumFractionDigits: 2 })}</td>
                            <td className="px-3 py-2.5 text-xs text-right" style={{ color: "#475569", whiteSpace: "nowrap" }}>{t.btw > 0 ? `€ ${t.btw.toLocaleString("nl-NL", { minimumFractionDigits: 2 })}` : "—"}</td>
                            <td className="px-3 py-2.5 text-xs text-right font-bold" style={{ color: "#001337", whiteSpace: "nowrap" }}>€ {t.eindtotaal.toLocaleString("nl-NL", { minimumFractionDigits: 2 })}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr style={{ borderTop: "2px solid #001337", backgroundColor: "#f8fafc" }}>
                        <td colSpan={7} className="px-3 py-3 text-xs font-bold" style={{ color: "#001337" }}>Totaal {jaarLijst.length} facturen</td>
                        <td className="px-3 py-3 text-xs font-bold text-right" style={{ color: "#001337", whiteSpace: "nowrap" }}>€ {totalen.omzet.toLocaleString("nl-NL", { minimumFractionDigits: 2 })}</td>
                        <td className="px-3 py-3 text-xs font-bold text-right" style={{ color: "#001337", whiteSpace: "nowrap" }}>€ {totalen.btw.toLocaleString("nl-NL", { minimumFractionDigits: 2 })}</td>
                        <td className="px-3 py-3 text-sm font-bold text-right" style={{ color: "#001337", whiteSpace: "nowrap" }}>€ {totalen.totaal.toLocaleString("nl-NL", { minimumFractionDigits: 2 })}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
        {modals}
      </div>
    );
  }

  // ── Periode filter ──────────────────────────────────────────
  const gefilterdeFacturen = facturen.filter((f) => {
    if (periode === "alles") return true;
    const [dag, maand, jaar] = (f.datum ?? "").split("-").map(Number);
    const datum = new Date(jaar, maand - 1, dag);
    const nu = new Date();
    if (periode === "week") {
      const weekGeleden = new Date(nu); weekGeleden.setDate(nu.getDate() - 7);
      return datum >= weekGeleden;
    }
    if (periode === "maand") {
      return datum.getMonth() === nu.getMonth() && datum.getFullYear() === nu.getFullYear();
    }
    if (periode === "kwartaal") {
      return Math.floor(datum.getMonth() / 3) === Math.floor(nu.getMonth() / 3) && datum.getFullYear() === nu.getFullYear();
    }
    if (periode === "jaar") {
      return datum.getFullYear() === nu.getFullYear();
    }
    return true;
  }).sort((a, b) => b.factuur_nr.localeCompare(a.factuur_nr)); // op nummer, nieuwste boven (ongeacht status)

  // ── Lijstweergave ───────────────────────────────────────────
  return (
    <div>
      <PageHeader
        title="Facturen"
        subtitle={`${gefilterdeFacturen.length} facturen`}
        action={
          <div className="flex gap-2">
            <button
              onClick={() => setView("archief")}
              className="flex items-center gap-2 px-4 py-2.5 text-sm font-semibold transition-all hover:opacity-80"
              style={{ border: "1px solid rgba(0,19,55,0.2)", color: "#001337", fontFamily: "var(--font-inter)" }}
            >
              Archief
              {facturen.filter(f => f.status === "betaald").length > 0 && (
                <span className="text-[10px] px-1.5 py-0.5 font-bold" style={{ backgroundColor: "#dcfce7", color: "#15803d" }}>
                  {facturen.filter(f => f.status === "betaald").length}
                </span>
              )}
            </button>
            <button
              onClick={() => { setBewerkFactuur(null); setForm(LEEG_FORM); setRegels(LEEG_REGELS); setAutoKeuze(null); setAutoZoek(""); setFout(null); setView("nieuw"); }}
              className="flex items-center gap-2 px-5 py-2.5 text-sm font-semibold transition-all hover:opacity-90"
              style={{ backgroundColor: "#001337", color: "#ffffff", fontFamily: "var(--font-inter)" }}
            >
              <Plus size={14} /> Nieuwe factuur
            </button>
          </div>
        }
      />
      <div className="p-4 md:p-8">
        {nieuwsteFactuur && (
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between px-4 py-3" style={{ backgroundColor: "#dcfce7", border: "1px solid #86efac", fontFamily: "var(--font-inter)" }}>
            <div>
              <p className="text-sm font-semibold" style={{ color: "#15803d" }}>
                Factuur {nieuwsteFactuur.factuur_nr} aangemaakt
              </p>
              <p className="text-xs" style={{ color: "#166534" }}>Klik op Afdrukken om de PDF te openen.</p>
            </div>
            <div className="flex gap-2 flex-wrap">
              <button
                onClick={() => printFactuur(nieuwsteFactuur)}
                className="px-4 py-2 text-xs font-semibold"
                style={{ backgroundColor: "#15803d", color: "#ffffff", fontFamily: "var(--font-inter)" }}
              >
                Afdrukken / PDF
              </button>
              <button
                onClick={() => verstuurMail(nieuwsteFactuur)}
                disabled={mailStatus[nieuwsteFactuur.id] === "laden"}
                className="px-4 py-2 text-xs font-semibold disabled:opacity-60"
                style={{ backgroundColor: (mailStatus[nieuwsteFactuur.id] === "ok" || nieuwsteFactuur.factuurmail_verstuurd_op) ? "#15803d" : "#1d4ed8", color: "#ffffff", fontFamily: "var(--font-inter)" }}
              >
                {mailStatus[nieuwsteFactuur.id] === "laden" ? "PDF maken..." : (mailStatus[nieuwsteFactuur.id] === "ok" || nieuwsteFactuur.factuurmail_verstuurd_op) ? "✓ Verstuurd" : "Verstuur per mail"}
              </button>
              <button
                onClick={() => setNieuwsteFactuur(null)}
                className="px-3 py-2 text-xs"
                style={{ color: "#15803d", border: "1px solid #86efac", fontFamily: "var(--font-inter)" }}
              >
                ✕
              </button>
            </div>
          </div>
        )}
        {/* Periode filter */}
        {!loading && facturen.length > 0 && (
          <div className="flex gap-1.5 mb-4 flex-wrap">
            {(["week", "maand", "kwartaal", "jaar", "alles"] as const).map((p) => (
              <button
                key={p}
                onClick={() => setPeriode(p)}
                className="px-3 py-1.5 text-xs font-semibold transition-all"
                style={{
                  backgroundColor: periode === p ? "#001337" : "transparent",
                  color: periode === p ? "#ffffff" : "rgba(0,19,55,0.4)",
                  border: `1px solid ${periode === p ? "#001337" : "rgba(0,19,55,0.12)"}`,
                  fontFamily: "var(--font-inter)",
                }}
              >
                {p === "kwartaal" ? "Kwrt." : p.charAt(0).toUpperCase() + p.slice(1)}
              </button>
            ))}
          </div>
        )}
        {loading ? (
          <div className="flex items-center justify-center py-24">
            <div className="w-6 h-6 rounded-full border-2 animate-spin" style={{ borderColor: "rgba(0,19,55,0.1)", borderTopColor: "#001337" }} />
          </div>
        ) : facturen.length === 0 ? (
          <div
            className="flex flex-col items-center justify-center py-28"
            style={{ backgroundColor: "#ffffff", border: "1px solid rgba(0,19,55,0.07)", borderRadius: "var(--radius-card)" }}
          >
            <FileText size={40} style={{ color: "rgba(0,19,55,0.1)" }} />
            <p className="text-lg font-bold mt-5 mb-2" style={{ fontFamily: "var(--font-playfair)", color: "#001337" }}>
              Nog geen facturen
            </p>
            <p className="text-sm mb-5 text-center" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
              Maak de eerste factuur aan via de knop rechtsboven.
            </p>
            <button
              onClick={() => setView("nieuw")}
              className="flex items-center gap-2 px-6 py-3 text-sm font-semibold"
              style={{ backgroundColor: "#001337", color: "#ffffff", fontFamily: "var(--font-inter)" }}
            >
              <Plus size={13} /> Eerste factuur aanmaken
            </button>
          </div>
        ) : gefilterdeFacturen.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20" style={{ backgroundColor: "#ffffff", border: "1px solid rgba(0,19,55,0.07)", borderRadius: "var(--radius-card)" }}>
            <FileText size={32} style={{ color: "rgba(0,19,55,0.1)" }} />
            <p className="text-sm font-semibold mt-4" style={{ color: "#001337", fontFamily: "var(--font-playfair)" }}>Geen facturen in deze periode</p>
            <p className="text-xs mt-1" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>Kies een andere periode of maak een nieuwe factuur aan.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {gefilterdeFacturen.map((f) => {
              const s = FACTUUR_STATUS[f.status] ?? FACTUUR_STATUS.concept;
              const isOpen = openId === f.id;
              return (
                <div
                  key={f.id}
                  style={{
                    backgroundColor: "#ffffff",
                    border: "1px solid rgba(0,19,55,0.07)",
                    borderRadius: "var(--radius-card)",
                    overflow: "hidden",
                  }}
                >
                  <button
                    onClick={() => setOpenId(isOpen ? null : f.id)}
                    className="w-full flex items-center gap-4 px-5 py-4 text-left transition-all hover:bg-gray-50"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <p className="text-sm font-bold" style={{ color: "#001337", fontFamily: "var(--font-playfair)" }}>
                          {f.factuur_nr} · {f.klant_naam || "Naamloos"}
                        </p>
                        <span
                          className="text-[10px] px-2 py-0.5 font-semibold"
                          style={{ backgroundColor: s.bg, color: s.color, fontFamily: "var(--font-inter)" }}
                        >
                          {s.label}
                        </span>
                      </div>
                      <p className="text-xs" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                        {[f.auto_merk, f.auto_model, f.auto_bouwjaar].filter(Boolean).join(" ")}
                        {f.auto_kenteken ? ` · ${f.auto_kenteken.toUpperCase()}` : ""}
                      </p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="text-sm font-bold" style={{ fontFamily: "var(--font-playfair)", color: "#001337" }}>
                        €{berekenTotalen(f).eindtotaal.toLocaleString("nl-NL")}
                      </p>
                      <p className="text-[10px]" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                        {f.datum} · {f.btw_type === "marge" ? "Marge" : "21% BTW"}
                      </p>
                    </div>
                    <span className="text-xs ml-2 flex-shrink-0" style={{ color: "rgba(0,19,55,0.62)" }}>
                      {isOpen ? "▲" : "▼"}
                    </span>
                  </button>

                  {isOpen && (
                    <div className="px-5 pb-5" style={{ borderTop: "1px solid rgba(0,19,55,0.06)" }}>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4">
                        <div>
                          <p className="text-xs font-bold mb-2 uppercase tracking-wider" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                            Details
                          </p>
                          <table className="w-full text-xs" style={{ fontFamily: "var(--font-inter)" }}>
                            <tbody>
                              {([
                                ["Klant", f.klant_naam],
                                ["Adres", [f.klant_adres, f.klant_postcode, f.klant_stad].filter(Boolean).join(", ")],
                                ["E-mail", f.klant_email],
                                ["Telefoon", f.klant_telefoon],
                                ["Voertuig", [f.auto_merk, f.auto_model, f.auto_bouwjaar].filter(Boolean).join(" ")],
                                ["Kenteken", f.auto_kenteken?.toUpperCase()],
                                ["KM-stand", f.auto_km ? `${parseInt(f.auto_km).toLocaleString("nl-NL")} km` : ""],
                              ] as [string, string][])
                                .filter(([, v]) => v)
                                .map(([label, val]) => (
                                  <tr key={label}>
                                    <td className="py-1 pr-3" style={{ color: "rgba(0,19,55,0.62)", width: "90px" }}>{label}</td>
                                    <td className="py-1 font-semibold" style={{ color: "#001337" }}>{val}</td>
                                  </tr>
                                ))}
                            </tbody>
                          </table>
                        </div>
                        <div>
                          <p className="text-xs font-bold mb-2 uppercase tracking-wider" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                            Status
                          </p>
                          <div className="flex flex-wrap gap-2 mb-4">
                            {Object.entries(FACTUUR_STATUS).map(([key, val]) => (
                              <button
                                key={key}
                                onClick={() => updateStatus(f.id, key)}
                                className="px-3 py-1 text-xs font-semibold transition-all"
                                style={{
                                  backgroundColor: f.status === key ? val.bg : "transparent",
                                  color: f.status === key ? val.color : "rgba(0,19,55,0.4)",
                                  border: `1px solid ${f.status === key ? val.color : "rgba(0,19,55,0.15)"}`,
                                  fontFamily: "var(--font-inter)",
                                }}
                              >
                                {val.label}
                              </button>
                            ))}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {/* Hoofdactie: afdrukken levert origineel + kopie */}
                            <button
                              onClick={() => printFactuur(f)}
                              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white transition-all duration-150 hover:-translate-y-0.5"
                              style={{ backgroundColor: "#001337", fontFamily: "var(--font-inter)", borderRadius: "var(--radius-control)", boxShadow: "0 6px 16px -8px rgba(0,19,55,0.5)" }}
                              title="Print een origineel (voor ons) én een kopie (voor de klant)"
                            >
                              <Printer size={14} />
                              Afdrukken
                              <span className="hidden sm:inline opacity-60 font-normal">· origineel + kopie</span>
                            </button>

                            <button
                              onClick={() => downloadFactuur(f)}
                              disabled={downloadStatus[f.id] === "laden"}
                              className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold transition-all duration-150 hover:-translate-y-0.5 disabled:opacity-60 disabled:translate-y-0"
                              style={{
                                backgroundColor: "#ffffff",
                                color: downloadStatus[f.id] === "ok" ? "#15803d" : "#334155",
                                border: `1px solid ${downloadStatus[f.id] === "ok" ? "#bbf7d0" : "rgba(0,19,55,0.15)"}`,
                                fontFamily: "var(--font-inter)",
                                borderRadius: "var(--radius-control)",
                              }}
                            >
                              <Download size={14} />
                              {downloadStatus[f.id] === "laden" ? "PDF maken..." : downloadStatus[f.id] === "ok" ? "Opgeslagen" : "PDF"}
                            </button>

                            {/* Scheiding tussen printen/opslaan en de mailacties */}
                            <span className="hidden sm:block self-stretch w-px my-0.5" style={{ backgroundColor: "rgba(0,19,55,0.1)" }} />

                            <button
                              onClick={() => verstuurMail(f)}
                              disabled={mailStatus[f.id] === "laden"}
                              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white transition-all duration-150 hover:-translate-y-0.5 disabled:opacity-60 disabled:translate-y-0"
                              style={{ backgroundColor: (mailStatus[f.id] === "ok" || f.factuurmail_verstuurd_op) ? "#15803d" : "#1d4ed8", fontFamily: "var(--font-inter)", borderRadius: "var(--radius-control)", boxShadow: "0 6px 16px -8px rgba(29,78,216,0.5)" }}
                            >
                              <Send size={14} />
                              {mailStatus[f.id] === "laden" ? "PDF maken..." : (mailStatus[f.id] === "ok" || f.factuurmail_verstuurd_op) ? "Verstuurd" : "Verstuur factuur"}
                            </button>

                            <button
                              onClick={() => verstuurBedankmail(f)}
                              disabled={bedankStatus[f.id] === "laden"}
                              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white transition-all duration-150 hover:-translate-y-0.5 disabled:opacity-60 disabled:translate-y-0"
                              style={{ backgroundColor: (bedankStatus[f.id] === "ok" || f.bedankmail_verstuurd_op) ? "#065f46" : "#047857", fontFamily: "var(--font-inter)", borderRadius: "var(--radius-control)", boxShadow: "0 6px 16px -8px rgba(4,120,87,0.5)" }}
                              title="Stuur de betaalde factuur met bedankje en reviewverzoek"
                            >
                              <MailCheck size={14} />
                              {bedankStatus[f.id] === "laden" ? "PDF maken..." : (bedankStatus[f.id] === "ok" || f.bedankmail_verstuurd_op) ? "Bedankt verstuurd" : "Bedankmail"}
                            </button>

                            {/* Reviewverzoek (sterren-mail): voor klanten die al langer geleden
                                kochten. Geen bijlage, raakt de factuurstatus niet. */}
                            <button
                              onClick={() => verstuurReviewmail(f)}
                              disabled={reviewStatus[f.id] === "laden"}
                              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white transition-all duration-150 hover:-translate-y-0.5 disabled:opacity-60 disabled:translate-y-0"
                              style={{ backgroundColor: (reviewStatus[f.id] === "ok" || f.reviewmail_verstuurd_op) ? "#8a6a0e" : "#b8860b", fontFamily: "var(--font-inter)", borderRadius: "var(--radius-control)", boxShadow: "0 6px 16px -8px rgba(184,134,11,0.5)" }}
                              title="Vraag de klant vriendelijk om een Google-review (sterren-mail, zonder factuur)"
                            >
                              <Star size={14} />
                              {reviewStatus[f.id] === "laden" ? "Versturen..." : (reviewStatus[f.id] === "ok" || f.reviewmail_verstuurd_op) ? "Review gevraagd" : "Vraag review"}
                            </button>

                            {/* Rechts, apart: bewerken (potlood) en verwijderen (prullenbak) */}
                            <div className="flex items-center gap-1.5 ml-auto">
                              <button
                                onClick={() => startBewerken(f)}
                                aria-label="Factuur bewerken"
                                title="Bewerken"
                                className="inline-flex items-center justify-center transition-all duration-150 hover:-translate-y-0.5"
                                style={{ width: 38, height: 38, color: "#001337", backgroundColor: "#ffffff", border: "1px solid rgba(0,19,55,0.15)", borderRadius: "var(--radius-control)" }}
                              >
                                <Pencil size={15} />
                              </button>
                              <button
                                onClick={() => verwijder(f.id)}
                                aria-label="Factuur verwijderen"
                                title="Verwijderen"
                                className="inline-flex items-center justify-center transition-all duration-150 hover:-translate-y-0.5"
                                style={{ width: 38, height: 38, color: "#b91c1c", backgroundColor: "#ffffff", border: "1px solid #fecaca", borderRadius: "var(--radius-control)" }}
                                onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = "#fef2f2"; }}
                                onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = "#ffffff"; }}
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </div>
                          {(f.factuurmail_verstuurd_op || f.bedankmail_verstuurd_op || f.reviewmail_verstuurd_op) && (
                            <div className="mt-3 flex flex-col gap-1">
                              {([
                                { veld: "factuurmail_verstuurd_op", label: "Factuurmail" },
                                { veld: "bedankmail_verstuurd_op", label: "Bedankmail" },
                                { veld: "reviewmail_verstuurd_op", label: "Reviewmail" },
                              ] as const).map(({ veld, label }) =>
                                f[veld] ? (
                                  <p key={veld} className="text-[11px] font-medium flex items-center gap-2 flex-wrap" style={{ color: "#15803d", fontFamily: "var(--font-inter)" }}>
                                    ✓ {label} verstuurd op {formatVerstuurd(f[veld])}
                                    <button
                                      onClick={() => draaiVerzendingTerug(f, veld)}
                                      className="underline transition-all hover:opacity-70"
                                      style={{ color: "rgba(0,19,55,0.62)" }}
                                    >
                                      Verzending terugdraaien
                                    </button>
                                  </p>
                                ) : null
                              )}
                            </div>
                          )}
                          {f.notitie && (
                            <div className="mt-4 p-3 text-xs" style={{ backgroundColor: "rgba(0,19,55,0.03)", border: "1px solid rgba(0,19,55,0.07)", color: "rgba(0,19,55,0.65)", fontFamily: "var(--font-inter)", lineHeight: 1.6 }}>
                              {f.notitie}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {modals}
    </div>
  );
}

// ── Marge Calculator ────────────────────────────────────────────
const STANDAARD_KOSTEN: KostenRegel[] = [
  { label: "APK keuring", bedrag: "" },
  { label: "Reparatie / onderhoud", bedrag: "" },
  { label: "Schoonmaak / polijsten", bedrag: "" },
];

// Dashboard-widget: compact dossier overzicht

// ── Interne helpers voor de calculators ─────────────────────────
function useCalculatorLogic(inkoopprijs: string, btwType: "marge" | "21", verkoopprijs: string, kosten: KostenRegel[]) {
  const n = (v: string) => parseFloat(v.replace(",", ".")) || 0;
  const inkoop = n(inkoopprijs);
  const verkoop = n(verkoopprijs);
  const totaalKosten = kosten.reduce((s, k) => s + n(k.bedrag), 0);
  const totaalKostprijs = inkoop + totaalKosten;

  let nettoWinst = 0, btwAfdracht = 0, breakEven = 0, verkoopExBtw = 0;

  if (btwType === "marge") {
    const marge = verkoop - totaalKostprijs;
    if (marge > 0) {
      btwAfdracht = Math.round((marge * 21) / 121 * 100) / 100;
      nettoWinst = Math.round((marge - btwAfdracht) * 100) / 100;
    } else { nettoWinst = marge; }
    breakEven = totaalKostprijs;
    verkoopExBtw = verkoop > 0 ? Math.round((verkoop / 1.21) * 100) / 100 : 0;
  } else {
    verkoopExBtw = Math.round((verkoop / 1.21) * 100) / 100;
    btwAfdracht = Math.round((verkoop - verkoopExBtw) * 100) / 100;
    nettoWinst = Math.round((verkoopExBtw - totaalKostprijs) * 100) / 100;
    breakEven = Math.round(totaalKostprijs * 1.21 * 100) / 100;
  }

  const winstPct = totaalKostprijs > 0 && verkoop > 0
    ? Math.round((nettoWinst / totaalKostprijs) * 1000) / 10 : 0;
  const fmt = (v: number) => v.toLocaleString("nl-NL", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const winststatus: "winst" | "verlies" | "neutraal" = nettoWinst > 0 ? "winst" : nettoWinst < 0 ? "verlies" : "neutraal";

  return { inkoop, verkoop, totaalKostprijs, nettoWinst, btwAfdracht, breakEven, verkoopExBtw, winstPct, fmt, winststatus, n };
}

// ── Calculator per auto (dossier beheer) ────────────────────────
function CalculatorContent({ autos = [], focus, onFocusGebruikt }: {
  autos?: Auto[];
  focus?: { dossierId?: number; autoId?: number } | null;
  onFocusGebruikt?: () => void;
} = {}) {
  const { vraag } = useDialoog();
  const [dossiers, setDossiers] = useState<Dossier[]>([]);
  const [actief, setActief] = useState<Dossier | null>(null);
  const [laden, setLaden] = useState(true);
  const [toonNieuw, setToonNieuw] = useState(false);
  const [nieuwNaam, setNieuwNaam] = useState("");
  const [mobileView, setMobileView] = useState<"lijst" | "detail">("lijst");
  const [opgeslagen, setOpgeslagen] = useState(false);
  const [periode, setPeriode] = useState<"alles" | "week" | "maand" | "kwartaal" | "jaar">("alles");
  const [dossierZoek, setDossierZoek] = useState("");
  // Verkochte auto's schuiven automatisch naar het archief; standaard toon je
  // wat er nog loopt, want daar stuur je op.
  const [dossierWeergave, setDossierWeergave] = useState<"lopend" | "archief" | "alle">("lopend");

  // Local edit state for the active dossier
  const [autoNaam, setAutoNaam] = useState("");
  const [inkoopprijs, setInkoopprijs] = useState("");
  const [btwType, setBtwType] = useState<"marge" | "21">("marge");
  const [verkoopprijs, setVerkoopprijs] = useState("");
  const [kosten, setKosten] = useState<KostenRegel[]>(STANDAARD_KOSTEN);

  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipSave = useRef(false);

  const openDossier = useCallback((d: Dossier) => {
    setActief(d);
    skipSave.current = true;
    setAutoNaam(d.auto_naam);
    setInkoopprijs(d.inkoop > 0 ? String(d.inkoop) : "");
    setBtwType(d.btw_type);
    setVerkoopprijs(d.verkoopprijs > 0 ? String(d.verkoopprijs) : "");
    setKosten(d.kosten.length > 0 ? [...d.kosten] : [...STANDAARD_KOSTEN]);
    setMobileView("detail");
  }, []);

  useEffect(() => {
    fetch("/api/admin/dossiers")
      .then((r) => (r.ok ? r.json() : []))
      .then((data: Dossier[]) => {
        setDossiers(data);
        setLaden(false);
      });
  }, []);

  // Kwam je hier via een knop met een focus-doel (bijv. vanuit de Boekhouding
  // "inkoop invullen"), open dan meteen dat dossier — op dossier-id, of anders op
  // de bijbehorende auto. Zodra het gebeurd is, melden we het terug zodat het
  // doel niet blijft plakken bij een volgende, gewone tabwissel.
  useEffect(() => {
    if (!focus || dossiers.length === 0) return;
    const d =
      (focus.dossierId != null && dossiers.find((x) => x.id === focus.dossierId)) ||
      (focus.autoId != null && dossiers.find((x) => x.auto_id === focus.autoId)) ||
      null;
    if (d) {
      // Toon ook het archief als het dossier daar staat, anders is het onzichtbaar.
      if (d.gearchiveerd) setDossierWeergave("alle");
      openDossier(d);
    }
    onFocusGebruikt?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, dossiers]);

  // Auto-save with 700ms debounce
  useEffect(() => {
    if (!actief) return;
    if (skipSave.current) { skipSave.current = false; return; }
    if (saveTimer.current) clearTimeout(saveTimer.current);
    const data = {
      auto_naam: autoNaam,
      inkoop: parseFloat(inkoopprijs.replace(",", ".")) || 0,
      btw_type: btwType,
      verkoopprijs: parseFloat(verkoopprijs.replace(",", ".")) || 0,
      kosten,
    };
    const id = actief.id;
    saveTimer.current = setTimeout(async () => {
      await fetch(`/api/admin/dossiers/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      setDossiers((prev) => prev.map((d) => (d.id === id ? { ...d, ...data } : d)));
      setOpgeslagen(true);
      setTimeout(() => setOpgeslagen(false), 2000);
    }, 700);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoNaam, inkoopprijs, btwType, verkoopprijs, kosten]);

  const maakNieuwDossier = async () => {
    if (!nieuwNaam.trim()) return;
    const res = await fetch("/api/admin/dossiers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ auto_naam: nieuwNaam.trim() }),
    });
    if (res.ok) {
      const d: Dossier = await res.json();
      setDossiers((prev) => [d, ...prev]);
      setNieuwNaam("");
      setToonNieuw(false);
    }
  };

  const verwijderDossier = async (id: number) => {
    const naam = dossiers.find((d) => d.id === id)?.auto_naam;
    if (!(await vraag({
      titel: naam ? `Dossier ${naam} verwijderen?` : "Dossier verwijderen?",
      tekst: "De inkoopprijs, alle kostenregels en de berekende winst van dit dossier gaan verloren. Dit kan niet ongedaan worden gemaakt.",
      bevestig: "Verwijderen",
      gevaar: true,
    }))) return;
    await fetch(`/api/admin/dossiers/${id}`, { method: "DELETE" });
    const rest = dossiers.filter((d) => d.id !== id);
    setDossiers(rest);
    if (actief?.id === id) {
      setActief(null);
      setMobileView("lijst");
    }
  };

  const addRegel = () => setKosten((p) => [...p, { label: "", bedrag: "" }]);
  const removeRegel = (i: number) => setKosten((p) => p.filter((_, j) => j !== i));
  const updateRegel = (i: number, f: "label" | "bedrag", v: string) =>
    setKosten((p) => p.map((k, j) => (j === i ? { ...k, [f]: v } : k)));

  const calc = useCalculatorLogic(inkoopprijs, btwType, verkoopprijs, kosten);

  const veld: React.CSSProperties = {
    border: "1px solid rgba(0,19,55,0.15)", color: "#001337",
    fontFamily: "var(--font-inter)", backgroundColor: "#fafafa", outline: "none",
  };

  // Quick winst for sidebar display
  const calcWinstSnel = (d: Dossier): number | null => {
    const k = d.inkoop + d.kosten.reduce((s, kk) => s + (parseFloat(kk.bedrag) || 0), 0);
    if (d.verkoopprijs <= 0) return null;
    if (d.btw_type === "marge") {
      const m = d.verkoopprijs - k;
      return m > 0 ? Math.round((m - (m * 21) / 121) * 100) / 100 : m;
    }
    const ex = Math.round((d.verkoopprijs / 1.21) * 100) / 100;
    return Math.round((ex - k) * 100) / 100;
  };

  const dossierTerm = dossierZoek.trim().toLowerCase();

  // Foto per dossier vinden: eerst op auto_id, anders op naam-match met de voorraad.
  // Zo zie je in de lijst meteen om welke auto het gaat, ook bij oudere dossiers zonder id.
  const fotoVoorDossier = (d: Dossier): string | undefined => {
    let auto = d.auto_id != null ? autos.find((a) => a.id === d.auto_id) : undefined;
    if (!auto && d.auto_naam) {
      const naam = d.auto_naam.toLowerCase();
      // Naam-match: het dossier bevat zowel merk als model van de voorraadauto.
      auto = autos.find((a) => naam.includes(a.merk.toLowerCase()) && naam.includes(a.model.toLowerCase()));
    }
    return auto?.fotos?.[0];
  };

  const gefilterdeDossiers = dossiers.filter((d) => {
    if (dossierTerm && !d.auto_naam.toLowerCase().includes(dossierTerm)) return false;
    if (dossierWeergave === "lopend" && d.gearchiveerd) return false;
    if (dossierWeergave === "archief" && !d.gearchiveerd) return false;
    if (periode === "alles") return true;
    const aangemaaktDatum = new Date(d.aangemaakt);
    const nu = new Date();
    if (periode === "week") {
      const weekGeleden = new Date(nu); weekGeleden.setDate(nu.getDate() - 7);
      return aangemaaktDatum >= weekGeleden;
    }
    if (periode === "maand") {
      return aangemaaktDatum.getMonth() === nu.getMonth() && aangemaaktDatum.getFullYear() === nu.getFullYear();
    }
    if (periode === "kwartaal") {
      const kwartaal = Math.floor(nu.getMonth() / 3);
      const kwartaalDatum = Math.floor(aangemaaktDatum.getMonth() / 3);
      return kwartaalDatum === kwartaal && aangemaaktDatum.getFullYear() === nu.getFullYear();
    }
    if (periode === "jaar") {
      return aangemaaktDatum.getFullYear() === nu.getFullYear();
    }
    return true;
  });

  // Summary stats across all dossiers
  const totaalNettoWinst = gefilterdeDossiers.reduce((s, d) => {
    const w = calcWinstSnel(d);
    return s + (w ?? 0);
  }, 0);
  const dossiersMetVerkoop = gefilterdeDossiers.filter((d) => d.verkoopprijs > 0);
  const fmtS = (v: number) => v.toLocaleString("nl-NL", { maximumFractionDigits: 0 });

  // Empty state before any dossiers
  if (!laden && dossiers.length === 0) {
    return (
      <div className="flex flex-col h-full">
        <PageHeader
          title="Winst per auto"
          subtitle="Per auto bijhouden"
          action={
            <button
              onClick={() => setToonNieuw((v) => !v)}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold transition-all hover:opacity-90"
              style={{ backgroundColor: "#001337", color: "#ffffff", fontFamily: "var(--font-inter)" }}
            >
              <Plus size={12} /> Nieuw dossier
            </button>
          }
        />
        {toonNieuw && (
          <div className="px-4 md:px-8 py-4" style={{ borderBottom: "1px solid rgba(0,19,55,0.07)", backgroundColor: "#fff" }}>
            <div className="flex gap-2 max-w-sm">
              <input
                autoFocus
                type="text"
                value={nieuwNaam}
                onChange={(e) => setNieuwNaam(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") maakNieuwDossier();
                  if (e.key === "Escape") setToonNieuw(false);
                }}
                placeholder="bijv. Fiat 500 1.2 Lounge"
                className="flex-1 px-3 py-2 text-sm"
                style={veld}
              />
              <button
                onClick={maakNieuwDossier}
                className="px-4 py-2 text-xs font-semibold transition-all hover:opacity-90"
                style={{ backgroundColor: "#001337", color: "#ffffff", fontFamily: "var(--font-inter)" }}
              >
                Aanmaken
              </button>
            </div>
          </div>
        )}
        <div className="flex flex-col items-center justify-center flex-1 p-8">
          <div
            className="flex items-center justify-center w-20 h-20 mb-6"
            style={{ backgroundColor: "rgba(0,19,55,0.04)", borderRadius: "50%" }}
          >
            <Calculator size={36} style={{ color: "rgba(0,19,55,0.18)" }} />
          </div>
          <h3 className="text-xl font-bold mb-2" style={{ fontFamily: "var(--font-playfair)", color: "#001337" }}>
            Bereken je marge
          </h3>
          <p className="text-sm text-center max-w-xs mb-6" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)", lineHeight: 1.7 }}>
            Maak een dossier aan per auto om inkoop, kosten en verkoopprijs bij te houden. Je ziet meteen wat je netto overhoudt na BTW.
          </p>
          <button
            onClick={() => setToonNieuw(true)}
            className="flex items-center gap-2 px-5 py-2.5 text-sm font-semibold transition-all hover:opacity-80"
            style={{ backgroundColor: "#001337", color: "#ffffff", fontFamily: "var(--font-inter)" }}
          >
            <Plus size={14} /> Eerste dossier aanmaken
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <PageHeader
        title="Winst per auto"
        subtitle={actief ? (autoNaam || actief.auto_naam || "Dossier") : "Per auto bijhouden"}
        action={
          <div className="flex items-center gap-3">
            {opgeslagen && (
              <span className="text-[11px] hidden md:inline" style={{ color: "#15803d", fontFamily: "var(--font-inter)" }}>
                Opgeslagen ✓
              </span>
            )}
            <button
              onClick={() => { setToonNieuw((v) => !v); setNieuwNaam(""); }}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold transition-all hover:opacity-90"
              style={{ backgroundColor: "#001337", color: "#ffffff", fontFamily: "var(--font-inter)" }}
            >
              <Plus size={12} /> Nieuw dossier
            </button>
          </div>
        }
      />

      {/* Summary stats bar + periode filter */}
      <div
        className="px-4 md:px-6 py-2.5 flex items-center justify-between flex-shrink-0 gap-4 flex-wrap"
        style={{ borderBottom: "1px solid rgba(0,19,55,0.07)", backgroundColor: "#f8f9fb" }}
      >
        {/* Stats */}
        <div className="flex items-center gap-5 overflow-x-auto">
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <span className="text-xs font-bold" style={{ color: "#001337", fontFamily: "var(--font-inter)" }}>{gefilterdeDossiers.length}</span>
            <span className="text-[10px]" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>dossier{gefilterdeDossiers.length !== 1 ? "s" : ""}</span>
          </div>
          <div className="w-px h-3 flex-shrink-0" style={{ backgroundColor: "rgba(0,19,55,0.1)" }} />
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <span className="text-xs font-bold" style={{ color: dossiersMetVerkoop.length > 0 && totaalNettoWinst >= 0 ? "#15803d" : dossiersMetVerkoop.length > 0 ? "#b91c1c" : "#001337", fontFamily: "var(--font-inter)" }}>
              {dossiersMetVerkoop.length > 0 ? ((totaalNettoWinst >= 0 ? "+" : "−") + " €" + fmtS(Math.abs(totaalNettoWinst))) : "—"}
            </span>
            <span className="text-[10px]" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>netto winst</span>
          </div>
          <div className="w-px h-3 flex-shrink-0" style={{ backgroundColor: "rgba(0,19,55,0.1)" }} />
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <span className="text-xs font-bold" style={{ color: "#001337", fontFamily: "var(--font-inter)" }}>{dossiersMetVerkoop.length}</span>
            <span className="text-[10px]" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>verkopen</span>
          </div>
        </div>
        {/* Periode knoppen */}
        <div className="flex items-center gap-1 flex-shrink-0">
          {(["week", "maand", "kwartaal", "jaar", "alles"] as const).map((p) => (
            <button
              key={p}
              onClick={() => setPeriode(p)}
              className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide transition-all"
              style={{
                fontFamily: "var(--font-inter)",
                backgroundColor: periode === p ? "#001337" : "transparent",
                color: periode === p ? "#ffffff" : "rgba(0,19,55,0.4)",
                border: `1px solid ${periode === p ? "#001337" : "rgba(0,19,55,0.12)"}`,
              }}
            >
              {p === "kwartaal" ? "Kwrt." : p.charAt(0).toUpperCase() + p.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* ── Zijbalk: dossier lijst ── */}
        <aside
          className={`${mobileView === "detail" ? "hidden md:flex" : "flex"} flex-col flex-shrink-0 w-full md:w-[290px]`}
          style={{ borderRight: "1px solid rgba(0,19,55,0.08)", backgroundColor: "#f8f9fb" }}
        >
          {/* Zoeken + lopend/archief — bij tientallen dossiers is scrollen geen doen */}
          <div className="px-3 py-2.5 flex flex-col gap-2" style={{ borderBottom: "1px solid rgba(0,19,55,0.07)", backgroundColor: "#fff" }}>
            <div className="flex items-center gap-2">
              <Search size={12} style={{ color: "rgba(0,19,55,0.62)", flexShrink: 0 }} />
              <input
                value={dossierZoek}
                onChange={(e) => setDossierZoek(e.target.value)}
                placeholder="Zoek auto..."
                className="flex-1 min-w-0 text-[12px] outline-none bg-transparent"
                style={{ color: "#001337", fontFamily: "var(--font-inter)" }}
              />
            </div>
            <div className="flex items-center gap-1">
              {([
                { key: "lopend", label: "Lopend" },
                { key: "archief", label: "Archief" },
                { key: "alle", label: "Alle" },
              ] as const).map((w) => {
                const actiefFilter = dossierWeergave === w.key;
                const aantal = dossiers.filter((d) =>
                  w.key === "alle" ? true : w.key === "archief" ? d.gearchiveerd : !d.gearchiveerd
                ).length;
                return (
                  <button
                    key={w.key}
                    onClick={() => setDossierWeergave(w.key)}
                    className="flex-1 px-2 py-1 text-[10px] font-bold uppercase tracking-wide transition-all hover:opacity-80"
                    style={{
                      fontFamily: "var(--font-inter)",
                      backgroundColor: actiefFilter ? "#001337" : "transparent",
                      color: actiefFilter ? "#fff" : "rgba(0,19,55,0.4)",
                      border: `1px solid ${actiefFilter ? "#001337" : "rgba(0,19,55,0.12)"}`,
                    }}
                  >
                    {w.label} {aantal}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Nieuw dossier formulier */}
          {toonNieuw && (
            <div className="px-3 py-3" style={{ borderBottom: "1px solid rgba(0,19,55,0.07)", backgroundColor: "#fff" }}>
              <input
                autoFocus
                type="text"
                value={nieuwNaam}
                onChange={(e) => setNieuwNaam(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") maakNieuwDossier();
                  if (e.key === "Escape") setToonNieuw(false);
                }}
                placeholder="bijv. Fiat 500 1.2"
                className="w-full px-3 py-2 text-sm mb-2"
                style={veld}
              />
              <button
                onClick={maakNieuwDossier}
                className="w-full py-1.5 text-xs font-semibold transition-all hover:opacity-90"
                style={{ backgroundColor: "#001337", color: "#ffffff", fontFamily: "var(--font-inter)" }}
              >
                Aanmaken
              </button>
            </div>
          )}

          {/* Dossier lijst */}
          <div className="flex-1 overflow-y-auto">
            {laden ? (
              <p className="p-4 text-xs" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>Laden...</p>
            ) : gefilterdeDossiers.length === 0 ? (
              <div className="p-4 text-center">
                <p className="text-xs" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                  Geen dossiers in deze periode
                </p>
              </div>
            ) : (
              gefilterdeDossiers.map((d) => {
                const w = calcWinstSnel(d);
                const isActief = actief?.id === d.id;
                const foto = fotoVoorDossier(d);
                return (
                  <div
                    key={d.id}
                    className="group relative cursor-pointer transition-all"
                    style={{
                      borderLeft: `3px solid ${isActief ? "#001337" : "transparent"}`,
                      borderBottom: "1px solid rgba(0,19,55,0.05)",
                      backgroundColor: isActief ? "rgba(0,19,55,0.04)" : "transparent",
                    }}
                    onClick={() => openDossier(d)}
                    onMouseEnter={(e) => { if (!isActief) e.currentTarget.style.backgroundColor = "rgba(0,19,55,0.02)"; }}
                    onMouseLeave={(e) => { if (!isActief) e.currentTarget.style.backgroundColor = "transparent"; }}
                  >
                    <div className="flex items-center gap-3 px-3.5 py-2.5 pr-9">
                      {/* Thumbnail — zo zie je meteen om welke auto het gaat */}
                      <div className="relative flex-shrink-0 overflow-hidden flex items-center justify-center" style={{ width: 52, height: 39, backgroundColor: "#001337", borderRadius: 7 }}>
                        {foto ? (
                          <Image src={foto} alt="" fill sizes="52px" className="object-cover" />
                        ) : (
                          <Car size={15} style={{ color: "rgba(255,255,255,0.25)" }} />
                        )}
                      </div>
                      {/* Naam + inkoop + winst */}
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-bold truncate leading-tight" style={{ color: "#001337", fontFamily: "var(--font-playfair)" }}>
                          {d.auto_naam || "Naamloos"}
                        </p>
                        <p className="text-[10px] mt-0.5 truncate" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                          {d.inkoop > 0 ? ("Inkoop €" + d.inkoop.toLocaleString("nl-NL")) : "Inkoop —"}
                        </p>
                      </div>
                      {/* Winst-badge rechts */}
                      {w !== null ? (
                        <div className="flex-shrink-0 inline-flex items-center px-2 py-1"
                          style={{
                            backgroundColor: w > 0 ? "rgba(21,128,61,0.1)" : w < 0 ? "rgba(185,28,28,0.08)" : "rgba(0,19,55,0.05)",
                            borderRadius: 999,
                          }}>
                          <span className="text-[11px] font-bold" style={{ color: w > 0 ? "#15803d" : w < 0 ? "#b91c1c" : "rgba(0,19,55,0.4)", fontFamily: "var(--font-inter)" }}>
                            {w > 0 ? "+" : w < 0 ? "−" : ""}{"€" + Math.abs(w).toLocaleString("nl-NL", { maximumFractionDigits: 0 })}
                          </span>
                        </div>
                      ) : (
                        <span className="flex-shrink-0 text-[10px]" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>Geen verkoop</span>
                      )}
                    </div>
                    <button
                      onClick={(e) => { e.stopPropagation(); verwijderDossier(d.id); }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity p-1.5"
                      style={{ color: "rgba(0,19,55,0.62)" }}
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* ── Calculator paneel ── */}
        <div
          className={`${mobileView === "lijst" ? "hidden md:flex" : "flex"} flex-col flex-1 overflow-y-auto`}
        >
          {!actief ? (
            <div className="flex flex-col items-center justify-center flex-1 py-20 px-8">
              <Calculator size={36} style={{ color: "rgba(0,19,55,0.1)" }} />
              <p className="text-base font-bold mt-4 mb-2" style={{ color: "#001337", fontFamily: "var(--font-playfair)" }}>
                Selecteer een dossier
              </p>
              <p className="text-sm text-center" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                Kies een auto in de lijst links
              </p>
            </div>
          ) : (
            <div className="p-4 md:p-6">
              {/* Mobiel: terug knop */}
              <button
                className="flex items-center gap-1.5 text-xs mb-4 md:hidden transition-all hover:opacity-70"
                style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}
                onClick={() => setMobileView("lijst")}
              >
                ← Terug naar overzicht
              </button>

              {/* Auto-header met foto: laat zien om welke auto het dossier gaat */}
              {(() => {
                const detailFoto = fotoVoorDossier(actief);
                return (
                  <div
                    className="flex items-center gap-4 mb-5 p-4"
                    style={{ backgroundColor: "#ffffff", border: "1px solid rgba(0,19,55,0.07)", borderRadius: "var(--radius-card)" }}
                  >
                    <div className="relative flex-shrink-0 overflow-hidden flex items-center justify-center" style={{ width: 96, height: 72, backgroundColor: "#001337", borderRadius: "var(--radius-control, 10px)" }}>
                      {detailFoto ? (
                        <Image src={detailFoto} alt="" fill sizes="96px" className="object-cover" />
                      ) : (
                        <Car size={26} style={{ color: "rgba(255,255,255,0.25)" }} />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-lg font-bold truncate" style={{ color: "#001337", fontFamily: "var(--font-playfair)" }}>
                        {autoNaam || actief.auto_naam || "Naamloos dossier"}
                      </p>
                      <p className="text-xs mt-0.5" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                        {actief.inkoop > 0 ? `Inkoop €${actief.inkoop.toLocaleString("nl-NL")}` : "Nog geen inkoopprijs"}
                        {!detailFoto ? " · geen foto gekoppeld" : ""}
                      </p>
                    </div>
                  </div>
                );
              })()}

              <div className="flex flex-col lg:flex-row gap-6 lg:items-start">
                {/* Invoer */}
                <div className="flex flex-col gap-4 lg:flex-[3] min-w-0">
                  {/* Auto naam */}
                  <div style={{ backgroundColor: "#ffffff", border: "1px solid rgba(0,19,55,0.07)", borderRadius: "var(--radius-card, 14px)", overflow: "hidden" }}>
                    <div className="px-5 py-3" style={{ borderBottom: "1px solid rgba(0,19,55,0.06)", backgroundColor: "rgba(0,19,55,0.02)" }}>
                      <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>Auto</p>
                    </div>
                    <div className="p-5">
                      <input
                        type="text"
                        value={autoNaam}
                        onChange={(e) => setAutoNaam(e.target.value)}
                        placeholder="bijv. Fiat 500 1.2 Lounge"
                        className="w-full px-3 py-2.5 text-sm"
                        style={veld}
                      />
                    </div>
                  </div>

                  {/* Inkoop */}
                  <div style={{ backgroundColor: "#ffffff", border: "1px solid rgba(0,19,55,0.07)", borderRadius: "var(--radius-card, 14px)", overflow: "hidden" }}>
                    <div className="px-5 py-3" style={{ borderBottom: "1px solid rgba(0,19,55,0.06)", backgroundColor: "rgba(0,19,55,0.02)" }}>
                      <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>Inkoop</p>
                    </div>
                    <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[10px] font-semibold uppercase tracking-wider mb-1.5" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>Inkoopprijs (€)</label>
                        <input type="number" value={inkoopprijs} onChange={(e) => setInkoopprijs(e.target.value)}
                          placeholder="bijv. 8500" className="w-full px-3 py-2.5 text-sm" style={veld} />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold uppercase tracking-wider mb-1.5" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>BTW type</label>
                        <Dropdown
                          value={btwType}
                          onChange={(v) => setBtwType(v as "marge" | "21")}
                          options={[
                            { value: "marge", label: "Margeregeling (particulier)" },
                            { value: "21", label: "21% BTW (bedrijf)" },
                          ]}
                          className="px-3 py-2.5"
                        />
                      </div>
                      {btwType === "21" && (
                        <p className="col-span-full text-[10px] leading-relaxed" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                          Inkoopprijs excl. BTW invullen, verkoopprijs incl. BTW.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Kosten */}
                  <div style={{ backgroundColor: "#ffffff", border: "1px solid rgba(0,19,55,0.07)", borderRadius: "var(--radius-card, 14px)", overflow: "hidden" }}>
                    <div className="px-5 py-3" style={{ borderBottom: "1px solid rgba(0,19,55,0.06)", backgroundColor: "rgba(0,19,55,0.02)" }}>
                      <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>Extra kosten</p>
                    </div>
                    <div className="p-5 flex flex-col gap-3">
                      {kosten.map((k, i) => (
                        <div key={i} className="flex gap-2 items-center">
                          <input type="text" value={k.label} onChange={(e) => updateRegel(i, "label", e.target.value)}
                            placeholder="Omschrijving" className="flex-1 px-3 py-2 text-sm" style={veld} />
                          <div className="relative" style={{ width: "110px" }}>
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm pointer-events-none" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>€</span>
                            <input type="number" value={k.bedrag} onChange={(e) => updateRegel(i, "bedrag", e.target.value)}
                              placeholder="0" className="w-full pl-8 pr-3 py-2 text-sm" style={veld} />
                          </div>
                          <button onClick={() => removeRegel(i)} className="flex-shrink-0 p-2 transition-all hover:opacity-60" style={{ color: "rgba(0,19,55,0.62)" }}>
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                      <button onClick={addRegel} className="mt-1 flex items-center gap-1.5 text-xs transition-all hover:opacity-70"
                        style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                        <Plus size={12} /> Regel toevoegen
                      </button>
                    </div>
                  </div>

                  {/* Verkoopprijs */}
                  <div style={{ backgroundColor: "#ffffff", border: "1px solid rgba(0,19,55,0.07)", borderRadius: "var(--radius-card, 14px)", overflow: "hidden" }}>
                    <div className="px-5 py-3" style={{ borderBottom: "1px solid rgba(0,19,55,0.06)", backgroundColor: "rgba(0,19,55,0.02)" }}>
                      <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>Gewenste verkoopprijs</p>
                    </div>
                    <div className="p-5">
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm pointer-events-none" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>€</span>
                        <input type="number" value={verkoopprijs} onChange={(e) => setVerkoopprijs(e.target.value)}
                          placeholder={calc.breakEven > 0 ? ("Min. " + Math.ceil(calc.breakEven).toLocaleString("nl-NL") + " voor break-even") : "bijv. 11500"}
                          className="w-full pl-12 pr-3 py-2.5 text-sm" style={veld} />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Resultaten */}
                <div className="lg:w-[320px] flex flex-col gap-3">
                  {/* Kostprijsoverzicht */}
                  <div style={{ backgroundColor: "#ffffff", border: "1px solid rgba(0,19,55,0.07)", borderRadius: "var(--radius-card, 14px)", overflow: "hidden" }}>
                    <div className="px-5 py-3" style={{ borderBottom: "1px solid rgba(0,19,55,0.06)", backgroundColor: "rgba(0,19,55,0.02)" }}>
                      <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>Kostprijsoverzicht</p>
                    </div>
                    <div className="p-5">
                      <table className="w-full text-sm" style={{ fontFamily: "var(--font-inter)" }}>
                        <tbody>
                          <tr>
                            <td className="py-1.5" style={{ color: "rgba(0,19,55,0.62)" }}>Inkoopprijs</td>
                            <td className="py-1.5 text-right font-semibold" style={{ color: "#001337" }}>{calc.inkoop > 0 ? ("€ " + calc.fmt(calc.inkoop)) : "---"}</td>
                          </tr>
                          {kosten.filter((k) => calc.n(k.bedrag) > 0).map((k, i) => (
                            <tr key={i}>
                              <td className="py-1.5" style={{ color: "rgba(0,19,55,0.62)" }}>{k.label || "Kosten"}</td>
                              <td className="py-1.5 text-right font-semibold" style={{ color: "#001337" }}>{"€ " + calc.fmt(calc.n(k.bedrag))}</td>
                            </tr>
                          ))}
                          <tr style={{ borderTop: "1px solid rgba(0,19,55,0.08)" }}>
                            <td className="pt-3 pb-1 font-bold" style={{ color: "#001337" }}>Totale kostprijs</td>
                            <td className="pt-3 pb-1 text-right font-bold" style={{ color: "#001337" }}>{calc.totaalKostprijs > 0 ? ("€ " + calc.fmt(calc.totaalKostprijs)) : "---"}</td>
                          </tr>
                          {calc.breakEven > 0 && (
                            <tr>
                              <td className="py-1" style={{ color: "rgba(0,19,55,0.62)", fontSize: "11px" }}>Break-even verkoopprijs</td>
                              <td className="py-1 text-right" style={{ color: "rgba(0,19,55,0.62)", fontSize: "11px" }}>{"€ " + calc.fmt(calc.breakEven)}</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Resultaat */}
                  {calc.verkoop > 0 && (
                    <div style={{
                      backgroundColor: calc.winststatus === "winst" ? "#f0fdf4" : calc.winststatus === "verlies" ? "#fef2f2" : "#f8fafc",
                      border: ("1px solid " + (calc.winststatus === "winst" ? "#86efac" : calc.winststatus === "verlies" ? "#fecaca" : "rgba(0,19,55,0.07)")),
                    }}>
                      <div className="px-5 py-3" style={{
                        borderBottom: ("1px solid " + (calc.winststatus === "winst" ? "#bbf7d0" : calc.winststatus === "verlies" ? "#fecaca" : "rgba(0,19,55,0.06)")),
                        backgroundColor: calc.winststatus === "winst" ? "rgba(21,128,61,0.05)" : calc.winststatus === "verlies" ? "rgba(185,28,28,0.04)" : "rgba(0,19,55,0.02)",
                      }}>
                        <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>Resultaat</p>
                      </div>
                      <div className="p-5">
                        <table className="w-full text-sm" style={{ fontFamily: "var(--font-inter)" }}>
                          <tbody>
                            <tr>
                              <td className="py-1.5" style={{ color: "rgba(0,19,55,0.62)" }}>Verkoopprijs</td>
                              <td className="py-1.5 text-right font-semibold" style={{ color: "#001337" }}>{"€ " + calc.fmt(calc.verkoop)}</td>
                            </tr>
                            {btwType === "marge" && calc.verkoop > 0 && (
                              <tr>
                                <td className="py-1.5" style={{ color: "rgba(0,19,55,0.62)" }}>Bruto marge</td>
                                <td className="py-1.5 text-right font-semibold" style={{ color: "#001337" }}>{"€ " + calc.fmt(calc.verkoop - calc.totaalKostprijs)}</td>
                              </tr>
                            )}
                            {btwType === "21" && (
                              <tr>
                                <td className="py-1.5" style={{ color: "rgba(0,19,55,0.62)" }}>Excl. BTW</td>
                                <td className="py-1.5 text-right font-semibold" style={{ color: "#001337" }}>{"€ " + calc.fmt(calc.verkoopExBtw)}</td>
                              </tr>
                            )}
                            <tr>
                              <td className="py-1.5" style={{ color: "rgba(0,19,55,0.62)" }}>{btwType === "marge" ? "BTW afdragen (op marge)" : "BTW afdragen (21%)"}</td>
                              <td className="py-1.5 text-right font-semibold" style={{ color: calc.btwAfdracht > 0 ? "#b45309" : "rgba(0,19,55,0.55)" }}>
                                {calc.btwAfdracht > 0 ? ("− € " + calc.fmt(calc.btwAfdracht)) : "€ 0,00"}
                              </td>
                            </tr>
                            <tr style={{ borderTop: ("2px solid " + (calc.winststatus === "winst" ? "#86efac" : calc.winststatus === "verlies" ? "#fecaca" : "rgba(0,19,55,0.12)")) }}>
                              <td className="pt-3 font-bold text-base" style={{ color: "#001337" }}>Netto winst</td>
                              <td className="pt-3 text-right font-bold text-base" style={{ color: calc.winststatus === "winst" ? "#15803d" : calc.winststatus === "verlies" ? "#b91c1c" : "#001337" }}>
                                {(calc.nettoWinst >= 0 ? "" : "- ") + "€ " + calc.fmt(Math.abs(calc.nettoWinst))}
                              </td>
                            </tr>
                            {calc.winstPct !== 0 && (
                              <tr>
                                <td style={{ color: "rgba(0,19,55,0.62)", fontSize: "11px" }}>Winstmarge</td>
                                <td className="text-right" style={{ color: calc.winstPct > 0 ? "#15803d" : "#b91c1c", fontSize: "11px", fontWeight: 600 }}>
                                  {(calc.winstPct > 0 ? "+" : "") + calc.winstPct + "%"}
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {calc.totaalKostprijs > 0 && calc.verkoop === 0 && (
                    <div className="px-4 py-3 text-xs" style={{ backgroundColor: "rgba(0,19,55,0.03)", border: "1px solid rgba(0,19,55,0.07)", color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)", lineHeight: 1.7 }}>
                      Vul een verkoopprijs in om je winst te berekenen.<br />
                      <strong style={{ color: "#001337" }}>{"Break-even: € " + calc.fmt(calc.breakEven)}</strong>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Kenteken Check Widget ────────────────────────────────────────
// Volledige RDW-respons (zie app/api/admin/rdw-lookup/route.ts)
type RdwResultaat = {
  kenteken: string; merk: string; model: string; bouwjaar: number | null;
  kleur: string; brandstof: string; bodytype: string; apk: string;
  vermogen: string; cilinderinhoud: string; aantalDeuren: string; aantalCilinders: string;
  catalogusprijs: number;
  voertuigsoort: string; handelsbenaming: string; variant: string; uitvoering: string;
  typegoedkeuring: string; inrichting: string; tweedeKleur: string;
  aantalZitplaatsen: string; aantalWielen: string;
  apkVervaldatum: string; datumEersteToelatingNL: string; datumTenaamstelling: string;
  eersteToelatingNederland: string;
  wamVerzekerd: boolean; tenaamstellenMogelijk: boolean; geexporteerd: boolean; taxiVerleden: boolean;
  tellerstandoordeel: string; tellerLogisch: boolean; jaarLaatsteTellerstand: string;
  openstaandeTerugroepactie: boolean; aantalTerugroepacties: number | null; aantalGebreken: number | null;
  brutoBpm: number | null; zuinigheidsclassificatie: string;
  massaLedig: number | null; massaRijklaar: number | null; maxMassa: number | null;
  trekgewichtGeremd: number | null; trekgewichtOngeremd: number | null;
  lengte: number | null; breedte: number | null; hoogte: number | null; wielbasis: number | null;
  topsnelheid: number | null; europeseCategorie: string; carrosserie: string;
  co2Uitstoot: number | null; emissiecode: string;
};

// Groen = goed nieuws, rood = let op. Zo zie je in één blik of een auto schoon is.
function Signaal({ ok, goedTekst, foutTekst }: { ok: boolean; goedTekst: string; foutTekst: string }) {
  return (
    <div
      className="flex items-center gap-2 px-3 py-2"
      style={{
        backgroundColor: ok ? "#f0fdf4" : "#fef2f2",
        border: `1px solid ${ok ? "#bbf7d0" : "#fecaca"}`,
      }}
    >
      {ok
        ? <CheckCircle2 size={13} style={{ color: "#15803d", flexShrink: 0 }} />
        : <AlertTriangle size={13} style={{ color: "#b91c1c", flexShrink: 0 }} />}
      <p className="text-[11px] font-semibold" style={{ color: ok ? "#15803d" : "#b91c1c", fontFamily: "var(--font-inter)" }}>
        {ok ? goedTekst : foutTekst}
      </p>
    </div>
  );
}

function KentekenWidget() {
  const [kenteken, setKenteken] = useState("");
  const [laden, setLaden] = useState(false);
  const [resultaat, setResultaat] = useState<RdwResultaat | null>(null);
  const [fout, setFout] = useState<string | null>(null);

  const zoek = async () => {
    if (!kenteken.trim()) return;
    setLaden(true);
    setResultaat(null);
    setFout(null);
    try {
      const res = await fetch(`/api/admin/rdw-lookup?kenteken=${encodeURIComponent(kenteken.trim())}`);
      const data = await res.json();
      if (res.ok && data?.merk) setResultaat(data as RdwResultaat);
      else setFout(data?.error ?? "Kenteken niet gevonden");
    } catch {
      setFout("Fout bij ophalen RDW-data");
    } finally {
      setLaden(false);
    }
  };

  const r = resultaat;
  const euro = (n: number | null | undefined) =>
    n != null && n > 0 ? `€${n.toLocaleString("nl-NL")}` : "";

  // Gegroepeerd zoals een kentekencheck: identiteit, techniek, maten, milieu.
  const groepen: { titel: string; velden: [string, string][] }[] = r ? [
    {
      titel: "Voertuig",
      velden: [
        ["Merk", r.merk],
        ["Model", r.model],
        ["Uitvoering", r.variant],
        ["Voertuigsoort", r.voertuigsoort],
        ["Carrosserie", r.carrosserie || r.inrichting],
        ["Kleur", [r.kleur, r.tweedeKleur].filter(Boolean).join(" / ")],
        ["Zitplaatsen", r.aantalZitplaatsen],
        ["Deuren", String(r.aantalDeuren ?? "")],
      ],
    },
    {
      titel: "Techniek",
      velden: [
        ["Brandstof", r.brandstof],
        ["Vermogen", r.vermogen],
        ["Cilinderinhoud", r.cilinderinhoud ? `${r.cilinderinhoud} L` : ""],
        ["Cilinders", String(r.aantalCilinders ?? "")],
        ["Topsnelheid", r.topsnelheid ? `${r.topsnelheid} km/u` : ""],
        ["Energielabel", r.zuinigheidsclassificatie],
        ["CO₂", r.co2Uitstoot ? `${r.co2Uitstoot} g/km` : ""],
        ["Emissieklasse", r.emissiecode],
      ],
    },
    {
      titel: "Datums & status",
      velden: [
        ["1e toelating", r.datumEersteToelatingNL],
        ["1e toelating NL", r.eersteToelatingNederland],
        ["Op naam sinds", r.datumTenaamstelling],
        ["APK geldig tot", r.apkVervaldatum],
        ["Tellerstand", r.tellerstandoordeel],
        ["Laatste telleraflezing", r.jaarLaatsteTellerstand],
        ["Catalogusprijs", euro(r.catalogusprijs)],
        ["Bruto BPM", euro(r.brutoBpm)],
      ],
    },
    {
      titel: "Massa & maten",
      velden: [
        ["Massa ledig", r.massaLedig ? `${r.massaLedig} kg` : ""],
        ["Massa rijklaar", r.massaRijklaar ? `${r.massaRijklaar} kg` : ""],
        ["Max. massa", r.maxMassa ? `${r.maxMassa} kg` : ""],
        ["Trekgewicht geremd", r.trekgewichtGeremd ? `${r.trekgewichtGeremd} kg` : ""],
        ["Trekgewicht ongeremd", r.trekgewichtOngeremd ? `${r.trekgewichtOngeremd} kg` : ""],
        ["Lengte × breedte", r.lengte && r.breedte ? `${r.lengte} × ${r.breedte} cm` : ""],
        ["Hoogte", r.hoogte ? `${r.hoogte} cm` : ""],
        ["Wielbasis", r.wielbasis ? `${r.wielbasis} cm` : ""],
      ],
    },
  ].map((g) => ({ titel: g.titel, velden: g.velden.filter(([, v]) => v) as [string, string][] }))
    .filter((g) => g.velden.length > 0)
    : [];

  return (
    <div style={{ backgroundColor: "#ffffff", border: "1px solid rgba(0,19,55,0.07)", borderRadius: "var(--radius-card)", boxShadow: "0 1px 2px rgba(0,19,55,0.04), 0 8px 24px -16px rgba(0,19,55,0.18)", overflow: "hidden" }}>
      <div className="px-5 py-4 flex items-center gap-2.5" style={{ borderBottom: "1px solid rgba(0,19,55,0.07)" }}>
        <div className="flex items-center justify-center" style={{ width: 28, height: 28, backgroundColor: "rgba(0,19,55,0.06)", borderRadius: 7 }}>
          <Search size={14} style={{ color: "#001337" }} />
        </div>
        <h2 className="text-sm font-bold" style={{ fontFamily: "var(--font-playfair)", color: "#001337" }}>Kenteken Check</h2>
        <span className="text-[10px] ml-auto" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
          Bron: RDW open data
        </span>
      </div>
      <div className="p-4">
        <div className="flex gap-2 mb-4">
          <input
            type="text"
            value={kenteken}
            onChange={(e) => setKenteken(e.target.value.toUpperCase())}
            onKeyDown={(e) => e.key === "Enter" && zoek()}
            placeholder="bijv. AB-123-C"
            className="flex-1 px-3 py-2 text-sm outline-none"
            style={{ border: "1px solid rgba(0,19,55,0.15)", color: "#001337", fontFamily: "var(--font-inter)", backgroundColor: "#fafafa" }}
          />
          <button
            type="button"
            onClick={zoek}
            disabled={laden}
            className="px-5 py-2 text-sm font-semibold transition-all hover:opacity-80 disabled:opacity-50"
            style={{ backgroundColor: "#001337", color: "#ffffff", fontFamily: "var(--font-inter)" }}
          >
            {laden ? "Zoeken..." : "Zoek"}
          </button>
        </div>

        {fout && (
          <p className="text-xs" style={{ color: "#b91c1c", fontFamily: "var(--font-inter)" }}>{fout}</p>
        )}

        {r && (
          <>
            {/* Kop met kenteken */}
            <div className="flex items-center gap-3 mb-4 pb-4" style={{ borderBottom: "1px solid rgba(0,19,55,0.07)" }}>
              <span
                className="px-3 py-1.5 text-sm font-bold tracking-wider"
                style={{ backgroundColor: "#facc15", color: "#001337", fontFamily: "var(--font-inter)", border: "1px solid #001337" }}
              >
                {r.kenteken}
              </span>
              <div>
                <p className="text-base font-bold leading-tight" style={{ color: "#001337", fontFamily: "var(--font-playfair)" }}>
                  {r.merk} {r.model}
                </p>
                <p className="text-[11px]" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                  {[r.bouwjaar, r.brandstof, r.vermogen].filter(Boolean).join(" · ")}
                </p>
              </div>
            </div>

            {/* Signalen — de dingen waar je bij inkoop op let */}
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-2 mb-4">
              <Signaal ok={r.tellerLogisch} goedTekst="Tellerstand logisch" foutTekst={r.tellerstandoordeel || "Tellerstand onlogisch"} />
              <Signaal ok={!r.openstaandeTerugroepactie} goedTekst="Geen terugroepactie" foutTekst="Openstaande terugroepactie" />
              <Signaal ok={r.wamVerzekerd} goedTekst="WAM verzekerd" foutTekst="Niet WAM verzekerd" />
              <Signaal ok={r.tenaamstellenMogelijk} goedTekst="Tenaamstellen mogelijk" foutTekst="Tenaamstellen geblokkeerd" />
              <Signaal ok={!r.taxiVerleden} goedTekst="Geen taxiverleden" foutTekst="Taxiverleden" />
              <Signaal ok={!r.geexporteerd} goedTekst="Niet geëxporteerd" foutTekst="Geëxporteerd" />
            </div>

            {r.aantalGebreken !== 0 && (
              <div className="flex items-center gap-2 px-3 py-2 mb-4" style={{ backgroundColor: "#fffbeb", border: "1px solid #fde68a" }}>
                <AlertTriangle size={13} style={{ color: "#b45309", flexShrink: 0 }} />
                <p className="text-[11px] font-semibold" style={{ color: "#b45309", fontFamily: "var(--font-inter)" }}>
                  {r.aantalGebreken === null ? "Gebreken konden niet worden opgehaald" : `${r.aantalGebreken} ${r.aantalGebreken === 1 ? "gebrek" : "gebreken"} bij eerdere keuringen`}
                </p>
              </div>
            )}

            {/* Alle gegevens, gegroepeerd */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-8 gap-y-5">
              {groepen.map((g) => (
                <div key={g.titel}>
                  <p className="text-[10px] font-bold uppercase tracking-wider mb-2" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>
                    {g.titel}
                  </p>
                  <div className="flex flex-col">
                    {g.velden.map(([l, v]) => (
                      <div key={l} className="flex items-baseline justify-between gap-3 py-1" style={{ borderBottom: "1px solid rgba(0,19,55,0.05)" }}>
                        <p className="text-[11px] flex-shrink-0" style={{ color: "rgba(0,19,55,0.62)", fontFamily: "var(--font-inter)" }}>{l}</p>
                        <p className="text-[11px] font-semibold text-right" style={{ color: "#001337", fontFamily: "var(--font-inter)" }}>{v}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
