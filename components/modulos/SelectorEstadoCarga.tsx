"use client";

import { useOptimistic, useState, useTransition } from "react";
import { cambiarEstadoCarga } from "@/lib/actions/cargas";
import type { EstadoCarga, EstadoRuta } from "@/lib/types/dominio";

export function SelectorEstadoCarga({
  idCarga,
  estado,
  idRuta,
  rutaEstado,
}: {
  idCarga: number;
  estado: EstadoCarga;
  idRuta: number | null;
  rutaEstado: EstadoRuta | null;
}) {
  const [valor, actualizarValor] = useOptimistic(
    estado,
    (_actual: EstadoCarga, nuevo: EstadoCarga) => nuevo
  );
  const [error, setError] = useState<string | null>(null);
  const [pendiente, startTransition] = useTransition();

  const sinRuta = idRuta === null;
  const rutaCompletada = !sinRuta && rutaEstado === "completada";

  function manejarCambio(nuevo: string) {
    const nuevoEstado = nuevo as EstadoCarga;
    if (nuevoEstado === valor) return;

    setError(null);
    startTransition(async () => {
      actualizarValor(nuevoEstado);
      const res = await cambiarEstadoCarga(idCarga, nuevoEstado);
      if (!res.ok) {
        setError(res.mensaje);
      }
    });
  }

  return (
    <div className="space-y-1">
      <select
        value={valor}
        onChange={(e) => manejarCambio(e.target.value)}
        disabled={pendiente || (rutaCompletada && valor === "recogida")}
        aria-label={`Estado de la carga ${idCarga}`}
        className="rounded-lg border border-forest/20 bg-white px-2 py-1 text-xs font-medium text-forest-dark focus:outline-2 focus:outline-leaf disabled:opacity-60"
      >
        {sinRuta ? (
          <>
            <option value="pendiente">Pendiente</option>
            <option value="recogida">Recogida</option>
            {valor === "asignada" ? (
              <option value="asignada" disabled>
                Asignada
              </option>
            ) : null}
          </>
        ) : (
          <>
            {valor === "pendiente" ? (
              <option value="pendiente" disabled>
                Pendiente
              </option>
            ) : null}
            <option value="asignada" disabled={rutaCompletada}>
              Asignada
            </option>
            <option value="recogida">Recogida</option>
          </>
        )}
      </select>
      {pendiente ? (
        <p className="text-[11px] text-forest/60">Guardando…</p>
      ) : null}
      {!pendiente && sinRuta ? (
        <p className="text-[11px] text-forest/60">
          {valor === "recogida"
            ? "Recogida sin ruta. Puedes volver a pendiente."
            : "Sin ruta: puedes marcarla recogida."}
        </p>
      ) : null}
      {!pendiente && !sinRuta && rutaCompletada ? (
        <p className="text-[11px] text-forest/60">
          Ruta completada: solo recogida.
        </p>
      ) : null}
      {error ? (
        <p className="text-[11px] text-red-700" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
