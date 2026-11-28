import { z } from "zod";
import { esquemaCoordenadas } from "@/lib/geo/coordenadas";

export type FuenteDistancia = "manual" | "csv" | "openrouteservice";

export interface PuntoORS {
  id_comunidad: number;
  nombre: string;
  latitud: number;
  longitud: number;
}

export interface ArcoMatrizORS {
  id_origen: number;
  id_destino: number;
  distancia_km: number;
  tiempo_min: number | null;
  fuente: FuenteDistancia;
  fecha: string;
  direccion: string;
}

export interface ResultadoMatrizORS {
  ok: boolean;
  fuente: FuenteDistancia;
  fecha: string;
  arcos: ArcoMatrizORS[];
  sin_cobertura: Array<{ id_origen: number; id_destino: number; motivo: string }>;
  error?: string;
  requiere_fallback: boolean;
}

export interface TramoGeometriaRuta {
  orden: number;
  id_origen: number;
  id_destino: number;
  distancia_km: number;
  acumulado_km: number;
  tiempo_min: number | null;
}

export interface ResultadoDirectionsORS {
  ok: boolean;
  fuente: FuenteDistancia;
  fecha: string;
  geometria_latlng: Array<[number, number]>;
  distancia_total_km: number;
  tiempo_total_min: number | null;
  tramos: TramoGeometriaRuta[];
  error?: string;
  requiere_fallback: boolean;
}

const esquemaRespuestaMatrix = z.object({
  distances: z.array(z.array(z.number().nullable())),
  durations: z.array(z.array(z.number().nullable())).optional(),
});

const esquemaRespuestaDirectionsGeoJson = z.object({
  features: z
    .array(
      z.object({
        geometry: z.object({
          type: z.literal("LineString"),
          coordinates: z.array(z.tuple([z.number(), z.number()])),
        }),
        properties: z.object({
          segments: z.array(
            z.object({
              distance: z.number(),
              duration: z.number().optional(),
            })
          ),
          summary: z.object({
            distance: z.number(),
            duration: z.number().optional(),
          }),
        }),
      })
    )
    .min(1),
});

function obtenerClaveORS(): string | null {
  if (typeof window !== "undefined") {
    throw new Error("La clave de OpenRouteService solo puede leerse en el servidor.");
  }
  const clave = process.env.OPENROUTESERVICE_API_KEY?.trim();
  return clave && clave.length > 0 ? clave : null;
}

function redondear2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Consulta la matriz dirigida de distancias y tiempos por carretera usando OpenRouteService Matrix API.
 * Nunca usa distancia euclidiana/Haversine como sustituto vial; reporta pares sin cobertura para fallback.
 */
export async function consultarMatrizORS(
  puntos: PuntoORS[],
  fetchImpl: typeof fetch = fetch
): Promise<ResultadoMatrizORS> {
  const fecha = new Date().toISOString();
  const clave = obtenerClaveORS();

  if (!clave) {
    return {
      ok: false,
      fuente: "openrouteservice",
      fecha,
      arcos: [],
      sin_cobertura: [],
      error:
        "Falta OPENROUTESERVICE_API_KEY en el servidor. Utiliza el modo fallback CSV o registro manual.",
      requiere_fallback: true,
    };
  }

  if (puntos.length < 2) {
    return {
      ok: false,
      fuente: "openrouteservice",
      fecha,
      arcos: [],
      sin_cobertura: [],
      error: "Se requieren al menos 2 comunidades con coordenadas válidas.",
      requiere_fallback: false,
    };
  }

  for (const p of puntos) {
    if (!esquemaCoordenadas.safeParse({ latitud: p.latitud, longitud: p.longitud }).success) {
      return {
        ok: false,
        fuente: "openrouteservice",
        fecha,
        arcos: [],
        sin_cobertura: [],
        error: `Coordenadas inválidas en ${p.nombre}.`,
        requiere_fallback: false,
      };
    }
  }

  try {
    const res = await fetchImpl("https://api.openrouteservice.org/v2/matrix/driving-car", {
      method: "POST",
      headers: {
        Authorization: clave,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        locations: puntos.map((p) => [p.longitud, p.latitud]),
        metrics: ["distance", "duration"],
        units: "m",
      }),
    });

    if (!res.ok) {
      const motivoApi =
        res.status === 429
          ? "Límite de cuota de OpenRouteService alcanzado (HTTP 429)."
          : `OpenRouteService respondió HTTP ${res.status}.`;
      return {
        ok: false,
        fuente: "openrouteservice",
        fecha,
        arcos: [],
        sin_cobertura: [],
        error: `${motivoApi} Usa el modo fallback CSV o manual.`,
        requiere_fallback: true,
      };
    }

    const json: unknown = await res.json();
    const parsed = esquemaRespuestaMatrix.safeParse(json);
    if (!parsed.success) {
      return {
        ok: false,
        fuente: "openrouteservice",
        fecha,
        arcos: [],
        sin_cobertura: [],
        error: "Respuesta de matriz ORS con formato inesperado.",
        requiere_fallback: true,
      };
    }

    const { distances, durations } = parsed.data;
    const arcos: ArcoMatrizORS[] = [];
    const sin_cobertura: ResultadoMatrizORS["sin_cobertura"] = [];

    for (let i = 0; i < puntos.length; i++) {
      for (let j = 0; j < puntos.length; j++) {
        if (i === j) continue;
        const origen = puntos[i];
        const destino = puntos[j];
        const distMetros = distances[i]?.[j] ?? null;
        const durSeg = durations?.[i]?.[j] ?? null;

        if (distMetros === null || distMetros <= 0) {
          sin_cobertura.push({
            id_origen: origen.id_comunidad,
            id_destino: destino.id_comunidad,
            motivo: "Sin ruta vial conectada en OpenRouteService (posible camino rural no mapeado).",
          });
          continue;
        }

        arcos.push({
          id_origen: origen.id_comunidad,
          id_destino: destino.id_comunidad,
          distancia_km: redondear2(distMetros / 1000),
          tiempo_min: durSeg !== null && durSeg > 0 ? Math.max(1, Math.round(durSeg / 60)) : null,
          fuente: "openrouteservice",
          fecha,
          direccion: `${origen.nombre} -> ${destino.nombre}`,
        });
      }
    }

    return {
      ok: arcos.length > 0,
      fuente: "openrouteservice",
      fecha,
      arcos,
      sin_cobertura,
      requiere_fallback: sin_cobertura.length > 0,
    };
  } catch {
    return {
      ok: false,
      fuente: "openrouteservice",
      fecha,
      arcos: [],
      sin_cobertura: [],
      error: "Error de red al consultar OpenRouteService. Utiliza fallback CSV o manual.",
      requiere_fallback: true,
    };
  }
}

/**
 * Consulta la geometría vial real (GeoJSON LineString) para una secuencia completa:
 * DEPOT -> comunidad 1 -> comunidad 2 -> ... -> DEPOT.
 */
export async function consultarGeometriaRutaORS(
  secuencia: PuntoORS[],
  fetchImpl: typeof fetch = fetch
): Promise<ResultadoDirectionsORS> {
  const fecha = new Date().toISOString();
  const clave = obtenerClaveORS();

  if (!clave) {
    return {
      ok: false,
      fuente: "openrouteservice",
      fecha,
      geometria_latlng: [],
      distancia_total_km: 0,
      tiempo_total_min: null,
      tramos: [],
      error: "OPENROUTESERVICE_API_KEY no configurada en el servidor.",
      requiere_fallback: true,
    };
  }

  if (secuencia.length < 2) {
    return {
      ok: false,
      fuente: "openrouteservice",
      fecha,
      geometria_latlng: [],
      distancia_total_km: 0,
      tiempo_total_min: null,
      tramos: [],
      error: "La secuencia debe tener al menos origen y destino.",
      requiere_fallback: false,
    };
  }

  try {
    const res = await fetchImpl(
      "https://api.openrouteservice.org/v2/directions/driving-car/geojson",
      {
        method: "POST",
        headers: {
          Authorization: clave,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          coordinates: secuencia.map((p) => [p.longitud, p.latitud]),
        }),
      }
    );

    if (!res.ok) {
      return {
        ok: false,
        fuente: "openrouteservice",
        fecha,
        geometria_latlng: [],
        distancia_total_km: 0,
        tiempo_total_min: null,
        tramos: [],
        error: `No se pudo obtener geometría vial (HTTP ${res.status}).`,
        requiere_fallback: true,
      };
    }

    const json: unknown = await res.json();
    const parsed = esquemaRespuestaDirectionsGeoJson.safeParse(json);
    if (!parsed.success) {
      return {
        ok: false,
        fuente: "openrouteservice",
        fecha,
        geometria_latlng: [],
        distancia_total_km: 0,
        tiempo_total_min: null,
        tramos: [],
        error: "Geometría vial inválida o sin cobertura para este trayecto.",
        requiere_fallback: true,
      };
    }

    const feature = parsed.data.features[0];
    // GeoJSON usa [longitud, latitud]; Leaflet usa [latitud, longitud]
    const geometria_latlng: Array<[number, number]> = feature.geometry.coordinates.map(
      ([lng, lat]) => [lat, lng]
    );

    let acumulado = 0;
    const tramos: TramoGeometriaRuta[] = feature.properties.segments.map((seg, idx) => {
      const km = redondear2(seg.distance / 1000);
      acumulado = redondear2(acumulado + km);
      const origen = secuencia[idx];
      const destino = secuencia[idx + 1];
      return {
        orden: idx + 1,
        id_origen: origen?.id_comunidad ?? 0,
        id_destino: destino?.id_comunidad ?? 0,
        distancia_km: km,
        acumulado_km: acumulado,
        tiempo_min:
          typeof seg.duration === "number" && seg.duration > 0
            ? Math.max(1, Math.round(seg.duration / 60))
            : null,
      };
    });

    const sumaTramos = redondear2(tramos.reduce((s, t) => s + t.distancia_km, 0));
    const durTotal = feature.properties.summary.duration;

    return {
      ok: true,
      fuente: "openrouteservice",
      fecha,
      geometria_latlng,
      distancia_total_km: sumaTramos,
      tiempo_total_min:
        typeof durTotal === "number" && durTotal > 0
          ? Math.max(1, Math.round(durTotal / 60))
          : null,
      tramos,
      requiere_fallback: false,
    };
  } catch {
    return {
      ok: false,
      fuente: "openrouteservice",
      fecha,
      geometria_latlng: [],
      distancia_total_km: 0,
      tiempo_total_min: null,
      tramos: [],
      error: "Error de conexión al consultar geometría vial en OpenRouteService.",
      requiere_fallback: true,
    };
  }
}
