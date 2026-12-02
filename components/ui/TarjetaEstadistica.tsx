import type { ReactNode } from "react";

interface TarjetaEstadisticaProps {
  titulo: string;
  valor: string | number | null;
  unidad?: string;
  descripcion?: string;
  icono?: ReactNode;
}

export function TarjetaEstadistica({
  titulo,
  valor,
  unidad,
  descripcion,
  icono,
}: TarjetaEstadisticaProps) {
  const textoValor = valor === null || valor === undefined ? "—" : String(valor);

  return (
    <article className="min-w-0 rounded-xl border border-forest/15 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-sm font-medium text-forest/80">{titulo}</p>
        {icono ? (
          <span className="shrink-0 rounded-lg bg-forest/10 p-2 text-forest" aria-hidden="true">
            {icono}
          </span>
        ) : null}
      </div>
      <div className="mt-3 flex min-w-0 flex-wrap items-baseline gap-1.5">
        <span className="min-w-0 break-words text-xl font-bold text-forest-dark sm:text-2xl">
          {textoValor}
        </span>
        {unidad ? <span className="text-xs font-medium text-forest/70">{unidad}</span> : null}
      </div>
      {descripcion ? (
        <p className="mt-1.5 text-xs text-forest/70">{descripcion}</p>
      ) : null}
    </article>
  );
}
