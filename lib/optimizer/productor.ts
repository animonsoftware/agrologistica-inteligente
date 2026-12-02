import type {
  DesgloseCostoRuta,
  VehiculoSolver,
} from "@/lib/validations/optimizer";
import { calcularCostoRuta, redondear2 } from "@/lib/optimizer/costos";

export interface CargaProductorAsignable {
  id_carga: number;
  cantidad_kg: number;
}

export interface RutaProductorAsignada {
  id_vehiculo: number;
  placa: string;
  ids_carga: number[];
  demanda_kg: number;
  distancia_km: number;
  desglose_costo: DesgloseCostoRuta;
}

export interface CargaProductorNoAsignada {
  id_carga: number;
  cantidad_kg: number;
  motivo: string;
}

export interface ResultadoAsignacionProductor {
  rutas: RutaProductorAsignada[];
  cargas_no_asignadas: CargaProductorNoAsignada[];
  total_km: number;
  costo_total: number;
  factible: boolean;
}

interface VehiculoConCosto {
  vehiculo: VehiculoSolver;
  desglose: DesgloseCostoRuta;
  costo_ruta: number;
}

interface AsignacionEmpaquetada {
  vehiculo: VehiculoSolver;
  ids_carga: number[];
  demanda_kg: number;
}

interface BinEmpaquetado {
  vehiculo: VehiculoSolver;
  restante: number;
  ids_carga: number[];
  demanda_kg: number;
}

const MAX_VEHICULOS_EXHAUSTIVO = 12;
const TOLERANCIA_KG = 1e-9;

function ordenarCargas(
  cargas: CargaProductorAsignable[]
): CargaProductorAsignable[] {
  return [...cargas].sort((a, b) => {
    if (b.cantidad_kg !== a.cantidad_kg) {
      return b.cantidad_kg - a.cantidad_kg;
    }
    return a.id_carga - b.id_carga;
  });
}

function compararIds(a: number[], b: number[]): number {
  const longitud = Math.min(a.length, b.length);
  for (let i = 0; i < longitud; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return a.length - b.length;
}

function empaquetarPrimerAjuste(
  cargas: CargaProductorAsignable[],
  vehiculos: VehiculoConCosto[]
): AsignacionEmpaquetada[] | null {
  const bins: BinEmpaquetado[] = [...vehiculos]
    .sort((a, b) => {
      if (b.vehiculo.capacidad_kg !== a.vehiculo.capacidad_kg) {
        return b.vehiculo.capacidad_kg - a.vehiculo.capacidad_kg;
      }
      return a.vehiculo.id_vehiculo - b.vehiculo.id_vehiculo;
    })
    .map((v) => ({
      vehiculo: v.vehiculo,
      restante: v.vehiculo.capacidad_kg,
      ids_carga: [],
      demanda_kg: 0,
    }));

  for (const carga of cargas) {
    const bin = bins.find(
      (b) => b.restante + TOLERANCIA_KG >= carga.cantidad_kg
    );
    if (!bin) return null;
    bin.restante -= carga.cantidad_kg;
    bin.demanda_kg = redondear2(bin.demanda_kg + carga.cantidad_kg);
    bin.ids_carga.push(carga.id_carga);
  }

  return bins
    .filter((b) => b.ids_carga.length > 0)
    .map((b) => ({
      vehiculo: b.vehiculo,
      ids_carga: b.ids_carga,
      demanda_kg: b.demanda_kg,
    }));
}

function empaquetarAbriendoBins(
  cargas: CargaProductorAsignable[],
  vehiculos: VehiculoConCosto[]
): {
  asignaciones: AsignacionEmpaquetada[];
  no_asignadas: CargaProductorNoAsignada[];
} {
  const ordenados = [...vehiculos].sort((a, b) => {
    if (a.costo_ruta !== b.costo_ruta) return a.costo_ruta - b.costo_ruta;
    if (b.vehiculo.capacidad_kg !== a.vehiculo.capacidad_kg) {
      return b.vehiculo.capacidad_kg - a.vehiculo.capacidad_kg;
    }
    return a.vehiculo.id_vehiculo - b.vehiculo.id_vehiculo;
  });

  const abiertos: BinEmpaquetado[] = [];
  const usados = new Set<number>();
  const noAsignadas: CargaProductorNoAsignada[] = [];

  for (const carga of cargas) {
    let bin = abiertos.find(
      (b) => b.restante + TOLERANCIA_KG >= carga.cantidad_kg
    );

    if (!bin) {
      const candidato = ordenados.find(
        (v) =>
          !usados.has(v.vehiculo.id_vehiculo) &&
          v.vehiculo.capacidad_kg + TOLERANCIA_KG >= carga.cantidad_kg
      );

      if (!candidato) {
        noAsignadas.push({
          id_carga: carga.id_carga,
          cantidad_kg: carga.cantidad_kg,
          motivo:
            "Ningún vehículo disponible tiene capacidad suficiente para esta carga.",
        });
        continue;
      }

      usados.add(candidato.vehiculo.id_vehiculo);
      bin = {
        vehiculo: candidato.vehiculo,
        restante: candidato.vehiculo.capacidad_kg,
        ids_carga: [],
        demanda_kg: 0,
      };
      abiertos.push(bin);
    }

    bin.restante -= carga.cantidad_kg;
    bin.demanda_kg = redondear2(bin.demanda_kg + carga.cantidad_kg);
    bin.ids_carga.push(carga.id_carga);
  }

  return {
    asignaciones: abiertos.map((b) => ({
      vehiculo: b.vehiculo,
      ids_carga: b.ids_carga,
      demanda_kg: b.demanda_kg,
    })),
    no_asignadas: noAsignadas,
  };
}

function buscarMejorSubconjunto(
  cargas: CargaProductorAsignable[],
  vehiculos: VehiculoConCosto[]
): AsignacionEmpaquetada[] | null {
  const totalDemanda = redondear2(
    cargas.reduce((suma, c) => suma + c.cantidad_kg, 0)
  );
  const cargaMaxima = cargas.reduce(
    (maximo, c) => Math.max(maximo, c.cantidad_kg),
    0
  );

  let mejor:
    | {
        asignaciones: AsignacionEmpaquetada[];
        costo: number;
        usados: number;
        ids: number[];
      }
    | null = null;

  const limite = 1 << vehiculos.length;

  for (let mask = 1; mask < limite; mask++) {
    const subconjunto: VehiculoConCosto[] = [];
    let capacidad = 0;
    let capacidadMaxima = 0;

    for (let i = 0; i < vehiculos.length; i++) {
      if ((mask & (1 << i)) === 0) continue;
      const vehiculo = vehiculos[i];
      subconjunto.push(vehiculo);
      capacidad += vehiculo.vehiculo.capacidad_kg;
      capacidadMaxima = Math.max(
        capacidadMaxima,
        vehiculo.vehiculo.capacidad_kg
      );
    }

    if (capacidad + TOLERANCIA_KG < totalDemanda) continue;
    if (cargaMaxima > capacidadMaxima + TOLERANCIA_KG) continue;

    const asignaciones = empaquetarPrimerAjuste(cargas, subconjunto);
    if (!asignaciones) continue;

    const costo = redondear2(
      asignaciones.reduce((suma, asignacion) => {
        const usado = subconjunto.find(
          (v) => v.vehiculo.id_vehiculo === asignacion.vehiculo.id_vehiculo
        );
        return suma + (usado?.costo_ruta ?? 0);
      }, 0)
    );

    const usados = asignaciones.length;
    const ids = asignaciones
      .map((a) => a.vehiculo.id_vehiculo)
      .sort((a, b) => a - b);

    const esMejor =
      mejor === null ||
      costo < mejor.costo - TOLERANCIA_KG ||
      (Math.abs(costo - mejor.costo) <= TOLERANCIA_KG &&
        (usados < mejor.usados ||
          (usados === mejor.usados && compararIds(ids, mejor.ids) < 0)));

    if (esMejor) {
      mejor = { asignaciones, costo, usados, ids };
    }
  }

  return mejor?.asignaciones ?? null;
}

export function asignarCargasProductor(
  cargas: CargaProductorAsignable[],
  vehiculos: VehiculoSolver[],
  distanciaTotalKm: number
): ResultadoAsignacionProductor {
  const cargasValidas: CargaProductorAsignable[] = [];
  const cargasInvalidas: CargaProductorNoAsignada[] = [];

  for (const carga of cargas) {
    if (Number.isFinite(carga.cantidad_kg) && carga.cantidad_kg > 0) {
      cargasValidas.push({
        id_carga: carga.id_carga,
        cantidad_kg: redondear2(carga.cantidad_kg),
      });
    } else {
      cargasInvalidas.push({
        id_carga: carga.id_carga,
        cantidad_kg: carga.cantidad_kg,
        motivo: "La carga no tiene una cantidad válida mayor a 0 kg.",
      });
    }
  }

  const vehiculosConCosto: VehiculoConCosto[] = vehiculos
    .filter(
      (v) => Number.isFinite(v.capacidad_kg) && v.capacidad_kg > 0
    )
    .map((v) => {
      const desglose = calcularCostoRuta(distanciaTotalKm, v);
      return { vehiculo: v, desglose, costo_ruta: desglose.total };
    });

  const ordenadas = ordenarCargas(cargasValidas);

  if (ordenadas.length === 0) {
    return {
      rutas: [],
      cargas_no_asignadas: cargasInvalidas,
      total_km: 0,
      costo_total: 0,
      factible: false,
    };
  }

  if (vehiculosConCosto.length === 0) {
    return {
      rutas: [],
      cargas_no_asignadas: [
        ...cargasInvalidas,
        ...ordenadas.map((c) => ({
          id_carga: c.id_carga,
          cantidad_kg: c.cantidad_kg,
          motivo: "No hay vehículos disponibles con capacidad positiva.",
        })),
      ],
      total_km: 0,
      costo_total: 0,
      factible: false,
    };
  }

  let asignaciones: AsignacionEmpaquetada[] | null = null;
  let noAsignadas: CargaProductorNoAsignada[] = [];

  if (vehiculosConCosto.length <= MAX_VEHICULOS_EXHAUSTIVO) {
    asignaciones = buscarMejorSubconjunto(ordenadas, vehiculosConCosto);
    if (!asignaciones) {
      const respaldo = empaquetarAbriendoBins(ordenadas, vehiculosConCosto);
      noAsignadas = respaldo.no_asignadas;
      asignaciones = [];
    }
  } else {
    const respaldo = empaquetarAbriendoBins(ordenadas, vehiculosConCosto);
    asignaciones = respaldo.asignaciones;
    noAsignadas = respaldo.no_asignadas;
  }

  const rutas: RutaProductorAsignada[] = asignaciones
    .map((asignacion) => {
      const usado = vehiculosConCosto.find(
        (v) => v.vehiculo.id_vehiculo === asignacion.vehiculo.id_vehiculo
      );
      if (!usado) return null;
      return {
        id_vehiculo: asignacion.vehiculo.id_vehiculo,
        placa: asignacion.vehiculo.placa,
        ids_carga: [...asignacion.ids_carga].sort((a, b) => a - b),
        demanda_kg: redondear2(asignacion.demanda_kg),
        distancia_km: redondear2(distanciaTotalKm),
        desglose_costo: usado.desglose,
      };
    })
    .filter((r): r is RutaProductorAsignada => r !== null)
    .sort((a, b) => a.id_vehiculo - b.id_vehiculo);

  const cargasNoAsignadas = [...cargasInvalidas, ...noAsignadas];
  const costoTotal = redondear2(
    rutas.reduce((suma, r) => suma + r.desglose_costo.total, 0)
  );
  const totalKm = redondear2(distanciaTotalKm * rutas.length);

  return {
    rutas,
    cargas_no_asignadas: cargasNoAsignadas,
    total_km: totalKm,
    costo_total: costoTotal,
    factible: cargasNoAsignadas.length === 0 && rutas.length > 0,
  };
}
