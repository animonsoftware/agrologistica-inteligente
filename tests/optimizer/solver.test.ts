/**
 * Pruebas unitarias del solver CVRP real (lib/optimizer/*)
 */

import { describe, it, expect } from "vitest";
import { resolverCVRP } from "@/lib/optimizer/solver";
import { validarPlanAntesDePersistir } from "@/lib/optimizer/validar";
import { calcularCostoRuta } from "@/lib/optimizer/costos";
import type { EntradaSolver } from "@/lib/validations/optimizer";

const depositoBase = {
  nodo_id: "DEPOT:1",
  tipo: "DEPOT" as const,
  id_centro: 1,
  id_comunidad: 1,
  nombre: "Centro Acopio Principal (Ficticio)",
};

const vehiculosBase = [
  {
    id_vehiculo: 10,
    placa: "0001-EJ",
    capacidad_kg: 1000,
    combustible_por_km: 3.5,
    mantenimiento_por_km: 1.5,
    costo_chofer_recorrido: 120,
    costo_ayudantes_recorrido: 80,
  },
  {
    id_vehiculo: 11,
    placa: "0002-EJ",
    capacidad_kg: 600,
    combustible_por_km: 2.5,
    mantenimiento_por_km: 1.0,
    costo_chofer_recorrido: 100,
    costo_ayudantes_recorrido: 60,
  },
];

const comunidadesBase = [
  {
    nodo_id: "COMMUNITY:2",
    tipo: "COMMUNITY" as const,
    id_comunidad: 2,
    nombre: "Comunidad Norte (Ficticia)",
    demanda_kg: 400,
    ids_carga: [101],
  },
  {
    nodo_id: "COMMUNITY:3",
    tipo: "COMMUNITY" as const,
    id_comunidad: 3,
    nombre: "Comunidad Sur (Ficticia)",
    demanda_kg: 350,
    ids_carga: [102],
  },
];

const distanciasBase = [
  { id_origen: 1, id_destino: 2, distancia_km: 10, tiempo_min: 20 },
  { id_origen: 2, id_destino: 1, distancia_km: 12, tiempo_min: 24 },
  { id_origen: 1, id_destino: 3, distancia_km: 15, tiempo_min: 30 },
  { id_origen: 3, id_destino: 1, distancia_km: 15, tiempo_min: 30 },
  { id_origen: 2, id_destino: 3, distancia_km: 8, tiempo_min: 16 },
  { id_origen: 3, id_destino: 2, distancia_km: 8, tiempo_min: 16 },
];

describe("Solver CVRP — casos límite y reglas obligatorias", () => {
  it("flota vacía → no factible con error FLOTA_VACIA", () => {
    const entrada: EntradaSolver = {
      fecha: "2026-11-26",
      id_temporada: 1,
      semilla: 42,
      deposito: depositoBase,
      comunidades: comunidadesBase,
      vehiculos: [],
      distancias: distanciasBase,
    };
    const salida = resolverCVRP(entrada);
    expect(salida.factible).toBe(false);
    expect(salida.rutas).toHaveLength(0);
    expect(salida.errores[0]?.codigo).toBe("FLOTA_VACIA");
  });

  it("sin cargas pendientes → no factible con error SIN_CARGAS", () => {
    const entrada: EntradaSolver = {
      fecha: "2026-11-26",
      id_temporada: 1,
      semilla: 42,
      deposito: depositoBase,
      comunidades: [],
      vehiculos: vehiculosBase,
      distancias: distanciasBase,
    };
    const salida = resolverCVRP(entrada);
    expect(salida.factible).toBe(false);
    expect(salida.errores[0]?.codigo).toBe("SIN_CARGAS");
  });

  it("matriz incompleta → error explícito ARCO_FALTANTE (nunca distancia 0)", () => {
    const entrada: EntradaSolver = {
      fecha: "2026-11-26",
      id_temporada: 1,
      semilla: 42,
      deposito: depositoBase,
      comunidades: comunidadesBase,
      vehiculos: vehiculosBase,
      distancias: distanciasBase.filter((d) => !(d.id_origen === 2 && d.id_destino === 3)),
    };
    const salida = resolverCVRP(entrada);
    expect(salida.factible).toBe(false);
    expect(salida.errores.some((e) => e.codigo === "ARCO_FALTANTE")).toBe(true);
  });

  it("capacidad insuficiente → comunidad pasa a no_asignadas con motivo", () => {
    const entrada: EntradaSolver = {
      fecha: "2026-11-26",
      id_temporada: 1,
      semilla: 42,
      deposito: depositoBase,
      comunidades: [
        {
          nodo_id: "COMMUNITY:2",
          tipo: "COMMUNITY",
          id_comunidad: 2,
          nombre: "Comunidad Grande (Ficticia)",
          demanda_kg: 1500,
          ids_carga: [201],
        },
      ],
      vehiculos: vehiculosBase,
      distancias: distanciasBase,
    };
    const salida = resolverCVRP(entrada);
    expect(salida.factible).toBe(false);
    expect(salida.no_asignadas).toHaveLength(1);
    expect(salida.no_asignadas[0]?.motivo).toContain("supera la capacidad");
  });

  it("separa DEPOT y COMMUNITY en la misma localidad sin exigir arco reflexivo", () => {
    const comunidadSede = {
      nodo_id: "COMMUNITY:1",
      tipo: "COMMUNITY" as const,
      id_comunidad: 1,
      nombre: "Localidad Central (Ficticia)",
      demanda_kg: 200,
      ids_carga: [100],
    };
    const entrada: EntradaSolver = {
      fecha: "2026-11-26",
      id_temporada: 1,
      semilla: 42,
      deposito: depositoBase,
      comunidades: [comunidadSede, ...comunidadesBase],
      vehiculos: vehiculosBase,
      distancias: distanciasBase,
    };
    const salida = resolverCVRP(entrada);
    expect(salida.factible).toBe(true);
    expect(salida.no_asignadas).toHaveLength(0);
    expect(validarPlanAntesDePersistir(entrada, salida).valido).toBe(true);
    // Verificar que los nodos DEPOT:1 y COMMUNITY:1 aparecen diferenciados
    const nodos = salida.rutas.flatMap((r) => r.secuencia_nodos);
    expect(nodos).toContain("DEPOT:1");
    expect(nodos).toContain("COMMUNITY:1");
  });

  it("calcula costos como combustible + mantenimiento por km + chofer/ayudantes y no afirma optimalidad", () => {
    const desglose = calcularCostoRuta(30, vehiculosBase[0]);
    expect(desglose.combustible).toBe(105);
    expect(desglose.mantenimiento).toBe(45);
    expect(desglose.chofer).toBe(120);
    expect(desglose.ayudantes).toBe(80);
    expect(desglose.total).toBe(350);

    const entrada: EntradaSolver = {
      fecha: "2026-11-26",
      id_temporada: 1,
      semilla: 42,
      deposito: depositoBase,
      comunidades: [comunidadesBase[0]],
      vehiculos: [vehiculosBase[0]],
      distancias: distanciasBase,
    };
    const salida = resolverCVRP(entrada);
    expect(salida.factible).toBe(true);
    expect(salida.es_optima).toBe(false);
    expect(salida.algoritmo).toContain("heurístico");
    // 1 -> 2 (10 km) + 2 -> 1 (12 km) = 22 km dirigidos (asimétricos)
    expect(salida.rutas[0]?.distancia_total_km).toBe(22);
    expect(salida.rutas[0]?.desglose_costo.total).toBe(22 * (3.5 + 1.5) + 120 + 80);
  });

  it("determinismo: dos ejecuciones idénticas producen exactamente el mismo plan", () => {
    const entrada: EntradaSolver = {
      fecha: "2026-11-26",
      id_temporada: 1,
      semilla: 42,
      deposito: depositoBase,
      comunidades: comunidadesBase,
      vehiculos: vehiculosBase,
      distancias: distanciasBase,
    };
    const s1 = resolverCVRP(entrada);
    const s2 = resolverCVRP(entrada);
    expect(s1).toEqual(s2);
  });
});
