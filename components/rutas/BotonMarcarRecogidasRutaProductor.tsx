"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { marcarCargasRecogidasDeRuta } from "@/lib/actions/mis_rutas";

export function BotonMarcarRecogidasRutaProductor({
  idRuta,
  cantidadPendiente,
}: {
  idRuta: number;
  cantidadPendiente: number;
}) {
  const router = useRouter();
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);

  async function manejarMarcado() {
    const confirmado = window.confirm(
      `¿Marcar ${cantidadPendiente} carga(s) de la ruta #${idRuta} como recogida(s)? Si con esto todas las cargas de la ruta quedan recogidas, la ruta se completará automáticamente.`
    );
    if (!confirmado) return;

    setCargando(true);
    setError(null);
    setMensaje(null);
    const res = await marcarCargasRecogidasDeRuta(idRuta);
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
        onClick={manejarMarcado}
        disabled={cargando}
        className="rounded-md border border-castana/40 bg-white px-2.5 py-1 text-xs font-medium text-castana hover:bg-castana/5 disabled:opacity-50"
      >
        {cargando ? "Marcando…" : "Marcar recogidas"}
      </button>
      {error ? <span className="text-[11px] text-red-600">{error}</span> : null}
      {mensaje ? (
        <span className="text-[11px] text-emerald-700">{mensaje}</span>
      ) : null}
    </div>
  );
}
