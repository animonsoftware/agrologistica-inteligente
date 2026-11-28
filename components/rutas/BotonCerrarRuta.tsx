"use client";

import { useState } from "react";
import { cerrarRuta } from "@/lib/actions/rutas";

export function BotonCerrarRuta({ idRuta }: { idRuta: number }) {
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function manejarCierre() {
    setCargando(true);
    setError(null);
    const res = await cerrarRuta(idRuta);
    if (!res.ok) {
      setError(res.mensaje);
    }
    setCargando(false);
  }

  return (
    <div className="inline-flex flex-col items-center gap-1">
      <button
        type="button"
        onClick={manejarCierre}
        disabled={cargando}
        className="rounded-md border border-forest/25 bg-white px-2.5 py-1 text-xs font-medium text-forest-dark hover:bg-forest/5 disabled:opacity-50"
      >
        {cargando ? "Cerrando…" : "Cerrar ruta"}
      </button>
      {error ? <span className="text-[11px] text-red-600">{error}</span> : null}
    </div>
  );
}
