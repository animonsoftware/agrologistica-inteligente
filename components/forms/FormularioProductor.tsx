"use client";

import { useActionState } from "react";
import type { EstadoAccion } from "@/lib/actions/comunidades";
import type { Comunidad } from "@/lib/types/dominio";

interface FormularioProductorProps {
  comunidades: Comunidad[];
  accion: (estado: EstadoAccion, datos: FormData) => Promise<EstadoAccion>;
}

const ESTADO_INICIAL: EstadoAccion = { ok: false, mensaje: "" };

export function FormularioProductor({ comunidades, accion }: FormularioProductorProps) {
  const [estado, dispatch, pendiente] = useActionState(accion, ESTADO_INICIAL);

  return (
    <form action={dispatch} className="grid gap-4 rounded-xl border border-forest/15 bg-white p-5 shadow-sm sm:grid-cols-2">
      <h3 className="col-span-full text-sm font-semibold text-forest-dark">Nuevo productor</h3>

      <div>
        <label htmlFor="ci" className="mb-1 block text-xs font-medium text-forest-dark">CI *</label>
        <input id="ci" name="ci" type="text" required
          className="w-full rounded-lg border border-forest/20 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-leaf"
          placeholder="1234567" />
      </div>

      <div>
        <label htmlFor="nombre" className="mb-1 block text-xs font-medium text-forest-dark">Nombre completo *</label>
        <input id="nombre" name="nombre" type="text" required
          className="w-full rounded-lg border border-forest/20 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-leaf"
          placeholder="Juan Mamani" />
      </div>

      <div>
        <label htmlFor="telefono" className="mb-1 block text-xs font-medium text-forest-dark">Teléfono</label>
        <input id="telefono" name="telefono" type="tel"
          className="w-full rounded-lg border border-forest/20 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-leaf"
          placeholder="71234567" />
      </div>

      <div>
        <label htmlFor="id_comunidad" className="mb-1 block text-xs font-medium text-forest-dark">Comunidad *</label>
        <select id="id_comunidad" name="id_comunidad" required
          className="w-full rounded-lg border border-forest/20 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-leaf bg-white">
          <option value="">Seleccionar…</option>
          {comunidades.map((c) => (
            <option key={c.id_comunidad} value={c.id_comunidad}>{c.nombre}</option>
          ))}
        </select>
      </div>

      {estado.mensaje ? (
        <p role="alert" className={`col-span-full text-sm font-medium ${estado.ok ? "text-leaf" : "text-red-600"}`}>
          {estado.mensaje}
        </p>
      ) : null}

      <div className="col-span-full flex justify-end">
        <button type="submit" disabled={pendiente}
          className="rounded-lg bg-forest px-5 py-2 text-sm font-semibold text-white hover:bg-forest-dark disabled:opacity-50">
          {pendiente ? "Guardando…" : "Guardar productor"}
        </button>
      </div>
    </form>
  );
}
