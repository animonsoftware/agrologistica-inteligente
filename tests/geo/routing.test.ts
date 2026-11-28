/**
 * Pruebas de enrutamiento geográfico (OpenRouteService mock, geometría vial,
 * suma de distancias por tramo, separación DEPOT/COMMUNITY y fallback CSV).
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  consultarGeometriaRutaORS,
  consultarMatrizORS,
  type PuntoORS,
} from "@/lib/geo/openrouteservice";
import {
  auditarSumaDistancias,
  parsearCsvDistancias,
} from "@/lib/geo/fallback_distancias";
import { separarNodosCoincidentes } from "@/lib/geo/coordenadas";

const PUNTOS_EJEMPLO: PuntoORS[] = [
  { id_comunidad: 1, nombre: "Riberalta (Sede)", latitud: -11.006, longitud: -66.063 },
  { id_comunidad: 2, nombre: "Comunidad Norte", latitud: -10.95, longitud: -66.01 },
  { id_comunidad: 3, nombre: "Comunidad Sur", latitud: -11.08, longitud: -66.12 },
];

describe("Proveedor OpenRouteService (solo servidor) + Geometría mock", () => {
  const claveOriginal = process.env.OPENROUTESERVICE_API_KEY;

  beforeEach(() => {
    process.env.OPENROUTESERVICE_API_KEY = "clave-ors-mock-solo-servidor";
  });

  afterEach(() => {
    process.env.OPENROUTESERVICE_API_KEY = claveOriginal;
    vi.restoreAllMocks();
  });

  it("cuando falta OPENROUTESERVICE_API_KEY activa requiere_fallback sin fallar", async () => {
    delete process.env.OPENROUTESERVICE_API_KEY;
    const res = await consultarMatrizORS(PUNTOS_EJEMPLO);
    expect(res.ok).toBe(false);
    expect(res.requiere_fallback).toBe(true);
    expect(res.error).toContain("OPENROUTESERVICE_API_KEY");
  });

  it("consultarMatrizORS interpreta matriz dirigida asimétrica y detecta pares sin cobertura", async () => {
    const mockFetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        distances: [
          [0, 12500, 18400],
          [12900, 0, null],
          [18400, 22100, 0],
        ],
        durations: [
          [0, 900, 1320],
          [940, 0, null],
          [1320, 1600, 0],
        ],
      }),
    })) as unknown as typeof fetch;

    const res = await consultarMatrizORS(PUNTOS_EJEMPLO, mockFetch);
    expect(res.ok).toBe(true);
    expect(res.fuente).toBe("openrouteservice");
    expect(res.arcos).toHaveLength(5);
    expect(res.sin_cobertura).toEqual([
      {
        id_origen: 2,
        id_destino: 3,
        motivo: expect.stringContaining("Sin ruta vial"),
      },
    ]);
    expect(res.requiere_fallback).toBe(true);
    expect(res.arcos[0]).toMatchObject({
      id_origen: 1,
      id_destino: 2,
      distancia_km: 12.5,
      tiempo_min: 15,
      fuente: "openrouteservice",
    });
  });

  it("consultarGeometriaRutaORS decodifica GeoJSON [lng,lat] -> [lat,lng] y comprueba suma exacta de tramos", async () => {
    const secuencia = [
      PUNTOS_EJEMPLO[0], // DEPOT
      PUNTOS_EJEMPLO[1], // Comunidad 1
      PUNTOS_EJEMPLO[2], // Comunidad 2
      PUNTOS_EJEMPLO[0], // DEPOT
    ];

    const mockFetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        features: [
          {
            geometry: {
              type: "LineString",
              coordinates: [
                [-66.063, -11.006],
                [-66.03, -10.98],
                [-66.01, -10.95],
                [-66.12, -11.08],
                [-66.063, -11.006],
              ],
            },
            properties: {
              segments: [
                { distance: 12500, duration: 900 },
                { distance: 21300, duration: 1500 },
                { distance: 18400, duration: 1320 },
              ],
              summary: { distance: 52200, duration: 3720 },
            },
          },
        ],
      }),
    })) as unknown as typeof fetch;

    const res = await consultarGeometriaRutaORS(secuencia, mockFetch);
    expect(res.ok).toBe(true);
    expect(res.geometria_latlng[0]).toEqual([-11.006, -66.063]);
    expect(res.tramos).toHaveLength(3);
    expect(res.tramos[0]).toMatchObject({
      orden: 1,
      distancia_km: 12.5,
      acumulado_km: 12.5,
    });
    expect(res.tramos[1]).toMatchObject({
      orden: 2,
      distancia_km: 21.3,
      acumulado_km: 33.8,
    });
    expect(res.tramos[2]).toMatchObject({
      orden: 3,
      distancia_km: 18.4,
      acumulado_km: 52.2,
    });
    expect(res.distancia_total_km).toBe(52.2);

    const auditoria = auditarSumaDistancias(
      res.tramos.map((t) => t.distancia_km),
      res.distancia_total_km
    );
    expect(auditoria.valido).toBe(true);
    expect(auditoria.sumaTramosKm).toBe(52.2);
  });

  it("maneja límite de API (HTTP 429) activando fallback", async () => {
    const mockFetch = vi.fn(async () => ({
      ok: false,
      status: 429,
    })) as unknown as typeof fetch;

    const res = await consultarMatrizORS(PUNTOS_EJEMPLO, mockFetch);
    expect(res.ok).toBe(false);
    expect(res.requiere_fallback).toBe(true);
    expect(res.error).toContain("429");
  });
});

describe("Fallback CSV y separación DEPOT / COMMUNITY", () => {
  it("parsearCsvDistancias valida arcos dirigidos y rechaza bucles o negativos", () => {
    const csvValido = [
      "id_origen,id_destino,distancia_km,tiempo_min",
      "1,2,14.5,25",
      "2,1,15.0,28",
    ].join("\n");

    const okRes = parsearCsvDistancias(csvValido);
    expect(okRes.ok).toBe(true);
    expect(okRes.arcos).toHaveLength(2);
    expect(okRes.arcos[0].fuente).toBe("csv");

    const csvInvalido = "1,1,10,15\n1,2,-5,10";
    const errRes = parsearCsvDistancias(csvInvalido);
    expect(errRes.ok).toBe(false);
    expect(errRes.errores).toHaveLength(2);
  });

  it("separarNodosCoincidentes separa visualmente DEPOT y COMMUNITY cuando comparten latitud y longitud", () => {
    const nodos = [
      { id: 1, nombre: "Centro Acopio Riberalta", tipo: "DEPOT" as const, latitud: -11.006, longitud: -66.063 },
      { id: 1, nombre: "Comunidad Riberalta", tipo: "COMMUNITY" as const, latitud: -11.006, longitud: -66.063 },
    ];

    const separados = separarNodosCoincidentes(nodos);
    expect(separados).toHaveLength(2);
    expect(separados[0].desplazado).toBe(false);
    expect(separados[1].desplazado).toBe(true);
    expect(separados[1].latVisual).not.toBe(separados[0].latVisual);
    expect(separados[1].lngVisual).not.toBe(separados[0].lngVisual);
  });
});
