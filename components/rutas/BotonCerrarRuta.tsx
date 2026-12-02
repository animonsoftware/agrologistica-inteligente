"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { cerrarRuta } from "@/lib/actions/rutas";

export function BotonCerrarRuta({ idRuta }: { idRuta: number }) {
  const router = useRouter();
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);

  async function manejarCierre() {
    const confirmado = window.confirm(
      `¿Cerrar la ruta #${idRuta}? Las cargas asociadas pasarán a "recogida" y el vehículo quedará liberado.`
    );
    if (!confirmado) return;

    setCargando(true);
    setError(null);
    setMensaje(null);
    const res = await cerrarRuta(idRuta);
    if (!res.ok) {
      setError(res.mensaje);
    } else {
      setMensaje(res.mensaje);
      router.refresh();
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
      {mensaje ? <span className="text-[11px] text-emerald-700">{mensaje}</span> : null}
    </div>
  );
}
