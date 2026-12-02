import { describe, expect, it } from "vitest";
import { asignarCargasProductor } from "@/lib/optimizer/productor";
import type { VehiculoSolver } from "@/lib/validations/optimizer";

function vehiculo(
  id: number,
  capacidad_kg: number,
  chofer: number,
  ayudantes: number,
  placa = `T-${id}`
): VehiculoSolver {
  return {
    id_vehiculo: id,
    placa,
    capacidad_kg,
    combustible_por_km: 0,
    mantenimiento_por_km: 0,
    costo_chofer_recorrido: chofer,
    costo_ayudantes_recorrido: ayudantes,
  };
}

describe("Asignación de cargas del productor", () => {
  it("usa una sola ruta cuando un vehículo cubre toda la carga", () => {
    const resultado = asignarCargasProductor(
      [
        { id_carga: 1, cantidad_kg: 100 },
        { id_carga: 2, cantidad_kg: 200 },
      ],
      [vehiculo(10, 500, 10, 5)],
      8
    );

    expect(resultado.factible).toBe(true);
    expect(resultado.rutas).toHaveLength(1);
    expect(resultado.rutas[0].id_vehiculo).toBe(10);
    expect(resultado.rutas[0].ids_carga).toEqual([1, 2]);
    expect(resultado.rutas[0].demanda_kg).toBe(300);
    expect(resultado.rutas[0].distancia_km).toBe(8);
    expect(resultado.total_km).toBe(8);
    expect(resultado.costo_total).toBe(15);
    expect(resultado.cargas_no_asignadas).toHaveLength(0);
  });

  it("reparte las cargas entre varios vehículos respetando la capacidad", () => {
    const resultado = asignarCargasProductor(
      [
        { id_carga: 1, cantidad_kg: 60 },
        { id_carga: 2, cantidad_kg: 60 },
        { id_carga: 3, cantidad_kg: 40 },
      ],
      [vehiculo(10, 100, 10, 0), vehiculo(11, 100, 10, 0)],
      5
    );

    expect(resultado.factible).toBe(true);
    expect(resultado.rutas).toHaveLength(2);
    expect(resultado.total_km).toBe(10);
    expect(resultado.costo_total).toBe(20);

    const idsAsignadas = resultado.rutas.flatMap((r) => r.ids_carga);
    expect(idsAsignadas.sort((a, b) => a - b)).toEqual([1, 2, 3]);

    for (const ruta of resultado.rutas) {
      expect(ruta.demanda_kg).toBeLessThanOrEqual(100);
    }
  });

  it("deja sin asignar una carga que supera la capacidad de todos los vehículos", () => {
    const resultado = asignarCargasProductor(
      [{ id_carga: 1, cantidad_kg: 500 }],
      [vehiculo(10, 400, 10, 0)],
      5
    );

    expect(resultado.factible).toBe(false);
    expect(resultado.rutas).toHaveLength(0);
    expect(resultado.cargas_no_asignadas).toHaveLength(1);
    expect(resultado.cargas_no_asignadas[0].id_carga).toBe(1);
  });

  it("elige la combinación de menor costo entre un vehículo grande y dos pequeños", () => {
    const resultado = asignarCargasProductor(
      [
        { id_carga: 1, cantidad_kg: 60 },
        { id_carga: 2, cantidad_kg: 60 },
      ],
      [
        vehiculo(10, 100, 5, 5),
        vehiculo(11, 100, 5, 5),
        vehiculo(12, 1000, 10, 5),
      ],
      5
    );

    expect(resultado.factible).toBe(true);
    expect(resultado.rutas).toHaveLength(1);
    expect(resultado.rutas[0].id_vehiculo).toBe(12);
    expect(resultado.costo_total).toBe(15);
  });

  it("no asigna cargas cuando no hay vehículos disponibles", () => {
    const resultado = asignarCargasProductor(
      [{ id_carga: 1, cantidad_kg: 50 }],
      [],
      5
    );

    expect(resultado.factible).toBe(false);
    expect(resultado.rutas).toHaveLength(0);
    expect(resultado.cargas_no_asignadas).toHaveLength(1);
  });

  it("marca como no asignada una carga con cantidad inválida", () => {
    const resultado = asignarCargasProductor(
      [
        { id_carga: 1, cantidad_kg: 0 },
        { id_carga: 2, cantidad_kg: 50 },
      ],
      [vehiculo(10, 100, 10, 0)],
      5
    );

    expect(resultado.factible).toBe(false);
    expect(resultado.cargas_no_asignadas).toHaveLength(1);
    expect(resultado.cargas_no_asignadas[0].id_carga).toBe(1);
    expect(resultado.rutas).toHaveLength(1);
  });

  it("es determinista ante la misma entrada", () => {
    const cargas = [
      { id_carga: 1, cantidad_kg: 70 },
      { id_carga: 2, cantidad_kg: 60 },
      { id_carga: 3, cantidad_kg: 50 },
    ];
    const vehiculos = [vehiculo(10, 100, 10, 0), vehiculo(11, 200, 20, 0)];

    const primera = asignarCargasProductor(cargas, vehiculos, 7);
    const segunda = asignarCargasProductor(cargas, vehiculos, 7);

    expect(segunda).toEqual(primera);
  });
});
