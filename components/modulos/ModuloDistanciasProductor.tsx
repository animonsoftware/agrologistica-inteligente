"use client";

import { useActionState, useState } from "react";
import { Pencil, Plus, Save, X } from "lucide-react";
import {
  editarMiDistancia,
  guardarMiDistanciaCentro,
} from "@/lib/actions/distancias";
import type { EstadoAccion } from "@/lib/actions/comunidades";

export interface CentroDistanciaOpcion {
  id_centro: number;
  nombre: string;
  id_comunidad: number;
  nombre_comunidad: string;
}

export interface DistanciaProductorFila {
  id_distancia: number;
  id_origen: number;
  id_destino: number;
  nombre_origen: string;
  nombre_destino: string;
  distancia_km: number;
  tiempo_min: number | null;
  fuente: string;
  actualizado_en: string;
}

const ESTADO_INICIAL: EstadoAccion = { ok: false, mensaje: "" };

export function ModuloDistanciasProductor({
  miComunidadNombre,
  centros,
  registros,
  bloqueado,
}: {
  miComunidadNombre: string | null;
  centros: CentroDistanciaOpcion[];
  registros: DistanciaProductorFila[];
  bloqueado: boolean;
}) {
  const [estadoCrear, accionCrear, cargandoCrear] = useActionState(
    guardarMiDistanciaCentro,
    ESTADO_INICIAL
  );
  const [estadoEditar, accionEditar, cargandoEditar] = useActionState(
    editarMiDistancia,
    ESTADO_INICIAL
  );
  const [editandoId, setEditandoId] = useState<number | null>(null);

  return (
    <div className="space-y-6">
      {/* Formulario de registro / actualización Centro ↔ Tu comunidad */}
      <section
        aria-label="Registrar distancia con centro de acopio"
        className="rounded-xl border border-forest/15 bg-white p-5 shadow-sm"
      >
        <h2 className="mb-1 flex items-center gap-2 text-base font-bold text-forest-dark">
          <Plus className="h-4 w-4 text-castana" aria-hidden="true" />
          Registrar distancia hacia centro de acopio
        </h2>
        <p className="mb-4 text-xs text-forest/75">
          Guarda la distancia vial entre el centro de acopio seleccionado y tu comunidad. Al marcar
          ida y vuelta se registran ambos sentidos (Centro ↔ Comunidad) requeridos para planificar rutas.
        </p>

        <form action={accionCrear} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="id_centro"
              className="mb-1 block text-xs font-medium text-forest-dark"
            >
              Centro de acopio *
            </label>
            <select
              id="id_centro"
              name="id_centro"
              required
              disabled={bloqueado || centros.length === 0}
              className="w-full rounded-lg border border-forest/20 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-leaf disabled:opacity-50"
            >
              <option value="">Seleccionar centro…</option>
              {centros.map((c) => (
                <option key={c.id_centro} value={c.id_centro}>
                  {c.nombre} ({c.nombre_comunidad})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="mi_comunidad"
              className="mb-1 block text-xs font-medium text-forest-dark"
            >
              Tu comunidad
            </label>
            <input
              id="mi_comunidad"
              type="text"
              readOnly
              value={miComunidadNombre ?? "Sin comunidad vinculada"}
              className="w-full rounded-lg border border-forest/15 bg-forest/5 px-3 py-2 text-sm text-forest-dark"
            />
          </div>

          <div>
            <label
              htmlFor="distancia_km"
              className="mb-1 block text-xs font-medium text-forest-dark"
            >
              Distancia vial (km) *
            </label>
            <input
              id="distancia_km"
              name="distancia_km"
              type="number"
              step="0.01"
              min="0.01"
              required
              disabled={bloqueado}
              placeholder="Ej. 18.50"
              className="w-full rounded-lg border border-forest/20 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-leaf disabled:opacity-50"
            />
          </div>

          <div>
            <label
              htmlFor="tiempo_min"
              className="mb-1 block text-xs font-medium text-forest-dark"
            >
              Tiempo estimado (min)
            </label>
            <input
              id="tiempo_min"
              name="tiempo_min"
              type="number"
              min="1"
              disabled={bloqueado}
              placeholder="Opcional"
              className="w-full rounded-lg border border-forest/20 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-leaf disabled:opacity-50"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-forest-dark">
              <input
                type="checkbox"
                name="bidireccional"
                defaultChecked
                disabled={bloqueado}
                className="accent-castana"
              />
              Guardar ambos sentidos (ida y vuelta: Centro ↔ Comunidad)
            </label>

            <button
              type="submit"
              disabled={bloqueado || cargandoCrear || centros.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-forest px-4 py-2 text-sm font-semibold text-white hover:bg-forest-dark disabled:opacity-50"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              {cargandoCrear ? "Guardando…" : "Guardar distancia"}
            </button>
          </div>

          {estadoCrear.mensaje ? (
            <p
              role="alert"
              className={`sm:col-span-2 lg:col-span-4 text-xs font-medium ${
                estadoCrear.ok ? "text-emerald-700" : "text-red-600"
              }`}
            >
              {estadoCrear.mensaje}
            </p>
          ) : null}
        </form>
      </section>

      {/* Tabla de distancias vinculadas a la comunidad del productor */}
      <section
        aria-label="Distancias registradas para tu comunidad"
        className="rounded-xl border border-forest/15 bg-white p-5 shadow-sm"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-forest-dark">
            Distancias registradas de tu comunidad ({registros.length})
          </h2>
          {estadoEditar.mensaje ? (
            <span
              role="alert"
              className={`text-xs font-medium ${
                estadoEditar.ok ? "text-emerald-700" : "text-red-600"
              }`}
            >
              {estadoEditar.mensaje}
            </span>
          ) : null}
        </div>

        {registros.length === 0 ? (
          <p className="rounded-lg border border-dashed border-forest/20 p-6 text-center text-xs text-forest/70">
            Aún no hay distancias registradas para tu comunidad. Usa el formulario superior para agregar
            la distancia con un centro de acopio.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-forest/15">
            <table className="min-w-full divide-y divide-forest/10 text-left text-xs">
              <thead className="bg-forest/5 font-semibold text-forest-dark">
                <tr>
                  <th className="px-3 py-2">Origen</th>
                  <th className="px-3 py-2">Destino</th>
                  <th className="px-3 py-2 text-right">Distancia (km)</th>
                  <th className="px-3 py-2 text-right">Tiempo (min)</th>
                  <th className="px-3 py-2">Fuente</th>
                  <th className="px-3 py-2">Actualizado</th>
                  <th className="px-3 py-2 text-center">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-forest/10 bg-white">
                {registros.map((d) => {
                  const estaEditando = editandoId === d.id_distancia;
                  if (estaEditando) {
                    return (
                      <tr key={d.id_distancia} className="bg-amber-50/40">
                        <td className="px-3 py-2 font-medium">{d.nombre_origen}</td>
                        <td className="px-3 py-2 font-medium">{d.nombre_destino}</td>
                        <td className="px-3 py-2 text-right" colSpan={2}>
                          <form
                            id={`form-edit-${d.id_distancia}`}
                            action={accionEditar}
                            className="flex items-center justify-end gap-2"
                          >
                            <input
                              type="hidden"
                              name="id_distancia"
                              value={d.id_distancia}
                            />
                            <input
                              name="distancia_km"
                              type="number"
                              step="0.01"
                              min="0.01"
                              required
                              defaultValue={d.distancia_km}
                              aria-label="Nueva distancia en km"
                              className="w-24 rounded border border-forest/25 px-2 py-1 text-right text-xs"
                            />
                            <input
                              name="tiempo_min"
                              type="number"
                              min="1"
                              defaultValue={d.tiempo_min ?? ""}
                              placeholder="min"
                              aria-label="Nuevo tiempo en minutos"
                              className="w-20 rounded border border-forest/25 px-2 py-1 text-right text-xs"
                            />
                          </form>
                        </td>
                        <td className="px-3 py-2">{d.fuente}</td>
                        <td className="px-3 py-2">
                          {d.actualizado_en
                            ? new Date(d.actualizado_en).toLocaleDateString("es-BO")
                            : "—"}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="submit"
                              form={`form-edit-${d.id_distancia}`}
                              disabled={cargandoEditar}
                              className="rounded bg-forest px-2 py-1 text-[11px] font-semibold text-white hover:bg-forest-dark disabled:opacity-50"
                            >
                              Guardar
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditandoId(null)}
                              aria-label="Cancelar edición"
                              className="rounded border border-forest/20 p-1 text-forest-dark hover:bg-forest/5"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <tr key={d.id_distancia} className="hover:bg-cream/30">
                      <td className="px-3 py-2 font-medium text-forest-dark">
                        {d.nombre_origen}
                      </td>
                      <td className="px-3 py-2 font-medium text-forest-dark">
                        {d.nombre_destino}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold">
                        {d.distancia_km.toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {d.tiempo_min !== null ? d.tiempo_min : "—"}
                      </td>
                      <td className="px-3 py-2">{d.fuente}</td>
                      <td className="px-3 py-2">
                        {d.actualizado_en
                          ? new Date(d.actualizado_en).toLocaleDateString("es-BO")
                          : "—"}
                      </td>
                      <td className="px-3 py-2 text-center">
                        {d.fuente === "manual" ? (
                          <button
                            type="button"
                            onClick={() => setEditandoId(d.id_distancia)}
                            className="inline-flex items-center gap-1 rounded border border-forest/20 bg-white px-2 py-1 text-[11px] font-medium text-forest-dark hover:bg-forest/5"
                          >
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                            Editar
                          </button>
                        ) : (
                          <span
                            className="text-[11px] text-forest/60"
                            title="Las distancias sincronizadas por el administrador no se editan desde aquí."
                          >
                            Solo lectura
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
