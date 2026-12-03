"use client";

import { Fragment, useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  MapPin,
  Package,
  Truck,
} from "lucide-react";
import {
  construirResumenComunidades,
  construirResumenProductores,
  formatearKg,
  type CargaDashboardCruda,
  type ComunidadDashboardCruda,
  type FiltroEstadoCargaDashboard,
} from "@/lib/admin/resumen_operativo";
import { AlertaEstado } from "@/components/ui/AlertaEstado";

interface PanelProductoresYComunidadesProps {
  cargas: CargaDashboardCruda[];
  comunidades: ComunidadDashboardCruda[];
  errorCargas?: string | null;
  errorComunidades?: string | null;
}

const LIMITE_CHIPS_INICIAL = 4;

export function PanelProductoresYComunidades({
  cargas,
  comunidades,
  errorCargas = null,
  errorComunidades = null,
}: PanelProductoresYComunidadesProps) {
  const [filtro, setFiltro] = useState<FiltroEstadoCargaDashboard>("pendientes");
  const [expandidos, setExpandidos] = useState<Record<number, boolean>>({});
  const [mostrarTodasComunidades, setMostrarTodasComunidades] = useState(false);

  const filasProductores = useMemo(
    () => construirResumenProductores(cargas, filtro),
    [cargas, filtro]
  );

  const productoresConPendientes = useMemo(
    () => construirResumenProductores(cargas, "pendientes").length,
    [cargas]
  );

  const chipsComunidades = useMemo(
    () => construirResumenComunidades(comunidades, cargas),
    [comunidades, cargas]
  );

  const totalKgVisibles = useMemo(
    () =>
      filasProductores.reduce(
        (acc, f) => Math.round((acc + f.total_kg + Number.EPSILON) * 100) / 100,
        0
      ),
    [filasProductores]
  );

  const totalDeclaracionesVisibles = useMemo(
    () => filasProductores.reduce((acc, f) => acc + f.cantidad_cargas, 0),
    [filasProductores]
  );

  const comunidadesVisibles = mostrarTodasComunidades
    ? chipsComunidades
    : chipsComunidades.slice(0, LIMITE_CHIPS_INICIAL);
  const comunidadesRestantes = Math.max(
    0,
    chipsComunidades.length - LIMITE_CHIPS_INICIAL
  );

  function alternarProductor(idProductor: number) {
    setExpandidos((prev) => ({ ...prev, [idProductor]: !prev[idProductor] }));
  }

  return (
    <div className="space-y-6">
      {/* Sección Productores */}
      <section
        aria-labelledby="titulo-productores-dashboard"
        className="rounded-xl border border-forest/15 bg-white p-5 shadow-sm"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              id="titulo-productores-dashboard"
              className="text-base font-bold text-forest-dark"
            >
              Productores — {productoresConPendientes} con cargas pendientes
            </h2>
            <p className="text-xs text-forest/75">
              Total mostrado: <strong>{formatearKg(totalKgVisibles)}</strong> en{" "}
              <strong>{totalDeclaracionesVisibles}</strong> declaración(es),
              ordenado de mayor a menor carga.
            </p>
          </div>

          {/* Filtro solo lectura: Pendientes / Asignados / Todos */}
          <div
            role="group"
            aria-label="Filtrar declaraciones por estado"
            className="inline-flex rounded-lg border border-forest/20 bg-cream/40 p-0.5 text-xs"
          >
            {(
              [
                { valor: "pendientes", etiqueta: "Pendientes" },
                { valor: "asignados", etiqueta: "Asignados" },
                { valor: "todos", etiqueta: "Todos" },
              ] as const
            ).map((opcion) => {
              const activo = filtro === opcion.valor;
              return (
                <button
                  key={opcion.valor}
                  type="button"
                  onClick={() => setFiltro(opcion.valor)}
                  aria-pressed={activo}
                  className={`rounded-md px-3 py-1 font-medium transition-colors ${
                    activo
                      ? "bg-forest text-white shadow-xs"
                      : "text-forest-dark hover:bg-forest/10"
                  }`}
                >
                  {opcion.etiqueta}
                </button>
              );
            })}
          </div>
        </div>

        {errorCargas ? (
          <AlertaEstado
            tipo="error"
            titulo="No se pudieron cargar las declaraciones de productores"
            mensaje={errorCargas}
          />
        ) : filasProductores.length === 0 ? (
          <div className="rounded-lg border border-dashed border-forest/20 bg-cream/25 p-6 text-center">
            <Package
              className="mx-auto mb-2 h-6 w-6 text-forest/45"
              aria-hidden="true"
            />
            <p className="text-sm font-semibold text-forest-dark">
              {filtro === "pendientes"
                ? "Sin productores con cargas pendientes"
                : filtro === "asignados"
                  ? "Sin productores con cargas asignadas"
                  : "Sin declaraciones registradas"}
            </p>
            <p className="mt-1 text-xs text-forest/70">
              Cuando existan declaraciones de carga en este estado aparecerán
              agrupadas por productor aquí.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-forest/15">
            <table className="min-w-full divide-y divide-forest/10 text-left text-xs">
              <thead className="bg-forest/5 font-semibold text-forest-dark">
                <tr>
                  <th scope="col" className="px-3 py-2.5">
                    Productor
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    Comunidad
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right">
                    KG declarados
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    Cargas
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    Vehículo asignado
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    Estado
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-forest/10 bg-white">
                {filasProductores.map((fila) => {
                  const tieneMultiples = fila.declaraciones.length > 1;
                  const estaExpandido = Boolean(expandidos[fila.id_productor]);

                  return (
                    <Fragment key={fila.id_productor}>
                      <tr className="hover:bg-cream/30">
                        <td className="px-3 py-2.5 font-semibold text-forest-dark">
                          <div className="flex items-center gap-1.5">
                            {tieneMultiples ? (
                              <button
                                type="button"
                                onClick={() => alternarProductor(fila.id_productor)}
                                aria-expanded={estaExpandido}
                                aria-label={`Ver desglose de declaraciones de ${fila.nombre}`}
                                className="inline-flex h-5 w-5 items-center justify-center rounded border border-forest/20 text-forest-dark hover:bg-forest/10"
                              >
                                {estaExpandido ? (
                                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                                ) : (
                                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                              </button>
                            ) : null}
                            <span>{fila.nombre}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-forest/90">
                          {fila.comunidad_nombre}
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold text-forest-dark">
                          {formatearKg(fila.total_kg)}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="font-medium text-forest-dark">
                            {fila.cantidad_cargas}{" "}
                            {fila.cantidad_cargas === 1
                              ? "declaración"
                              : "declaraciones"}
                          </span>
                          <span className="block text-[11px] text-forest/65">
                            {fila.texto_secundario}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          {fila.vehiculo_asignado === "Sin asignar" ? (
                            <span className="text-forest/60">Sin asignar</span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-medium text-forest-dark">
                              <Truck className="h-3.5 w-3.5 text-castana" aria-hidden="true" />
                              {fila.vehiculo_asignado}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          {fila.estado_chip === "Asignada" ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-900">
                              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                              Asignada
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                              <Clock className="h-3 w-3" aria-hidden="true" />
                              Pendiente
                            </span>
                          )}
                        </td>
                      </tr>

                      {tieneMultiples && estaExpandido ? (
                        <tr className="bg-cream/35">
                          <td colSpan={6} className="px-4 py-2.5">
                            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-forest/70">
                              Desglose de declaraciones de {fila.nombre}
                            </p>
                            <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                              {fila.declaraciones.map((dec) => (
                                <div
                                  key={dec.id_carga}
                                  className="flex items-center justify-between rounded-md border border-forest/15 bg-white px-2.5 py-1.5 text-[11px]"
                                >
                                  <div>
                                    <span className="font-semibold text-forest-dark">
                                      Carga #{dec.id_carga}
                                    </span>
                                    <span className="block text-forest/70">
                                      {dec.temporada_nombre ?? "Sin temporada"} ·{" "}
                                      {dec.fecha_disponible}
                                    </span>
                                  </div>
                                  <div className="text-right">
                                    <span className="font-bold text-forest-dark">
                                      {formatearKg(dec.cantidad_kg)}
                                    </span>
                                    <span className="block text-forest/70">
                                      {dec.vehiculo_placa ?? "Sin asignar"}
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Sección Comunidades registradas */}
      <section
        aria-labelledby="titulo-comunidades-dashboard"
        className="rounded-xl border border-forest/15 bg-white p-5 shadow-sm"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="titulo-comunidades-dashboard"
              className="text-base font-bold text-forest-dark"
            >
              Comunidades registradas — {chipsComunidades.length} con registro
              geográfico
            </h2>
            <p className="text-xs text-forest/75">
              Kg pendientes sumados a partir de las declaraciones de sus
              productores.
            </p>
          </div>
        </div>

        {errorComunidades ? (
          <AlertaEstado
            tipo="error"
            titulo="No se pudieron cargar las comunidades"
            mensaje={errorComunidades}
          />
        ) : chipsComunidades.length === 0 ? (
          <p className="rounded-lg border border-dashed border-forest/20 p-4 text-center text-xs text-forest/70">
            No hay comunidades activas con registro geográfico.
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {comunidadesVisibles.map((com) => (
              <span
                key={com.id_comunidad}
                className="inline-flex items-center gap-1.5 rounded-full border border-forest/20 bg-cream/50 px-3 py-1 text-xs text-forest-dark"
              >
                <MapPin className="h-3.5 w-3.5 text-castana" aria-hidden="true" />
                <span className="font-medium">{com.nombre}</span>
                <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-forest-dark ring-1 ring-forest/15">
                  {formatearKg(com.kg_pendientes)}
                </span>
              </span>
            ))}

            {comunidadesRestantes > 0 ? (
              <button
                type="button"
                onClick={() => setMostrarTodasComunidades((prev) => !prev)}
                className="rounded-full border border-forest/25 bg-white px-3 py-1 text-xs font-semibold text-forest-dark hover:bg-forest/5"
              >
                {mostrarTodasComunidades
                  ? "Ver menos"
                  : `+ ${comunidadesRestantes} comunidades más`}
              </button>
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}
