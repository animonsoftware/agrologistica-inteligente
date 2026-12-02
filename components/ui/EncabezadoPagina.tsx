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
    <header className="flex min-w-0 flex-col gap-3 border-b border-forest/15 pb-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-xl font-bold tracking-tight text-forest-dark sm:text-2xl lg:text-3xl">
          {titulo}
        </h1>
        <p className="mt-1 text-sm text-forest/80">{descripcion}</p>
      </div>
      {accion ? <div className="min-w-0 shrink-0">{accion}</div> : null}
    </header>
  );
}
