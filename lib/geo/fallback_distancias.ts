import { esquemaDistancia } from "@/lib/validations/modulos";
import type { ArcoMatrizORS } from "@/lib/geo/openrouteservice";

export interface ResultadoParseoCsvDistancias {
  ok: boolean;
  arcos: ArcoMatrizORS[];
  errores: string[];
}

/**
 * Parsea un bloque CSV con columnas: id_origen,id_destino,distancia_km,tiempo_min
 * para modo fallback cuando OpenRouteService no tiene cobertura rural o alcanza límite de API.
 */
export function parsearCsvDistancias(
  contenidoCsv: string,
  mapaNombres?: Map<number, string>
): ResultadoParseoCsvDistancias {
  const fecha = new Date().toISOString();
  const lineas = contenidoCsv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const arcos: ArcoMatrizORS[] = [];
  const errores: string[] = [];

  for (let idx = 0; idx < lineas.length; idx++) {
    const linea = lineas[idx];
    // Permitir cabecera opcional en la primera línea
    if (idx === 0 && linea.toLowerCase().startsWith("id_origen")) {
      continue;
    }

    const partes = linea.split(",").map((p) => p.trim());
    if (partes.length < 3) {
      errores.push(`Línea ${idx + 1}: se requieren al menos 3 columnas (id_origen,id_destino,distancia_km).`);
      continue;
    }

    const parsed = esquemaDistancia.safeParse({
      id_origen: partes[0],
      id_destino: partes[1],
      distancia_km: partes[2],
      tiempo_min: partes[3] ? partes[3] : null,
    });

    if (!parsed.success) {
      errores.push(
        `Línea ${idx + 1}: ${parsed.error.issues[0]?.message ?? "valores inválidos."}`
      );
      continue;
    }

    const origenNombre = mapaNombres?.get(parsed.data.id_origen) ?? String(parsed.data.id_origen);
    const destinoNombre = mapaNombres?.get(parsed.data.id_destino) ?? String(parsed.data.id_destino);

    arcos.push({
      id_origen: parsed.data.id_origen,
      id_destino: parsed.data.id_destino,
      distancia_km: Math.round(parsed.data.distancia_km * 100) / 100,
      tiempo_min: parsed.data.tiempo_min ?? null,
      fuente: "csv",
      fecha,
      direccion: `${origenNombre} -> ${destinoNombre}`,
    });
  }

  return {
    ok: errores.length === 0 && arcos.length > 0,
    arcos,
    errores,
  };
}

/**
 * Audita que la suma de distancias por tramo coincida con la distancia total reportada.
 */
export function auditarSumaDistancias(
  tramosKm: number[],
  distanciaTotalKm: number,
  toleranciaKm = 0.05
): { valido: boolean; sumaTramosKm: number; diferenciaKm: number } {
  const sumaTramosKm = Math.round(tramosKm.reduce((s, v) => s + v, 0) * 100) / 100;
  const diferenciaKm = Math.round(Math.abs(sumaTramosKm - distanciaTotalKm) * 100) / 100;
  return {
    valido: diferenciaKm <= toleranciaKm,
    sumaTramosKm,
    diferenciaKm,
  };
}
