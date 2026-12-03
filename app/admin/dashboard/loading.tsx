import { EstadoCarga } from "@/components/ui/EstadoCarga";

export default function AdminDashboardLoading() {
  return (
    <div className="space-y-6">
      <div className="space-y-2 border-b border-forest/15 pb-5">
        <div className="h-7 w-64 animate-pulse rounded bg-forest/10" />
        <div className="h-4 w-96 max-w-full animate-pulse rounded bg-forest/10" />
      </div>
      <div className="grid grid-cols-2 gap-2 rounded-xl border border-forest/15 bg-white p-3 sm:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-10 animate-pulse rounded bg-forest/5" />
        ))}
      </div>
      <EstadoCarga mensaje="Cargando resumen operativo de productores, comunidades y planes…" />
    </div>
  );
}
