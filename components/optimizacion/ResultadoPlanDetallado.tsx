"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  Fuel,
  Gauge,
  Route as RouteIcon,
  ShieldCheck,
  Truck,
} from "lucide-react";
import type { EntradaSolver, SalidaSolver } from "@/lib/validations/optimizer";
import {
  construirAnalisisPlan,
  type CoordenadaComunidad,
} from "@/lib/optimizer/analisis_plan";
import { VisorMapaBase } from "@/components/mapa/VisorMapaBase";

export type EstadoPlanPersistido = "borrador" | "aprobado" | "rechazado";

interface ResultadoPlanDetalladoProps {
  entrada: EntradaSolver;
  salida: SalidaSolver;
  salidaHeuristica?: SalidaSolver | null;
  coordenadas?: CoordenadaComunidad[];
  idPlan?: number | null;
  estadoPlan?: EstadoPlanPersistido | null;
  onPlanAprobado?: () => void;
}

function formatearBs(valor: number): string {
  return `Bs ${valor.toLocaleString("es-BO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function ResultadoPlanDetallado({
  entrada,
  salida,
  salidaHeuristica = null,
  coordenadas = [],
  idPlan = null,
  estadoPlan: estadoPlanInicial = null,
  onPlanAprobado,
}: ResultadoPlanDetalladoProps) {
  const router = useRouter();
  const [estadoPlan, setEstadoPlan] = useState<EstadoPlanPersistido | null>(
    estadoPlanInicial
  );
  const [reemplazarPlanificadas, setReemplazarPlanificadas] = useState(false);
  const [aprobando, setAprobando] = useState(false);
  const [mensajeAprobacion, setMensajeAprobacion] = useState<string | null>(null);
  const [errorAprobacion, setErrorAprobacion] = useState<string | null>(null);

  const analisis = useMemo(
    () =>
      construirAnalisisPlan(entrada, salida, salidaHeuristica, coordenadas),
    [entrada, salida, salidaHeuristica, coordenadas]
  );

  async function manejarAprobar() {
    if (!idPlan) return;
    setAprobando(true);
    setErrorAprobacion(null);
    setMensajeAprobacion(null);

    try {
      const res = await fetch("/api/planes/aprobar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id_plan: idPlan,
          reemplazar_planificadas: reemplazarPlanificadas,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        mensaje?: string;
      };

      if (!res.ok) {
        setErrorAprobacion(
          json.error ?? "No se pudo aprobar el plan de rutas."
        );
        return;
      }

      setEstadoPlan("aprobado");
      setMensajeAprobacion(
        json.mensaje ??
          "Plan aprobado correctamente. Cargas asignadas y rutas planificadas creadas."
      );
      onPlanAprobado?.();
      router.refresh();
    } catch (err) {
      setErrorAprobacion(
        err instanceof Error ? err.message : "Error de red al aprobar el plan."
      );
    } finally {
      setAprobando(false);
    }
  }

  return (
    <section
      aria-label="Explicación detallada del plan de rutas"
      className="space-y-6 rounded-xl border border-forest/15 bg-white p-5 shadow-sm"
    >
      {/* Cabecera: algoritmo, status, gap, tiempo y badge de optimalidad */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-forest/10 pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold text-forest-dark">
              Decisión del optimizador ({analisis.algoritmo})
            </h3>
            {idPlan !== null ? (
              <span className="rounded-full bg-forest/10 px-2.5 py-0.5 text-xs font-semibold text-forest-dark">
                Plan #{idPlan}
              </span>
            ) : null}
            {estadoPlan ? (
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  estadoPlan === "aprobado"
                    ? "bg-emerald-100 text-emerald-900"
                    : estadoPlan === "borrador"
                      ? "bg-amber-100 text-amber-900"
                      : "bg-red-100 text-red-900"
                }`}
              >
                Estado del plan: {estadoPlan.toUpperCase()}
              </span>
            ) : null}
          </div>
          <p className="text-xs text-forest/75">
            Fecha: <strong>{analisis.fecha}</strong> · Centro de acopio (DEPOT):{" "}
            <strong>{analisis.deposito_nombre}</strong> · Todas las cifras provienen del snapshot y del solver.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              analisis.es_optima_probada
                ? "bg-emerald-100 text-emerald-900"
                : "bg-amber-100 text-amber-900"
            }`}
          >
            {analisis.etiqueta_optimalidad}
          </span>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-800">
            Status: {analisis.estado_solver}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-800">
            <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
            Gap:{" "}
            {analisis.gap_porcentual !== null
              ? `${analisis.gap_porcentual.toFixed(2)}%`
              : "N/D"}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-800">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            Tiempo:{" "}
            {analisis.tiempo_ms !== null ? `${analisis.tiempo_ms} ms` : "N/D"}
          </span>
          {idPlan !== null ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <a
                href={`/api/planes/${idPlan}/informe?formato=docx`}
                className="inline-flex items-center gap-1 rounded-lg border border-forest/20 bg-white px-2.5 py-1 text-xs font-semibold text-forest-dark hover:bg-forest/5"
              >
                <FileText className="h-3.5 w-3.5 text-castana" aria-hidden="true" />
                Descargar DOCX
              </a>
              <a
                href={`/api/planes/${idPlan}/informe?formato=txt`}
                className="inline-flex items-center gap-1 rounded-lg border border-forest/20 bg-white px-2.5 py-1 text-xs font-semibold text-forest-dark hover:bg-forest/5"
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                Descargar TXT
              </a>
            </div>
          ) : null}
        </div>
      </div>

      {/* Barra de aprobación cuando el plan está guardado como borrador */}
      {idPlan !== null && estadoPlan === "borrador" && analisis.factible && analisis.total_rutas > 0 ? (
        <div className="flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-amber-950">
              Plan guardado en borrador — las cargas aún no han sido modificadas
            </p>
            <p className="text-xs text-amber-900/90">
              Al aprobar este plan se crearán las rutas planificadas y las cargas asignadas pasarán de{" "}
              <code>pendiente</code> a <code>asignada</code>.
            </p>
            <label className="mt-1 inline-flex cursor-pointer items-center gap-2 text-xs text-amber-950">
              <input
                type="checkbox"
                checked={reemplazarPlanificadas}
                onChange={(e) => setReemplazarPlanificadas(e.target.checked)}
                className="accent-castana"
              />
              Reemplazar rutas en estado planificada del mismo centro y fecha
            </label>
          </div>
          <button
            type="button"
            onClick={manejarAprobar}
            disabled={aprobando}
            className="shrink-0 rounded-lg bg-castana px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-castana/90 disabled:opacity-50"
          >
            {aprobando ? "Aprobando plan…" : "Aprobar plan y asignar cargas"}
          </button>
        </div>
      ) : null}

      {mensajeAprobacion ? (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-900"
        >
          {mensajeAprobacion}
        </div>
      ) : null}
      {errorAprobacion ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-900"
        >
          {errorAprobacion}
        </div>
      ) : null}

      {/* Indicadores generales + desglose completo de costos */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-forest/15 bg-cream/40 p-3">
          <p className="text-xs text-forest/70">Carga planificada</p>
          <p className="text-lg font-bold text-forest-dark">
            {analisis.total_kg_planificados.toLocaleString("es-BO")} kg
          </p>
          <p className="text-xs text-forest/65">
            {analisis.total_rutas} vehículo(s) usado(s) de {analisis.total_vehiculos_disponibles} disponibles
          </p>
        </div>
        <div className="rounded-lg border border-forest/15 bg-cream/40 p-3">
          <p className="text-xs text-forest/70">Distancia vial total</p>
          <p className="text-lg font-bold text-forest-dark">
            {analisis.total_km_viales.toFixed(2)} km
          </p>
          <p className="text-xs text-forest/65">
            Calculada sobre matriz vial dirigida
          </p>
        </div>
        <div className="rounded-lg border border-forest/15 bg-cream/40 p-3">
          <p className="text-xs text-forest/70">Costo total operativo</p>
          <p className="text-lg font-bold text-forest-dark">
            {formatearBs(analisis.costo_total.total)}
          </p>
          <p className="text-xs text-forest/65">
            Combustible + mant. + chofer + ayudantes + otros
          </p>
        </div>
        <div className="rounded-lg border border-forest/15 bg-cream/40 p-3">
          <p className="text-xs text-forest/70">Comparación vs baseline heurístico</p>
          {analisis.comparacion_baseline.calculable &&
          analisis.comparacion_baseline.ahorro_absoluto_bs !== null &&
          analisis.comparacion_baseline.ahorro_porcentual !== null ? (
            <>
              <p
                className={`text-lg font-bold ${
                  analisis.comparacion_baseline.ahorro_absoluto_bs >= 0
                    ? "text-emerald-700"
                    : "text-amber-700"
                }`}
              >
                {analisis.comparacion_baseline.ahorro_absoluto_bs >= 0 ? "+" : ""}
                {formatearBs(analisis.comparacion_baseline.ahorro_absoluto_bs)} (
                {analisis.comparacion_baseline.ahorro_porcentual.toFixed(2)}%)
              </p>
              <p className="text-xs text-forest/65">
                Baseline:{" "}
                {formatearBs(analisis.comparacion_baseline.costo_baseline_bs ?? 0)}
              </p>
            </>
          ) : (
            <>
              <p className="text-sm font-semibold text-forest-dark">
                No calculable
              </p>
              <p className="text-xs text-forest/65">
                {analisis.comparacion_baseline.nota}
              </p>
            </>
          )}
        </div>
      </div>

      {/* Desglose global de costos */}
      <div className="rounded-lg border border-forest/15 bg-slate-50/70 p-4">
        <h4 className="mb-3 text-xs font-bold uppercase tracking-wide text-forest-dark">
          Desglose total de costos operativos
        </h4>
        <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-6">
          <div>
            <p className="text-forest/65">Combustible</p>
            <p className="font-semibold text-forest-dark">
              {formatearBs(analisis.costo_total.combustible)}
            </p>
          </div>
          <div>
            <p className="text-forest/65">Mantenimiento</p>
            <p className="font-semibold text-forest-dark">
              {formatearBs(analisis.costo_total.mantenimiento)}
            </p>
          </div>
          <div>
            <p className="text-forest/65">Chofer</p>
            <p className="font-semibold text-forest-dark">
              {formatearBs(analisis.costo_total.chofer)}
            </p>
          </div>
          <div>
            <p className="text-forest/65">Ayudantes</p>
            <p className="font-semibold text-forest-dark">
              {formatearBs(analisis.costo_total.ayudantes)}
            </p>
          </div>
          <div>
            <p className="text-forest/65">Otros</p>
            <p className="font-semibold text-forest-dark">
              {formatearBs(analisis.costo_total.otros)}
            </p>
          </div>
          <div>
            <p className="text-forest/65">Total</p>
            <p className="font-bold text-castana">
              {formatearBs(analisis.costo_total.total)}
            </p>
          </div>
        </div>
      </div>

      {/* Restricciones cumplidas y Advertencias */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-4">
          <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-emerald-900">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Restricciones cumplidas
          </h4>
          {analisis.restricciones_cumplidas.length > 0 ? (
            <ul className="space-y-1.5 text-xs text-emerald-950">
              {analisis.restricciones_cumplidas.map((item, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <CheckCircle2
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-emerald-900/80">
              No se generaron rutas factibles que cumplan las restricciones.
            </p>
          )}
        </div>

        <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-4">
          <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-amber-900">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            Advertencias y observaciones
          </h4>
          {analisis.advertencias.length > 0 ? (
            <ul className="space-y-1.5 text-xs text-amber-950">
              {analisis.advertencias.map((adv, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <AlertTriangle
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700"
                    aria-hidden="true"
                  />
                  <span>{adv}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-amber-900/80">
              Sin advertencias registradas en el snapshot.
            </p>
          )}
        </div>
      </div>

      {/* Explicación detallada por vehículo seleccionado */}
      {analisis.rutas_explicadas.length > 0 ? (
        <div className="space-y-3">
          <h4 className="text-sm font-bold text-forest-dark">
            Vehículos seleccionados y justificación de factibilidad
          </h4>
          <div className="grid gap-4 lg:grid-cols-2">
            {analisis.rutas_explicadas.map((r) => (
              <article
                key={r.id_vehiculo}
                className="space-y-3 rounded-xl border border-forest/15 bg-cream/30 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Truck className="h-4 w-4 text-castana" aria-hidden="true" />
                    <span className="text-sm font-bold text-forest-dark">
                      {r.placa}
                    </span>
                    {r.tipo_combustible ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-forest-dark ring-1 ring-forest/15">
                        <Fuel className="h-3 w-3" aria-hidden="true" />
                        {r.tipo_combustible}
                        {r.consumo_litros_100km
                          ? ` (${r.consumo_litros_100km} L/100km)`
                          : ""}
                      </span>
                    ) : null}
                  </div>
                  <span className="text-xs font-semibold text-castana">
                    {formatearBs(r.desglose_costo.total)}
                  </span>
                </div>

                {/* Capacidad utilizada */}
                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-forest-dark">
                    <span>
                      Capacidad utilizada: <strong>{r.demanda_total_kg} kg</strong> /{" "}
                      {r.capacidad_kg} kg
                    </span>
                    <span className="font-semibold">
                      {r.utilizacion_pct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-forest/10">
                    <div
                      className="h-full rounded-full bg-leaf"
                      style={{
                        width: `${Math.min(100, Math.max(0, r.utilizacion_pct))}%`,
                      }}
                    />
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-forest/85">
                  {r.motivo_factibilidad}
                </p>

                {/* Orden de comunidades */}
                <div>
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-forest/70">
                    Secuencia de paradas ({r.paradas.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {r.paradas.map((p) => (
                      <span
                        key={`${r.id_vehiculo}-${p.orden}`}
                        className="rounded-md bg-white px-2 py-1 text-xs text-forest-dark ring-1 ring-forest/15"
                      >
                        <strong>#{p.orden}</strong> {p.nombre} ({p.demanda_kg} kg)
                      </span>
                    ))}
                  </div>
                </div>

                {/* Costo por componente */}
                <div className="grid grid-cols-3 gap-2 border-t border-forest/10 pt-2 text-[11px] text-forest/85 sm:grid-cols-5">
                  <span>Comb: {formatearBs(r.desglose_costo.combustible)}</span>
                  <span>Mant: {formatearBs(r.desglose_costo.mantenimiento)}</span>
                  <span>Chofer: {formatearBs(r.desglose_costo.chofer)}</span>
                  <span>Ayud: {formatearBs(r.desglose_costo.ayudantes)}</span>
                  <span>Otros: {formatearBs(r.desglose_costo.otros)}</span>
                </div>
              </article>
            ))}
          </div>
        </div>
      ) : null}

      {/* Mapa secuencial */}
      {analisis.nodos_mapa.length > 0 && analisis.rutas_mapa.length > 0 ? (
        <VisorMapaBase
          nodos={analisis.nodos_mapa}
          rutas={analisis.rutas_mapa}
          totalNodos={analisis.nodos_mapa.length}
          totalRutas={analisis.rutas_mapa.length}
        />
      ) : null}

      {/* Tabla de tramos */}
      {analisis.tramos_globales.length > 0 ? (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <RouteIcon className="h-4 w-4 text-forest" aria-hidden="true" />
            <h4 className="text-sm font-bold text-forest-dark">
              Tabla de tramos viales (secuencia DEPOT → comunidades → DEPOT)
            </h4>
          </div>
          <div className="overflow-x-auto rounded-lg border border-forest/15">
            <table className="min-w-full divide-y divide-forest/10 text-left text-xs">
              <thead className="bg-forest/5 font-semibold text-forest-dark">
                <tr>
                  <th className="px-3 py-2">Vehículo</th>
                  <th className="px-3 py-2">Tramo</th>
                  <th className="px-3 py-2">Origen</th>
                  <th className="px-3 py-2">Destino</th>
                  <th className="px-3 py-2 text-right">Recogido (kg)</th>
                  <th className="px-3 py-2 text-right">Acumulado (kg)</th>
                  <th className="px-3 py-2 text-right">Tramo (km)</th>
                  <th className="px-3 py-2 text-right">Acumulado (km)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-forest/10 bg-white">
                {analisis.tramos_globales.map((t) => (
                  <tr
                    key={`${t.id_vehiculo}-${t.orden_tramo}`}
                    className="hover:bg-cream/30"
                  >
                    <td className="px-3 py-2 font-medium text-forest-dark">
                      {t.placa}
                    </td>
                    <td className="px-3 py-2">{t.orden_tramo}</td>
                    <td className="px-3 py-2">{t.origen_nombre}</td>
                    <td className="px-3 py-2">
                      {t.destino_nombre}{" "}
                      <span className="text-[10px] text-forest/60">
                        ({t.tipo_destino})
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right">
                      {t.kg_recogidos.toLocaleString("es-BO")}
                    </td>
                    <td className="px-3 py-2 text-right font-medium">
                      {t.kg_acumulados.toLocaleString("es-BO")}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {t.km_tramo.toFixed(2)}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold">
                      {t.km_acumulados.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </section>
  );
}
