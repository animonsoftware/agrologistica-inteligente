import type {
  DesgloseCostoRuta,
  VehiculoSolver,
} from "@/lib/validations/optimizer";

export function redondear2(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}

/**
 * Calcula el costo total de un recorrido:
 * Costo = (combustible_por_km + mantenimiento_por_km) * distancia_total_km
 *       + (costo_chofer_recorrido + costo_ayudantes_recorrido)
 */
export function calcularCostoRuta(
  distanciaTotalKm: number,
  vehiculo: VehiculoSolver
): DesgloseCostoRuta {
  const combustible = redondear2(vehiculo.combustible_por_km * distanciaTotalKm);
  const mantenimiento = redondear2(
    vehiculo.mantenimiento_por_km * distanciaTotalKm
  );
  const chofer = redondear2(vehiculo.costo_chofer_recorrido);
  const ayudantes = redondear2(vehiculo.costo_ayudantes_recorrido);
  const total = redondear2(combustible + mantenimiento + chofer + ayudantes);

  return {
    combustible,
    mantenimiento,
    chofer,
    ayudantes,
    total,
  };
}
