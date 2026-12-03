/**
 * lib/admin/resumen_operativo.ts
 *
 * Funciones puras para agrupar declaraciones de carga por productor y por
 * comunidad en el Panel de Administración (solo lectura).
 * Todas las cifras provienen exclusivamente de las filas reales consultadas.
 */

export type FiltroEstadoCargaDashboard = "pendientes" | "asignados" | "todos";

export interface CargaDashboardCruda {
  id_carga: number;
  cantidad_kg: number;
  fecha_disponible: string;
  estado: "pendiente" | "asignada" | "recogida";
  id_productor: number;
  productor_nombre: string;
  id_comunidad: number;
  comunidad_nombre: string;
  temporada_nombre: string | null;
  vehiculo_placa: string | null;
}

export interface ComunidadDashboardCruda {
  id_comunidad: number;
  nombre: string;
}

export interface DeclaracionProductorDetalle {
  id_carga: number;
  cantidad_kg: number;
  fecha_disponible: string;
  estado: "pendiente" | "asignada" | "recogida";
  temporada_nombre: string | null;
  vehiculo_placa: string | null;
}

export interface FilaProductorDashboard {
  id_productor: number;
  nombre: string;
  id_comunidad: number;
  comunidad_nombre: string;
  total_kg: number;
  cantidad_cargas: number;
  texto_secundario: string;
  vehiculo_asignado: string;
  tiene_vehiculo: boolean;
  estado_chip: "Pendiente" | "Asignada";
  declaraciones: DeclaracionProductorDetalle[];
}

export interface ChipComunidadDashboard {
  id_comunidad: number;
  nombre: string;
  kg_pendientes: number;
  cargas_pendientes: number;
}

export function formatearKg(valor: number): string {
  const redondeado = Math.round((valor + Number.EPSILON) * 100) / 100;
  return `${redondeado.toLocaleString("es-BO", {
    maximumFractionDigits: 2,
  })} kg`;
}

export function construirResumenProductores(
  cargas: CargaDashboardCruda[],
  filtro: FiltroEstadoCargaDashboard = "pendientes"
): FilaProductorDashboard[] {
  const filtradas = cargas.filter((c) => {
    if (filtro === "pendientes") return c.estado === "pendiente";
    if (filtro === "asignados") return c.estado === "asignada";
    return c.estado === "pendiente" || c.estado === "asignada";
  });

  const grupos = new Map<
    number,
    {
      id_productor: number;
      nombre: string;
      id_comunidad: number;
      comunidad_nombre: string;
      total_kg: number;
      declaraciones: DeclaracionProductorDetalle[];
      placas: Set<string>;
      temporadas: Set<string>;
      tiene_pendientes: boolean;
    }
  >();

  for (const c of filtradas) {
    const actual = grupos.get(c.id_productor) ?? {
      id_productor: c.id_productor,
      nombre: c.productor_nombre,
      id_comunidad: c.id_comunidad,
      comunidad_nombre: c.comunidad_nombre,
      total_kg: 0,
      declaraciones: [],
      placas: new Set<string>(),
      temporadas: new Set<string>(),
      tiene_pendientes: false,
    };

    actual.total_kg = Math.round((actual.total_kg + c.cantidad_kg + Number.EPSILON) * 100) / 100;
    if (c.vehiculo_placa) {
      actual.placas.add(c.vehiculo_placa);
    }
    if (c.temporada_nombre) {
      actual.temporadas.add(c.temporada_nombre);
    }
    if (!c.vehiculo_placa || c.estado === "pendiente") {
      actual.tiene_pendientes = true;
    }

    actual.declaraciones.push({
      id_carga: c.id_carga,
      cantidad_kg: c.cantidad_kg,
      fecha_disponible: c.fecha_disponible,
      estado: c.estado,
      temporada_nombre: c.temporada_nombre,
      vehiculo_placa: c.vehiculo_placa,
    });

    grupos.set(c.id_productor, actual);
  }

  return [...grupos.values()]
    .map((g): FilaProductorDashboard => {
      const declaracionesOrdenadas = [...g.declaraciones].sort(
        (a, b) => b.cantidad_kg - a.cantidad_kg
      );
      const placas = [...g.placas];
      const tieneVehiculo = placas.length > 0 && !g.tiene_pendientes;
      const vehiculoAsignado =
        placas.length > 0 ? placas.join(", ") : "Sin asignar";

      const temporadas = [...g.temporadas];
      const textoSecundario =
        temporadas.length === 1
          ? temporadas[0]
          : temporadas.length > 1
            ? `${temporadas.length} temporadas`
            : "Castaña amazónica";

      return {
        id_productor: g.id_productor,
        nombre: g.nombre,
        id_comunidad: g.id_comunidad,
        comunidad_nombre: g.comunidad_nombre,
        total_kg: g.total_kg,
        cantidad_cargas: g.declaraciones.length,
        texto_secundario: textoSecundario,
        vehiculo_asignado: vehiculoAsignado,
        tiene_vehiculo: tieneVehiculo,
        estado_chip: tieneVehiculo ? "Asignada" : "Pendiente",
        declaraciones: declaracionesOrdenadas,
      };
    })
    .sort((a, b) => {
      if (b.total_kg !== a.total_kg) return b.total_kg - a.total_kg;
      return a.nombre.localeCompare(b.nombre, "es");
    });
}

export function construirResumenComunidades(
  comunidades: ComunidadDashboardCruda[],
  cargas: CargaDashboardCruda[]
): ChipComunidadDashboard[] {
  const porComunidad = new Map<number, { kg: number; count: number }>();

  for (const c of cargas) {
    if (c.estado !== "pendiente") continue;
    const prev = porComunidad.get(c.id_comunidad) ?? { kg: 0, count: 0 };
    prev.kg = Math.round((prev.kg + c.cantidad_kg + Number.EPSILON) * 100) / 100;
    prev.count += 1;
    porComunidad.set(c.id_comunidad, prev);
  }

  return comunidades
    .map((com): ChipComunidadDashboard => {
      const stats = porComunidad.get(com.id_comunidad);
      return {
        id_comunidad: com.id_comunidad,
        nombre: com.nombre,
        kg_pendientes: stats?.kg ?? 0,
        cargas_pendientes: stats?.count ?? 0,
      };
    })
    .sort((a, b) => {
      if (b.kg_pendientes !== a.kg_pendientes) {
        return b.kg_pendientes - a.kg_pendientes;
      }
      return a.nombre.localeCompare(b.nombre, "es");
    });
}
