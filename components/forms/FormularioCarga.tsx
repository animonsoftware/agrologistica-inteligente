"use client";

import { useActionState } from "react";
import type { EstadoAccion } from "@/lib/actions/comunidades";
import type { Comunidad, Temporada, Productor } from "@/lib/types/dominio";

interface FormularioCargaProps {
  productores: Productor[];
  temporadas: Temporada[];
  comunidades: Comunidad[];
  accion: (estado: EstadoAccion, datos: FormData) => Promise<EstadoAccion>;
  /** Si es true, el id_productor es fijo y no editable. */
  idProductorFijo?: number;
}

const ESTADO_INICIAL: EstadoAccion = { ok: false, mensaje: "" };

export function FormularioCarga({
  productores,
  temporadas,
  accion,
  idProductorFijo,
}: FormularioCargaProps) {
  const [estado, dispatch, pendiente] = useActionState(accion, ESTADO_INICIAL);

  return (
    <form action={dispatch} className="grid gap-4 rounded-xl border border-forest/15 bg-white p-5 shadow-sm sm:grid-cols-2">
      <h3 className="col-span-full text-sm font-semibold text-forest-dark">Declarar carga</h3>

      {idProductorFijo ? (
        <input type="hidden" name="id_productor" value={idProductorFijo} />
      ) : (
        <div>
          <label htmlFor="id_productor" className="mb-1 block text-xs font-medium text-forest-dark">Productor *</label>
          <select id="id_productor" name="id_productor" required
            className="w-full rounded-lg border border-forest/20 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-leaf bg-white">
            <option value="">Seleccionar…</option>
            {productores.map((p) => (
              <option key={p.id_productor} value={p.id_productor}>{p.nombre} — CI {p.ci}</option>
            ))}
          </select>
        </div>
      )}

      <div>
        <label htmlFor="id_temporada" className="mb-1 block text-xs font-medium text-forest-dark">Temporada *</label>
        <select id="id_temporada" name="id_temporada" required
          className="w-full rounded-lg border border-forest/20 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-leaf bg-white">
          <option value="">Seleccionar…</option>
          {temporadas.map((t) => (
            <option key={t.id_temporada} value={t.id_temporada}>{t.nombre}</option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="cantidad_kg" className="mb-1 block text-xs font-medium text-forest-dark">Cantidad (kg) *</label>
        <input id="cantidad_kg" name="cantidad_kg" type="number" min="1" step="0.1" required
          className="w-full rounded-lg border border-forest/20 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-leaf"
          placeholder="500" />
      </div>

      <div>
        <label htmlFor="fecha_disponible" className="mb-1 block text-xs font-medium text-forest-dark">
          Fecha disponible *
        </label>
        <input id="fecha_disponible" name="fecha_disponible" type="date" required
          className="w-full rounded-lg border border-forest/20 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-leaf" />
      </div>

      {estado.mensaje ? (
        <p role="alert" className={`col-span-full text-sm font-medium ${estado.ok ? "text-leaf" : "text-red-600"}`}>
          {estado.mensaje}
        </p>
      ) : null}

      <div className="col-span-full flex justify-end">
        <button type="submit" disabled={pendiente}
          className="rounded-lg bg-forest px-5 py-2 text-sm font-semibold text-white hover:bg-forest-dark disabled:opacity-50">
          {pendiente ? "Guardando…" : "Declarar carga"}
        </button>
      </div>
    </form>
  );
}
