import { Loader2 } from "lucide-react";

interface EstadoCargaProps {
  mensaje?: string;
}

export function EstadoCarga({
  mensaje = "Cargando información...",
}: EstadoCargaProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center gap-3 rounded-xl border border-forest/10 bg-white/80 p-10 text-center"
    >
      <Loader2 className="h-7 w-7 animate-spin text-leaf" aria-hidden="true" />
      <p className="text-sm font-medium text-forest-dark">{mensaje}</p>
    </div>
  );
}
