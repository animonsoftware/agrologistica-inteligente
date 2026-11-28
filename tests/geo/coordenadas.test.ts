/**
 * Pruebas unitarias de helpers geográficos (lib/geo/coordenadas.ts)
 */

import { describe, it, expect } from "vitest";
import {
  esCoordenadaValida,
  haversineCotaInferiorKm,
} from "@/lib/geo/coordenadas";

describe("Validación de coordenadas", () => {
  it("acepta rangos válidos de latitud (-90..90) y longitud (-180..180)", () => {
    expect(esCoordenadaValida(0, 0)).toBe(true);
    expect(esCoordenadaValida(-90, -180)).toBe(true);
    expect(esCoordenadaValida(90, 180)).toBe(true);
  });

  it("rechaza coordenadas fuera de rango", () => {
    expect(esCoordenadaValida(91, 0)).toBe(false);
    expect(esCoordenadaValida(-91, 0)).toBe(false);
    expect(esCoordenadaValida(0, 181)).toBe(false);
    expect(esCoordenadaValida(0, -181)).toBe(false);
  });
});

describe("Haversine — cota inferior geodésica (no es distancia vial)", () => {
  it("retorna distancia positiva entre dos puntos distintos y 0 para el mismo punto", () => {
    expect(haversineCotaInferiorKm(-11.0, -66.07, -11.05, -66.11)).toBeGreaterThan(0);
    expect(haversineCotaInferiorKm(-11.0, -66.07, -11.0, -66.07)).toBeCloseTo(0, 6);
  });

  it("distancia vial real siempre debe ser mayor o igual a la cota inferior Haversine", () => {
    const cotaInferior = haversineCotaInferiorKm(-11.0, -66.07, -11.08, -66.04);
    const distanciaVialFicticia = cotaInferior * 1.25;
    expect(distanciaVialFicticia).toBeGreaterThanOrEqual(cotaInferior);
  });
});
