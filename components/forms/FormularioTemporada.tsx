"use client";

import { useActionState } from "react";
import type { EstadoAccion } from "@/lib/actions/comunidades";

interface FormularioTemporadaProps {
  accion: (estado: EstadoAccion, datos: FormData) => Promise<EstadoAccion>;
}

const ESTADO_INICIAL: EstadoAccion = { ok: false, mensaje: "" };

export function FormularioTemporada({ accion }: FormularioTemporadaProps) {
  const [estado, dispatch, pendiente] = useActionState(accion, ESTADO_INICIAL);

  return (
    <form action={dispatch} className="grid gap-4 rounded-xl border border-forest/15 bg-white p-5 shadow-sm sm:grid-cols-3">
      <h3 className="col-span-full text-sm font-semibold text-forest-dark">Nueva temporada</h3>

      <div className="col-span-full sm:col-span-1">
        <label htmlFor="nombre" className="mb-1 block text-xs font-medium text-forest-dark">
          Nombre *
        </label>
        <input
          id="nombre"
          name="nombre"
          type="text"
          required
          className="w-full rounded-lg border border-forest/20 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-leaf"
          placeholder="Ej: Cosecha 2026"
        />
      </div>

      <div>
        <label htmlFor="fecha_inicio" className="mb-1 block text-xs font-medium text-forest-dark">
          Fecha inicio *
        </label>
        <input
          id="fecha_inicio"
          name="fecha_inicio"
          type="date"
          required
          className="w-full rounded-lg border border-forest/20 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-leaf"
        />
      </div>

      <div>
        <label htmlFor="fecha_fin" className="mb-1 block text-xs font-medium text-forest-dark">
          Fecha fin *
        </label>
        <input
          id="fecha_fin"
          name="fecha_fin"
          type="date"
          required
          className="w-full rounded-lg border border-forest/20 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-leaf"
        />
      </div>

      {estado.mensaje ? (
        <p role="alert" className={`col-span-full text-sm font-medium ${estado.ok ? "text-leaf" : "text-red-600"}`}>
          {estado.mensaje}
        </p>
      ) : null}

      <div className="col-span-full flex justify-end">
        <button
          type="submit"
          disabled={pendiente}
          className="rounded-lg bg-forest px-5 py-2 text-sm font-semibold text-white hover:bg-forest-dark disabled:opacity-50"
        >
          {pendiente ? "Guardando…" : "Guardar temporada"}
        </button>
      </div>
    </form>
  );
}
