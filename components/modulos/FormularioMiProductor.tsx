"use client";

import { useActionState } from "react";
import { Save } from "lucide-react";
import { actualizarMiProductor } from "@/lib/actions/mi_productor";
import type { EstadoAccion } from "@/lib/actions/comunidades";
import { AlertaEstado } from "@/components/ui/AlertaEstado";

export interface ComunidadOpcion {
  id_comunidad: number;
  nombre: string;
}

interface FormularioMiProductorProps {
  inicial: {
    ci: string;
    nombre: string;
    telefono: string;
    id_comunidad: number | null;
  };
  comunidades: ComunidadOpcion[];
}

const ESTADO_INICIAL: EstadoAccion = { ok: false, mensaje: "" };

export function FormularioMiProductor({
  inicial,
  comunidades,
}: FormularioMiProductorProps) {
  const [estado, dispatch, pendiente] = useActionState(
    actualizarMiProductor,
    ESTADO_INICIAL
  );

  return (
    <form
      action={dispatch}
      className="rounded-xl border border-forest/15 bg-white p-5 shadow-sm"
    >
      <h2 className="text-sm font-bold uppercase tracking-wide text-forest-dark">
        Completar datos de productor
      </h2>
      <p className="mt-1 text-sm text-forest/70">
        Tu cuenta ya tiene un registro de productor. Completa tu CI y tu comunidad
        para poder declarar cargas.
      </p>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="mi-ci"
            className="mb-1 block text-xs font-medium text-forest-dark"
          >
            Cédula de identidad (CI) *
          </label>
          <input
            id="mi-ci"
            name="ci"
            type="text"
            required
            minLength={5}
            maxLength={15}
            defaultValue={inicial.ci}
            placeholder="1234567"
            disabled={pendiente}
            className="w-full rounded-lg border border-forest/20 bg-white px-3 py-2 text-sm text-forest-dark focus:outline-2 focus:outline-leaf"
          />
        </div>

        <div>
          <label
            htmlFor="mi-nombre"
            className="mb-1 block text-xs font-medium text-forest-dark"
          >
            Nombre completo *
          </label>
          <input
            id="mi-nombre"
            name="nombre"
            type="text"
            required
            minLength={2}
            maxLength={80}
            defaultValue={inicial.nombre}
            placeholder="Juan Mamani"
            disabled={pendiente}
            className="w-full rounded-lg border border-forest/20 bg-white px-3 py-2 text-sm text-forest-dark focus:outline-2 focus:outline-leaf"
          />
        </div>

        <div>
          <label
            htmlFor="mi-telefono"
            className="mb-1 block text-xs font-medium text-forest-dark"
          >
            Teléfono
          </label>
          <input
            id="mi-telefono"
            name="telefono"
            type="tel"
            maxLength={15}
            defaultValue={inicial.telefono}
            placeholder="71234567"
            disabled={pendiente}
            className="w-full rounded-lg border border-forest/20 bg-white px-3 py-2 text-sm text-forest-dark focus:outline-2 focus:outline-leaf"
          />
        </div>

        <div>
          <label
            htmlFor="mi-comunidad"
            className="mb-1 block text-xs font-medium text-forest-dark"
          >
            Comunidad *
          </label>
          <select
            id="mi-comunidad"
            name="id_comunidad"
            required
            defaultValue={inicial.id_comunidad ?? ""}
            disabled={pendiente}
            className="w-full rounded-lg border border-forest/20 bg-white px-3 py-2 text-sm text-forest-dark focus:outline-2 focus:outline-leaf"
          >
            <option value="">Seleccionar…</option>
            {comunidades.map((c) => (
              <option key={c.id_comunidad} value={c.id_comunidad}>
                {c.nombre}
              </option>
            ))}
          </select>
        </div>
      </div>

      {estado.mensaje ? (
        <div className="mt-4">
          <AlertaEstado
            tipo={estado.ok ? "exito" : "error"}
            titulo={estado.ok ? "Datos guardados" : "No se pudo guardar"}
            mensaje={estado.mensaje}
          />
        </div>
      ) : null}

      <div className="mt-5 flex justify-end">
        <button
          type="submit"
          disabled={pendiente}
          className="inline-flex items-center gap-1.5 rounded-lg bg-forest-dark px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-forest disabled:opacity-50"
        >
          <Save className="h-4 w-4" aria-hidden="true" />
          {pendiente ? "Guardando…" : "Guardar datos"}
        </button>
      </div>
    </form>
  );
}
