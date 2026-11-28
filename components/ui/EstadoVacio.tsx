import type { ReactNode } from "react";
import { Inbox } from "lucide-react";

interface EstadoVacioProps {
  titulo: string;
  mensaje: string;
  icono?: ReactNode;
  accion?: ReactNode;
}

export function EstadoVacio({
  titulo,
  mensaje,
  icono,
  accion,
}: EstadoVacioProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-forest/25 bg-white/70 px-6 py-12 text-center">
      <div
        className="flex h-12 w-12 items-center justify-center rounded-full bg-forest/10 text-forest"
        aria-hidden="true"
      >
        {icono ?? <Inbox className="h-6 w-6" />}
      </div>
      <h2 className="mt-4 text-base font-semibold text-forest-dark">{titulo}</h2>
      <p className="mt-1 max-w-md text-sm text-forest/75">{mensaje}</p>
      {accion ? <div className="mt-5">{accion}</div> : null}
    </div>
  );
}
