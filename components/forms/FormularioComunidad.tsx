"use client";

import { useActionState } from "react";
import type { EstadoAccion } from "@/lib/actions/comunidades";

interface FormularioComunidadProps {
  accion: (estado: EstadoAccion, datos: FormData) => Promise<EstadoAccion>;
}

const ESTADO_INICIAL: EstadoAccion = { ok: false, mensaje: "" };

export function FormularioComunidad({ accion }: FormularioComunidadProps) {
  const [estado, dispatch, pendiente] = useActionState(accion, ESTADO_INICIAL);

  return (
    <form action={dispatch} className="grid gap-4 rounded-xl border border-forest/15 bg-white p-5 shadow-sm sm:grid-cols-3">
      <h3 className="col-span-full text-sm font-semibold text-forest-dark">Nueva comunidad</h3>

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
          placeholder="Ej: San Pedro"
        />
      </div>

      <div>
        <label htmlFor="latitud" className="mb-1 block text-xs font-medium text-forest-dark">
          Latitud *
        </label>
        <input
          id="latitud"
          name="latitud"
          type="number"
          step="0.000001"
          required
          className="w-full rounded-lg border border-forest/20 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-leaf"
          placeholder="-10.000000"
        />
      </div>

      <div>
        <label htmlFor="longitud" className="mb-1 block text-xs font-medium text-forest-dark">
          Longitud *
        </label>
        <input
          id="longitud"
          name="longitud"
          type="number"
          step="0.000001"
          required
          className="w-full rounded-lg border border-forest/20 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-leaf"
          placeholder="-65.000000"
        />
      </div>

      {estado.mensaje ? (
        <p
          role="alert"
          className={`col-span-full text-sm font-medium ${estado.ok ? "text-leaf" : "text-red-600"}`}
        >
          {estado.mensaje}
        </p>
      ) : null}

      <div className="col-span-full flex justify-end">
        <button
          type="submit"
          disabled={pendiente}
          className="rounded-lg bg-forest px-5 py-2 text-sm font-semibold text-white hover:bg-forest-dark disabled:opacity-50"
        >
          {pendiente ? "Guardando…" : "Guardar comunidad"}
        </button>
      </div>
    </form>
  );
}
