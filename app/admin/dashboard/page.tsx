import DashboardHub from "./DashboardHub";

export const dynamic = "force-dynamic";

export default async function AdminDashboard({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
  const { tab } = await searchParams;
  // De takenlaag hangt in app/admin/layout.tsx, een niveau hoger: daar overleeft
  // een lopende AI-opdracht ook het wisselen van pagina.
  return <DashboardHub begin={tab === "voorraad" || tab === "email" ? tab : "dashboard"} />;
}
