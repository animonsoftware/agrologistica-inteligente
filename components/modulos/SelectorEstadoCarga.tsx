"use client";

import { useOptimistic, useState, useTransition } from "react";
import { cambiarEstadoCarga } from "@/lib/actions/cargas";
import type { EstadoCarga, EstadoRuta } from "@/lib/types/dominio";

const ETIQUETAS: Record<EstadoCarga, string> = {
  pendiente: "Pendiente",
  asignada: "Asignada",
  recogida: "Recogida",
};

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

  if (idRuta === null) {
    return (
      <div className="space-y-0.5">
        <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
          {ETIQUETAS[estado]}
        </span>
        <p className="text-[11px] text-forest/60">
          Asigna una ruta para cambiar el estado.
        </p>
      </div>
    );
  }

  const rutaCompletada = rutaEstado === "completada";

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
        {valor === "pendiente" ? (
          <option value="pendiente" disabled>
            Pendiente
          </option>
        ) : null}
        <option value="asignada" disabled={rutaCompletada}>
          Asignada
        </option>
        <option value="recogida">Recogida</option>
      </select>
      {pendiente ? (
        <p className="text-[11px] text-forest/60">Guardando…</p>
      ) : null}
      {!pendiente && rutaCompletada ? (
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
