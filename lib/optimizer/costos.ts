import type {
  DesgloseCostoRuta,
  VehiculoSolver,
} from "@/lib/validations/optimizer";

export function redondear2(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}

export interface ConfigCombustible {
  precio_diesel_litro: number;
  precio_gasolina_litro: number;
  precio_gnv_m3: number;
  consumo_litros_100km_defecto: number;
}

export interface ConfigAyudantes {
  costo_ayudante_recorrido: number;
  cantidad_ayudantes: number;
}

export type ModeloCombustible = "costo_por_km_declarado" | "precio_por_consumo";

export interface DatosCombustibleVehiculo {
  combustible_por_km?: number;
  tipo_combustible?: string;
  consumo_litros_100km?: number;
}

export interface DatosAyudantesVehiculo {
  costo_ayudantes_recorrido?: number;
  cantidad_ayudantes?: number;
}

function precioPorUnidadCombustible(
  tipo: string | undefined,
  cfg: ConfigCombustible
): number {
  switch ((tipo ?? "gasolina").toLowerCase()) {
    case "diesel":
    case "diésel":
      return cfg.precio_diesel_litro;
    case "gnv":
      return cfg.precio_gnv_m3;
    default:
      return cfg.precio_gasolina_litro;
  }
}

export function costoCombustiblePorKm(
  vehiculo: DatosCombustibleVehiculo,
  cfg: ConfigCombustible
): { costo_por_km: number; modelo: ModeloCombustible } {
  const declarado = vehiculo.combustible_por_km;
  if (
    declarado !== undefined &&
    declarado !== null &&
    Number.isFinite(declarado) &&
    declarado > 0
  ) {
    return { costo_por_km: declarado, modelo: "costo_por_km_declarado" };
  }

  const precio = precioPorUnidadCombustible(vehiculo.tipo_combustible, cfg);
  const consumoRaw = vehiculo.consumo_litros_100km;
  const consumo =
    consumoRaw !== undefined &&
    consumoRaw !== null &&
    Number.isFinite(consumoRaw) &&
    consumoRaw > 0
      ? consumoRaw
      : cfg.consumo_litros_100km_defecto;

  return {
    costo_por_km: precio * (consumo / 100),
    modelo: "precio_por_consumo",
  };
}

export function desgloseAyudantesRecorrido(
  vehiculo: DatosAyudantesVehiculo,
  cfg: ConfigAyudantes
): { por_ayudante: number; cantidad: number; total: number } {
  const declarado = vehiculo.costo_ayudantes_recorrido;
  const porAyudante =
    declarado !== undefined &&
    declarado !== null &&
    Number.isFinite(declarado) &&
    declarado > 0
      ? declarado
      : cfg.costo_ayudante_recorrido;
  const cantidadDeclarada = vehiculo.cantidad_ayudantes;
  const cantidad =
    cantidadDeclarada !== undefined &&
    cantidadDeclarada !== null &&
    Number.isFinite(cantidadDeclarada) &&
    cantidadDeclarada >= 0
      ? Math.trunc(cantidadDeclarada)
      : cfg.cantidad_ayudantes;

  return {
    por_ayudante: porAyudante,
    cantidad,
    total: redondear2(porAyudante * cantidad),
  };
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
