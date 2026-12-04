"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Route } from "lucide-react";
import { crearMiRuta } from "@/lib/actions/mis_rutas";
import { AlertaEstado } from "@/components/ui/AlertaEstado";
import type { EstadoAccion } from "@/lib/actions/comunidades";

export interface VehiculoRutaOpcion {
  id_vehiculo: number;
  placa: string;
  capacidad_kg: number;
}

export interface CentroRutaOpcion {
  id_centro: number;
  nombre: string;
}

export interface CargaRutaOpcion {
  id_carga: number;
  cantidad_kg: number;
  fecha_disponible: string;
  id_comunidad_recogida: number | null;
  comunidad_recogida_nombre: string;
}

interface FormularioRutaProductorProps {
  vehiculos: VehiculoRutaOpcion[];
  centros: CentroRutaOpcion[];
  cargas: CargaRutaOpcion[];
  comunidadOrigen: string | null;
  fechaSugerida: string;
}

function formatearKg(valor: number): string {
  return valor.toLocaleString("es-BO", { maximumFractionDigits: 2 });
}

export function FormularioRutaProductor({
  vehiculos,
  centros,
  cargas,
  comunidadOrigen,
  fechaSugerida,
}: FormularioRutaProductorProps) {
  const router = useRouter();
  const [feedback, setFeedback] = useState<EstadoAccion | null>(null);
  const [pendiente, startTransition] = useTransition();
  const [idVehiculo, setIdVehiculo] = useState<string>(
    vehiculos[0] ? String(vehiculos[0].id_vehiculo) : ""
  );
  const [seleccion, setSeleccion] = useState<number[]>([]);

  const vehiculo =
    vehiculos.find((v) => String(v.id_vehiculo) === idVehiculo) ?? null;
  const capacidad = vehiculo?.capacidad_kg ?? 0;

  const totalKg = useMemo(
    () =>
      cargas
        .filter((c) => seleccion.includes(c.id_carga))
        .reduce((acc, c) => acc + c.cantidad_kg, 0),
    [cargas, seleccion]
  );

  const excedeCapacidad = capacidad > 0 && totalKg > capacidad;

  const haySeleccion = seleccion.length > 0;

  const comunidadSeleccionada = useMemo(() => {
    const primera = cargas.find((c) => seleccion.includes(c.id_carga));
    return primera?.id_comunidad_recogida ?? null;
  }, [cargas, seleccion]);

  const cargasDeComunidad = useMemo(
    () =>
      !haySeleccion
        ? []
        : cargas.filter(
            (c) => c.id_comunidad_recogida === comunidadSeleccionada
          ),
    [cargas, comunidadSeleccionada, haySeleccion]
  );

  const todasSeleccionadas =
    cargasDeComunidad.length > 0 &&
    cargasDeComunidad.every((c) => seleccion.includes(c.id_carga));

  const nombreComunidadSeleccionada = useMemo(() => {
    const primera = cargas.find((c) => seleccion.includes(c.id_carga));
    return primera?.comunidad_recogida_nombre ?? null;
  }, [cargas, seleccion]);

  function alternarCarga(idCarga: number) {
    const carga = cargas.find((c) => c.id_carga === idCarga);
    if (!carga) return;

    if (
      !seleccion.includes(idCarga) &&
      haySeleccion &&
      carga.id_comunidad_recogida !== comunidadSeleccionada
    ) {
      setFeedback({
        ok: false,
        mensaje:
          "Todas las cargas de una ruta deben tener el mismo lugar de recogida.",
      });
      return;
    }

    setFeedback(null);
    setSeleccion((prev) =>
      prev.includes(idCarga)
        ? prev.filter((id) => id !== idCarga)
        : [...prev, idCarga]
    );
  }

  function alternarTodas() {
    if (todasSeleccionadas) {
      setSeleccion([]);
      setFeedback(null);
      return;
    }

    const comunidad = haySeleccion
      ? comunidadSeleccionada
      : (cargas.find((c) => c.id_comunidad_recogida !== null)
          ?.id_comunidad_recogida ?? null);
    setSeleccion(
      cargas
        .filter((c) => c.id_comunidad_recogida === comunidad)
        .map((c) => c.id_carga)
    );
    setFeedback(null);
  }

  function manejarSubmit(formData: FormData) {
    const comunidadesSeleccionadas = new Set(
      cargas
        .filter((c) => seleccion.includes(c.id_carga))
        .map((c) => c.id_comunidad_recogida)
    );

    if (comunidadesSeleccionadas.size > 1) {
      setFeedback({
        ok: false,
        mensaje:
          "Todas las cargas de una ruta deben tener el mismo lugar de recogida.",
      });
      return;
    }

    if (excedeCapacidad) {
      setFeedback({
        ok: false,
        mensaje: "La carga seleccionada supera la capacidad del vehículo.",
      });
      return;
    }

    startTransition(async () => {
      const res = await crearMiRuta({ ok: false, mensaje: "" }, formData);
      setFeedback(res);
      if (res.ok) {
        setSeleccion([]);
        router.refresh();
      }
    });
  }

  return (
    <section className="rounded-xl border border-castana/25 bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-start gap-2">
        <Route className="mt-0.5 h-5 w-5 shrink-0 text-castana" aria-hidden="true" />
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-forest-dark">
            Crear ruta manual
          </h2>
          <p className="text-xs text-forest/70">
            Origen:{" "}
            {nombreComunidadSeleccionada ?? comunidadOrigen ?? "tu comunidad"} ·
            El recorrido se calcula de ida y vuelta desde el centro de acopio.
          </p>
        </div>
      </div>

      {feedback ? (
        <div className="mb-4">
          <AlertaEstado
            tipo={feedback.ok ? "exito" : "error"}
            titulo={feedback.ok ? "Ruta creada" : "No se pudo crear la ruta"}
            mensaje={feedback.mensaje}
          />
        </div>
      ) : null}

      <form action={manejarSubmit} className="space-y-5">
        <div className="grid min-w-0 gap-4 sm:grid-cols-3">
          <div className="min-w-0">
            <label
              htmlFor="ruta-vehiculo"
              className="mb-1 block text-xs font-medium text-forest-dark"
            >
              Vehículo *
            </label>
            <select
              id="ruta-vehiculo"
              name="id_vehiculo"
              required
              value={idVehiculo}
              onChange={(e) => setIdVehiculo(e.target.value)}
              disabled={pendiente}
              className="w-full rounded-lg border border-forest/20 bg-white px-3 py-2 text-sm text-forest-dark focus:outline-2 focus:outline-leaf"
            >
              {vehiculos.map((v) => (
                <option key={v.id_vehiculo} value={v.id_vehiculo}>
                  {v.placa} · {formatearKg(v.capacidad_kg)} kg
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label
              htmlFor="ruta-centro"
              className="mb-1 block text-xs font-medium text-forest-dark"
            >
              Centro de acopio *
            </label>
            <select
              id="ruta-centro"
              name="id_centro"
              required
              defaultValue={centros[0] ? String(centros[0].id_centro) : ""}
              disabled={pendiente}
              className="w-full rounded-lg border border-forest/20 bg-white px-3 py-2 text-sm text-forest-dark focus:outline-2 focus:outline-leaf"
            >
              {centros.map((c) => (
                <option key={c.id_centro} value={c.id_centro}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label
              htmlFor="ruta-fecha"
              className="mb-1 block text-xs font-medium text-forest-dark"
            >
              Fecha *
            </label>
            <input
              id="ruta-fecha"
              name="fecha"
              type="date"
              required
              defaultValue={fechaSugerida}
              disabled={pendiente}
              className="w-full rounded-lg border border-forest/20 bg-white px-3 py-2 text-sm text-forest-dark focus:outline-2 focus:outline-leaf"
            />
          </div>
        </div>

        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-forest-dark">
              Cargas pendientes a recoger *
            </span>
            <button
              type="button"
              onClick={alternarTodas}
              disabled={pendiente}
              className="text-xs font-semibold text-castana hover:underline disabled:opacity-50"
            >
              {todasSeleccionadas ? "Quitar todas" : "Seleccionar todas"}
            </button>
          </div>

          <ul className="divide-y divide-forest/10 overflow-hidden rounded-lg border border-forest/15">
            {cargas.map((c) => (
              <li
                key={c.id_carga}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
              >
                <label className="flex min-w-0 flex-1 items-center gap-2">
                  <input
                    type="checkbox"
                    name="id_carga"
                    value={c.id_carga}
                    checked={seleccion.includes(c.id_carga)}
                    onChange={() => alternarCarga(c.id_carga)}
                    disabled={
                      pendiente ||
                      (haySeleccion &&
                        c.id_comunidad_recogida !== comunidadSeleccionada)
                    }
                    className="h-4 w-4 rounded border-forest/30 text-forest-dark focus:ring-leaf"
                  />
                  <span className="min-w-0 text-forest-dark">
                    Carga #{c.id_carga}
                    <span className="block truncate text-xs text-forest/60">
                      Recoger en: {c.comunidad_recogida_nombre}
                    </span>
                  </span>
                </label>
                <span className="text-xs text-forest/70">
                  Disponible: {c.fecha_disponible}
                </span>
                <span className="font-semibold text-forest-dark">
                  {formatearKg(c.cantidad_kg)} kg
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-cream/60 px-4 py-3 text-sm">
          <span className="text-forest-dark">
            Total seleccionado: <strong>{formatearKg(totalKg)} kg</strong>
            {capacidad > 0 ? (
              <span className="text-forest/70">
                {" "}
                / capacidad {formatearKg(capacidad)} kg
              </span>
            ) : null}
          </span>
          <span
            className={`font-semibold ${
              excedeCapacidad ? "text-red-600" : "text-forest-dark"
            }`}
          >
            {excedeCapacidad
              ? "Supera la capacidad del vehículo"
              : `${seleccion.length} carga(s)`}
          </span>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={pendiente || excedeCapacidad || seleccion.length === 0}
            className="rounded-lg bg-forest-dark px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-forest disabled:opacity-50"
          >
            {pendiente ? "Creando ruta…" : "Crear ruta"}
          </button>
        </div>
      </form>
    </section>
  );
}
