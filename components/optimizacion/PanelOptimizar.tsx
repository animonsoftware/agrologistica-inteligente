"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import type { Comunidad, Temporada } from "@/lib/types/dominio";
import type { EntradaSolver, SalidaSolver } from "@/lib/validations/optimizer";
import type { EstadoMILP } from "@/lib/optimizer/milp";
import {
  ResultadoPlanDetallado,
  type EstadoPlanPersistido,
} from "@/components/optimizacion/ResultadoPlanDetallado";

interface VehiculoOpt {
  id_vehiculo: number;
  placa: string;
  capacidad_kg: number;
  combustible_por_km: number;
  mantenimiento_por_km: number;
  costo_chofer_recorrido: number;
  costo_ayudantes_recorrido: number;
}

interface CentroOpt {
  id_centro: number;
  nombre: string;
  id_comunidad: number;
}

interface CargaOpt {
  id_carga: number;
  cantidad_kg: number;
  id_productor: number;
  id_temporada: number;
  id_comunidad: number;
}

interface DistanciaOpt {
  id_origen: number;
  id_destino: number;
  distancia_km: number;
}

interface PanelOptimizarProps {
  temporadas: Temporada[];
  centros: CentroOpt[];
  vehiculos: VehiculoOpt[];
  cargas: CargaOpt[];
  comunidades: Comunidad[];
  distancias: DistanciaOpt[];
  idConfigActiva: number | null;
  bloqueado: boolean;
}

type EstadoEjecucion = "idle" | "ejecutando" | "exitoso" | "error";

interface SalidaMilpUi extends SalidaSolver {
  estado_milp?: EstadoMILP;
  gap_porcentual?: number | null;
  tiempo_ms?: number;
  costo_total_bs?: number;
  costo_baseline_heuristico?: number | null;
  ahorro_vs_baseline?: number | null;
  ahorro_porcentual_vs_baseline?: number | null;
  justificacion_es?: string;
}

interface RespuestaApiOptimizar {
  id_plan: number | null;
  estado_plan?: EstadoPlanPersistido | null;
  modo: string;
  entrada: EntradaSolver;
  salida: SalidaMilpUi;
  salida_milp?: SalidaMilpUi | null;
  salida_heuristica?: SalidaSolver | null;
}

function obtenerFechaHoy(): string {
  return new Date().toISOString().slice(0, 10);
}

export function PanelOptimizar({
  temporadas,
  centros,
  vehiculos,
  cargas,
  comunidades,
  bloqueado,
}: PanelOptimizarProps) {
  const [idTemporada, setIdTemporada] = useState<string>("");
  const [idCentro, setIdCentro] = useState<string>("");
  const [fecha, setFecha] = useState<string>(obtenerFechaHoy);
  const [modo, setModo] = useState<"milp" | "heuristica">("milp");
  const [estado, setEstado] = useState<EstadoEjecucion>("idle");
  const [mensaje, setMensaje] = useState<string>("");
  const [respuesta, setRespuesta] = useState<RespuestaApiOptimizar | null>(null);

  const cargasFiltradas = idTemporada
    ? cargas.filter((c) => c.id_temporada === Number(idTemporada))
    : cargas;
  const temporadaSinCargas = Boolean(idTemporada) && cargasFiltradas.length === 0;

  async function solicitarOptimizacion(persistir: boolean) {
    if (!idTemporada || !idCentro || !fecha) {
      setMensaje("Selecciona una fecha, temporada y centro de acopio.");
      return;
    }
    if (temporadaSinCargas) {
      setMensaje("La temporada seleccionada no tiene cargas pendientes elegibles.");
      return;
    }
    setEstado("ejecutando");
    setMensaje(persistir ? "Guardando plan en la base de datos…" : "");

    try {
      const res = await fetch("/api/optimizar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fecha,
          id_temporada: Number(idTemporada),
          id_centro: Number(idCentro),
          semilla: 42,
          persistir,
          reemplazar_planificadas: false,
          modo,
        }),
      });

      const json: unknown = await res.json();

      if (!res.ok) {
        const err = json as { error?: string; detalles?: string[] };
        setEstado("error");
        setMensaje(
          err.detalles?.length
            ? `${err.error ?? "Error"} (${err.detalles.join("; ")})`
            : (err.error ?? "Error desconocido al ejecutar el solver.")
        );
        return;
      }

      const data = json as RespuestaApiOptimizar;
      setEstado("exitoso");
      setRespuesta(data);
      if (persistir && data.id_plan !== null) {
        setMensaje(
          `Borrador del plan #${data.id_plan} guardado sin modificar las cargas. Revísalo y presiona "Aprobar plan y asignar cargas" para confirmar.`
        );
      } else if (persistir) {
        setMensaje("No se generaron rutas para persistir.");
      }
    } catch (e) {
      setEstado("error");
      setMensaje(e instanceof Error ? e.message : "Error de red.");
    }
  }

  function descargarJson() {
    if (!respuesta) return;
    const blob = new Blob([JSON.stringify(respuesta, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = `plan-rutas-${fecha}.json`;
    enlace.click();
    URL.revokeObjectURL(url);
  }

  const salida = respuesta?.salida as SalidaMilpUi | undefined;

  return (
    <div className="space-y-5">
      <div className="grid gap-4 rounded-xl border border-forest/15 bg-white p-5 shadow-sm sm:grid-cols-3">
        <div>
          <label htmlFor="fecha" className="mb-1 block text-xs font-medium text-forest-dark">
            Fecha de recolección *
          </label>
          <input
            id="fecha"
            type="date"
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            disabled={bloqueado}
            className="w-full rounded-lg border border-forest/20 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-leaf disabled:opacity-50"
          />
        </div>

        <div>
          <label htmlFor="id_temporada" className="mb-1 block text-xs font-medium text-forest-dark">
            Temporada *
          </label>
          <select
            id="id_temporada"
            value={idTemporada}
            onChange={(e) => setIdTemporada(e.target.value)}
            disabled={bloqueado}
            className="w-full rounded-lg border border-forest/20 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-leaf disabled:opacity-50"
          >
            <option value="">Seleccionar temporada…</option>
            {temporadas.map((t) => (
              <option key={t.id_temporada} value={t.id_temporada}>
                {t.nombre}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="id_centro" className="mb-1 block text-xs font-medium text-forest-dark">
            Centro de acopio (DEPOT) *
          </label>
          <select
            id="id_centro"
            value={idCentro}
            onChange={(e) => setIdCentro(e.target.value)}
            disabled={bloqueado}
            className="w-full rounded-lg border border-forest/20 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-leaf disabled:opacity-50"
          >
            <option value="">Seleccionar centro…</option>
            {centros.map((c) => (
              <option key={c.id_centro} value={c.id_centro}>
                {c.nombre}
              </option>
            ))}
          </select>
        </div>

        <div className="col-span-full text-xs text-forest/60">
          Cargas pendientes para esta temporada:{" "}
          <span className="font-semibold text-forest-dark">{cargasFiltradas.length}</span> ·
          Vehículos disponibles:{" "}
          <span className="font-semibold text-forest-dark">{vehiculos.length}</span>
          {temporadaSinCargas ? (
            <span className="mt-2 block font-medium text-amber-700">
              La temporada seleccionada no tiene cargas pendientes elegibles. Registra
              cargas o elige otra temporada.
            </span>
          ) : null}
        </div>

        {/* Selector de modo solver */}
        <div className="col-span-full">
          <p className="mb-1 text-xs font-medium text-forest-dark">Modo del solver</p>
          <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:gap-3">
            <label className="flex min-w-0 cursor-pointer items-start gap-2 text-xs text-forest-dark">
              <input
                type="radio"
                name="modo"
                value="milp"
                checked={modo === "milp"}
                onChange={() => setModo("milp")}
                disabled={bloqueado}
                className="accent-leaf"
              />
              <span>
                <strong>MILP con HiGHS</strong>{" "}
                <span className="text-forest/60">
                  (resuelve MILP; solo certifica optimalidad si HiGHS cierra el gap)
                </span>
              </span>
            </label>
            <label className="flex min-w-0 cursor-pointer items-start gap-2 text-xs text-forest-dark">
              <input
                type="radio"
                name="modo"
                value="heuristica"
                checked={modo === "heuristica"}
                onChange={() => setModo("heuristica")}
                disabled={bloqueado}
                className="accent-leaf"
              />
              <span>
                <strong>Heurística Clarke-Wright</strong>{" "}
                <span className="text-forest/60">(rápido, sin prueba de optimalidad)</span>
              </span>
            </label>
          </div>
        </div>

        <div className="col-span-full flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => solicitarOptimizacion(false)}
            disabled={
              bloqueado ||
              estado === "ejecutando" ||
              !idTemporada ||
              !idCentro ||
              !fecha ||
              temporadaSinCargas
            }
            className="rounded-lg bg-forest px-5 py-2 text-sm font-semibold text-white hover:bg-forest-dark disabled:opacity-50"
          >
            {estado === "ejecutando" ? "Calculando…" : "Calcular rutas"}
          </button>

          {salida && salida.rutas.length > 0 && respuesta?.id_plan === null ? (
            <button
              type="button"
              onClick={() => solicitarOptimizacion(true)}
              disabled={estado === "ejecutando" || temporadaSinCargas}
              className="rounded-lg border border-leaf bg-white px-5 py-2 text-sm font-semibold text-forest-dark hover:bg-leaf/10 disabled:opacity-50"
            >
              Guardar borrador (sin asignar cargas)
            </button>
          ) : null}

          {respuesta ? (
            <button
              type="button"
              onClick={descargarJson}
              className="inline-flex items-center gap-2 rounded-lg border border-forest/20 bg-white px-4 py-2 text-sm font-medium text-forest-dark hover:bg-forest/5"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Exportar JSON
            </button>
          ) : null}
        </div>

        {mensaje ? (
          <p
            role="alert"
            className={`col-span-full text-sm font-medium ${estado === "error" ? "text-red-600" : "text-leaf"}`}
          >
            {mensaje}
          </p>
        ) : null}
      </div>

      {salida && respuesta?.entrada ? (
        <div className="space-y-4">
          <ResultadoPlanDetallado
            entrada={respuesta.entrada}
            salida={salida}
            salidaHeuristica={respuesta.salida_heuristica ?? null}
            coordenadas={comunidades.map((c) => ({
              id_comunidad: c.id_comunidad,
              nombre: c.nombre,
              latitud: Number(c.latitud),
              longitud: Number(c.longitud),
            }))}
            idPlan={respuesta.id_plan}
            estadoPlan={respuesta.estado_plan ?? (respuesta.id_plan ? "borrador" : null)}
          />

          <details className="rounded-xl border border-forest/15 bg-white p-4 text-xs shadow-sm">
            <summary className="cursor-pointer font-medium text-forest/80 hover:text-forest-dark">
              Ver JSON completo del snapshot y del solver
            </summary>
            <pre className="mt-2 overflow-x-auto rounded-lg bg-forest/5 p-4 leading-relaxed text-forest-dark">
              {JSON.stringify(respuesta, null, 2)}
            </pre>
          </details>
        </div>
      ) : null}
    </div>
  );
}
