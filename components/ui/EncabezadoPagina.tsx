import type { ReactNode } from "react";

interface EncabezadoPaginaProps {
  titulo: string;
  descripcion: string;
  accion?: ReactNode;
}

export function EncabezadoPagina({
  titulo,
  descripcion,
  accion,
}: EncabezadoPaginaProps) {
  return (
    <header className="flex flex-col gap-3 border-b border-forest/15 pb-5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-forest-dark">
          {titulo}
        </h1>
        <p className="mt-1 text-sm text-forest/80">{descripcion}</p>
      </div>
      {accion ? <div className="shrink-0">{accion}</div> : null}
    </header>
  );
}
