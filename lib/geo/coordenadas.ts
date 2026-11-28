import { z } from "zod";

export const esquemaCoordenadas = z.object({
  latitud: z
    .number()
    .min(-90, "La latitud debe ser mayor o igual a -90.")
    .max(90, "La latitud debe ser menor o igual a 90."),
  longitud: z
    .number()
    .min(-180, "La longitud debe ser mayor o igual a -180.")
    .max(180, "La longitud debe ser menor o igual a 180."),
});

export function esCoordenadaValida(latitud: number, longitud: number): boolean {
  return esquemaCoordenadas.safeParse({ latitud, longitud }).success;
}

/**
 * Calcula la distancia geodésica (Haversine) en kilómetros entre dos coordenadas.
 * USO EXCLUSIVO como cota inferior de auditoría geográfica.
 * NUNCA debe utilizarse como distancia vial ni sustituir a la tabla public.distancia.
 */
export function haversineCotaInferiorKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const RADIO_TIERRA_KM = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;

  return RADIO_TIERRA_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export interface NodoCoordenada {
  id: number;
  nombre: string;
  tipo: "DEPOT" | "COMMUNITY";
  latitud: number;
  longitud: number;
}

/**
 * Separa visualmente un nodo DEPOT de un nodo COMMUNITY cuando ambos comparten
 * exactamente la misma latitud y longitud, para evitar superposición de pines.
 */
export function separarNodosCoincidentes<T extends NodoCoordenada>(
  nodos: T[]
): Array<T & { latVisual: number; lngVisual: number; desplazado: boolean }> {
  const vistos = new Map<string, number>();
  return nodos.map((nodo) => {
    const clave = `${nodo.latitud.toFixed(6)},${nodo.longitud.toFixed(6)}`;
    const cuenta = vistos.get(clave) ?? 0;
    vistos.set(clave, cuenta + 1);

    if (cuenta === 0) {
      return {
        ...nodo,
        latVisual: nodo.latitud,
        lngVisual: nodo.longitud,
        desplazado: false,
      };
    }

    const offset = 0.00045 * cuenta;
    return {
      ...nodo,
      latVisual: nodo.latitud + offset,
      lngVisual: nodo.longitud + offset,
      desplazado: true,
    };
  });
}
