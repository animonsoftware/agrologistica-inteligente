"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Route, Sparkles, Truck } from "lucide-react";
import { AlertaEstado } from "@/components/ui/AlertaEstado";
import {
  optimizarMisRutas,
  type RespuestaOptimizacionProductor,
} from "@/lib/actions/optimizar_productor";

export interface TemporadaOptimizarOpcion {
  id_temporada: number;
  nombre: string;
  fecha_inicio: string;
  fecha_fin: string;
}

export interface CentroOptimizarOpcion {
  id_centro: number;
  nombre: string;
}

export interface VehiculoOptimizarOpcion {
  id_vehiculo: number;
  placa: string;
  capacidad_kg: number;
}

export interface CargaOptimizarOpcion {
  id_carga: number;
  cantidad_kg: number;
  fecha_disponible: string;
  id_temporada: number;
}

interface PanelOptimizarProductorProps {
  temporadas: TemporadaOptimizarOpcion[];
  centros: CentroOptimizarOpcion[];
  vehiculos: VehiculoOptimizarOpcion[];
  cargas: CargaOptimizarOpcion[];
  comunidadOrigen: string | null;
  fechaSugerida: string;
}

function formatearKg(valor: number): string {
  return valor.toLocaleString("es-BO", { maximumFractionDigits: 2 });
}

function formatearBs(valor: number): string {
  return valor.toLocaleString("es-BO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function PanelOptimizarProductor({
  temporadas,
  centros,
  vehiculos,
  cargas,
  comunidadOrigen,
  fechaSugerida,
}: PanelOptimizarProductorProps) {
  const router = useRouter();
  const [pendiente, startTransition] = useTransition();
  const [idTemporada, setIdTemporada] = useState<string>("");
  const [idCentro, setIdCentro] = useState<string>(
    centros[0] ? String(centros[0].id_centro) : ""
  );
  const [fecha, setFecha] = useState<string>(fechaSugerida);
  const [resultado, setResultado] =
    useState<RespuestaOptimizacionProductor | null>(null);

  const temporada =
    temporadas.find((t) => String(t.id_temporada) === idTemporada) ?? null;

  const cargasElegibles = useMemo(() => {
    if (!temporada || !fecha) return [];
    const id = temporada.id_temporada;
    return cargas.filter(
      (c) => c.id_temporada === id && c.fecha_disponible <= fecha
    );
  }, [cargas, temporada, fecha]);

  const totalKg = useMemo(
    () => cargasElegibles.reduce((suma, c) => suma + c.cantidad_kg, 0),
    [cargasElegibles]
  );

  const capacidadTotal = useMemo(
    () => vehiculos.reduce((suma, v) => suma + v.capacidad_kg, 0),
    [vehiculos]
  );

  const capacidadMaxima = useMemo(
    () => vehiculos.reduce((maximo, v) => Math.max(maximo, v.capacidad_kg), 0),
    [vehiculos]
  );

  const cargaMayorQueFlota = useMemo(
    () =>
      capacidadMaxima > 0 &&
      cargasElegibles.some((c) => c.cantidad_kg > capacidadMaxima),
    [cargasElegibles, capacidadMaxima]
  );

  const excedeCapacidadTotal =
    capacidadTotal > 0 && totalKg > capacidadTotal;

  const fueraDeTemporada =
    Boolean(temporada) &&
    Boolean(fecha) &&
    (fecha < temporada!.fecha_inicio || fecha > temporada!.fecha_fin);

  const sinCargas = Boolean(temporada) && cargasElegibles.length === 0;

  const bloqueado =
    pendiente ||
    !temporada ||
    !idCentro ||
    !fecha ||
    cargasElegibles.length === 0 ||
    vehiculos.length === 0 ||
    excedeCapacidadTotal ||
    cargaMayorQueFlota ||
    fueraDeTemporada;

  function optimizar() {
    if (bloqueado || !temporada) return;
    setResultado(null);
    startTransition(async () => {
      const res = await optimizarMisRutas({
        id_temporada: temporada.id_temporada,
        id_centro: Number(idCentro),
        fecha,
      });
      setResultado(res);
      if (res.ok) {
        router.refresh();
      }
    });
  }

  return (
    <section className="space-y-5 rounded-xl border border-castana/25 bg-white p-5 shadow-sm">
      <div className="flex items-start gap-2">
        <Sparkles
          className="mt-0.5 h-5 w-5 shrink-0 text-castana"
          aria-hidden="true"
        />
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-forest-dark">
            Optimizar mis rutas
          </h2>
          <p className="text-xs text-forest/70">
            Reparte tus cargas pendientes entre tus vehículos disponibles
            buscando una asignación de bajo costo. Cada ruta sale desde el lugar
            de recogida de sus cargas. Comunidad de tu perfil:{" "}
            {comunidadOrigen ?? "sin definir"}.
          </p>
        </div>
      </div>

      {resultado ? (
        <AlertaEstado
          tipo={resultado.ok ? "exito" : "error"}
          titulo={
            resultado.ok
              ? "Rutas creadas"
              : "No se pudieron crear las rutas"
          }
          mensaje={resultado.mensaje}
        />
      ) : null}

      <div className="grid min-w-0 gap-4 sm:grid-cols-3">
        <div className="min-w-0">
          <label
            htmlFor="opt-temporada"
            className="mb-1 block text-xs font-medium text-forest-dark"
          >
            Temporada *
          </label>
          <select
            id="opt-temporada"
            value={idTemporada}
            onChange={(e) => {
              setIdTemporada(e.target.value);
              setResultado(null);
            }}
            disabled={pendiente}
            className="w-full rounded-lg border border-forest/20 bg-white px-3 py-2 text-sm text-forest-dark focus:outline-2 focus:outline-leaf"
          >
            <option value="">Seleccionar temporada…</option>
            {temporadas.map((t) => (
              <option key={t.id_temporada} value={t.id_temporada}>
                {t.nombre} ({t.fecha_inicio} a {t.fecha_fin})
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-0">
          <label
            htmlFor="opt-centro"
            className="mb-1 block text-xs font-medium text-forest-dark"
          >
            Centro de acopio *
          </label>
          <select
            id="opt-centro"
            value={idCentro}
            onChange={(e) => {
              setIdCentro(e.target.value);
              setResultado(null);
            }}
            disabled={pendiente}
            className="w-full rounded-lg border border-forest/20 bg-white px-3 py-2 text-sm text-forest-dark focus:outline-2 focus:outline-leaf"
          >
            <option value="">Seleccionar centro…</option>
            {centros.map((c) => (
              <option key={c.id_centro} value={c.id_centro}>
                {c.nombre}
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-0">
          <label
            htmlFor="opt-fecha"
            className="mb-1 block text-xs font-medium text-forest-dark"
          >
            Fecha de recolección *
          </label>
          <input
            id="opt-fecha"
            type="date"
            value={fecha}
            min={temporada?.fecha_inicio}
            max={temporada?.fecha_fin}
            onChange={(e) => {
              setFecha(e.target.value);
              setResultado(null);
            }}
            disabled={pendiente}
            className="w-full rounded-lg border border-forest/20 bg-white px-3 py-2 text-sm text-forest-dark focus:outline-2 focus:outline-leaf"
          />
        </div>
      </div>

      {!temporada ? (
        <p className="text-xs text-forest/60">
          Elige una temporada para contar tus cargas pendientes elegibles.
        </p>
      ) : (
        <div className="grid gap-3 rounded-lg bg-cream/60 px-4 py-3 text-sm sm:grid-cols-2 xl:grid-cols-4">
          <span className="text-forest-dark">
            Cargas elegibles:{" "}
            <strong>{cargasElegibles.length}</strong>
          </span>
          <span className="text-forest-dark">
            Total a recoger: <strong>{formatearKg(totalKg)} kg</strong>
          </span>
          <span className="text-forest-dark">
            Capacidad de tu flota:{" "}
            <strong>{formatearKg(capacidadTotal)} kg</strong>
          </span>
          <span className="text-forest-dark">
            Vehículos disponibles: <strong>{vehiculos.length}</strong>
          </span>
        </div>
      )}

      {fueraDeTemporada ? (
        <AlertaEstado
          tipo="advertencia"
          titulo="Fecha fuera de temporada"
          mensaje={`La fecha debe estar entre ${temporada!.fecha_inicio} y ${temporada!.fecha_fin}.`}
        />
      ) : null}

      {sinCargas && !resultado?.ok ? (
        <AlertaEstado
          tipo="info"
          titulo="Sin cargas elegibles"
          mensaje="No tienes cargas pendientes de esta temporada disponibles para la fecha seleccionada."
        />
      ) : null}

      {excedeCapacidadTotal ? (
        <AlertaEstado
          tipo="advertencia"
          titulo="La demanda supera la capacidad de tu flota"
          mensaje={`Tus cargas suman ${formatearKg(totalKg)} kg y tus vehículos disponibles suman ${formatearKg(capacidadTotal)} kg. Registra más vehículos o divide las cargas.`}
        />
      ) : null}

      {cargaMayorQueFlota ? (
        <AlertaEstado
          tipo="advertencia"
          titulo="Una carga supera la capacidad máxima"
          mensaje="Alguna carga pesa más que el vehículo con mayor capacidad de tu flota. Ajusta la carga o registra un vehículo más grande."
        />
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-1.5 text-xs text-forest/60">
          <Truck className="h-4 w-4" aria-hidden="true" />
          Se excluyen los vehículos que ya tienen una ruta en la fecha elegida.
        </p>
        <button
          type="button"
          onClick={optimizar}
          disabled={bloqueado}
          className="inline-flex items-center gap-2 rounded-lg bg-forest-dark px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-forest disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          {pendiente ? "Optimizando…" : "Optimizar y crear rutas"}
        </button>
      </div>

      {resultado?.ok && resultado.rutas && resultado.rutas.length > 0 ? (
        <div className="space-y-4">
          <div className="grid gap-3 rounded-lg bg-cream/60 px-4 py-3 text-sm sm:grid-cols-2 xl:grid-cols-4">
            <span className="text-forest-dark">
              Rutas creadas: <strong>{resultado.rutas.length}</strong>
            </span>
            <span className="text-forest-dark">
              Total asignado:{" "}
              <strong>{formatearKg(resultado.total_kg ?? 0)} kg</strong>
            </span>
            <span className="text-forest-dark">
              Distancia total:{" "}
              <strong>{formatearKg(resultado.total_km ?? 0)} km</strong>
            </span>
            <span className="text-forest-dark">
              Costo total:{" "}
              <strong>Bs {formatearBs(resultado.total_costo ?? 0)}</strong>
            </span>
          </div>

          <div className="overflow-x-auto rounded-lg border border-forest/15">
            <table className="min-w-full divide-y divide-forest/10 text-sm">
              <thead className="bg-forest/5 text-left text-xs uppercase tracking-wide text-forest/70">
                <tr>
                  <th className="px-3 py-2 font-semibold">Ruta</th>
                  <th className="px-3 py-2 font-semibold">Lugar de recogida</th>
                  <th className="px-3 py-2 font-semibold">Vehículo</th>
                  <th className="px-3 py-2 font-semibold">Cargas</th>
                  <th className="px-3 py-2 text-right font-semibold">kg</th>
                  <th className="px-3 py-2 text-right font-semibold">km</th>
                  <th className="px-3 py-2 text-right font-semibold">Costo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-forest/10">
                {resultado.rutas.map((r) => (
                  <tr key={`${r.id_ruta}-${r.id_vehiculo}`}>
                    <td className="px-3 py-2 font-semibold text-forest-dark">
                      #{r.id_ruta}
                    </td>
                    <td className="px-3 py-2 text-forest-dark">
                      {r.comunidad_recogida_nombre}
                    </td>
                    <td className="px-3 py-2 text-forest-dark">{r.placa}</td>
                    <td className="px-3 py-2 text-forest/80">
                      {r.ids_carga.map((id) => `#${id}`).join(", ")}
                    </td>
                    <td className="px-3 py-2 text-right text-forest-dark">
                      {formatearKg(r.demanda_kg)}
                    </td>
                    <td className="px-3 py-2 text-right text-forest/80">
                      {formatearKg(r.distancia_km)}
                    </td>
                    <td className="px-3 py-2 text-right text-forest-dark">
                      Bs {formatearBs(r.costo_total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="text-sm text-forest/80">
            <Link
              href="/usuario/rutas"
              className="inline-flex items-center gap-1 font-semibold text-castana hover:underline"
            >
              <Route className="h-4 w-4" aria-hidden="true" />
              Ver mis rutas
            </Link>
          </p>
        </div>
      ) : null}

      {resultado && !resultado.ok && resultado.cargas_no_asignadas?.length ? (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <p className="font-semibold">Cargas no asignadas</p>
          <ul className="mt-1 list-inside list-disc">
            {resultado.cargas_no_asignadas.map((c) => (
              <li key={c.id_carga}>
                Carga #{c.id_carga}: {formatearKg(c.cantidad_kg)} kg
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
