/**
 * tests/optimizer/milp.test.ts
 *
 * Tests del solver MILP.  Instancias pequeñas cuya solución óptima
 * se puede verificar a mano, más casos de error/infactibilidad.
 *
 * Ninguna prueba accede a Supabase, React ni variables de entorno.
 */

import { describe, it, expect } from "vitest";
import {
  resolverMILP,
  validarEntradaMILP,
  type ConfigCostosMILP,
  type VehiculoMILP,
} from "@/lib/optimizer/milp";
import type {
  ComunidadSolver,
  DepositoSolver,
  DistanciaSolver,
} from "@/lib/validations/optimizer";

// ── Configuración de costos estándar para las pruebas ────────────────────────

const CFG_STD: ConfigCostosMILP = {
  precio_diesel_litro: 3.72,
  precio_gasolina_litro: 3.74,
  precio_gnv_m3: 1.56,
  mantenimiento_base_km: 0.5,
  costo_chofer_recorrido: 0,
  costo_ayudante_recorrido: 0,
  cantidad_ayudantes: 0,
  consumo_litros_100km_defecto: 10,
};

// ── Helpers de construcción de fixtures ──────────────────────────────────────

function deposito(idCom = 0): DepositoSolver {
  return {
    nodo_id: `DEPOT:1`,
    tipo: "DEPOT",
    id_centro: 1,
    id_comunidad: idCom,
    nombre: "Centro de Acopio",
  };
}

function comunidad(id: number, demanda: number): ComunidadSolver {
  return {
    nodo_id: `COMMUNITY:${id}`,
    tipo: "COMMUNITY",
    id_comunidad: id,
    nombre: `Comunidad ${id}`,
    demanda_kg: demanda,
    ids_carga: [id * 10],
  };
}

function vehiculo(
  id: number,
  capacidad: number,
  extras?: Partial<VehiculoMILP>
): VehiculoMILP {
  return {
    id_vehiculo: id,
    placa: `ABC-${id}`,
    capacidad_kg: capacidad,
    combustible_por_km: 0,
    mantenimiento_por_km: 0,
    costo_chofer_recorrido: 0,
    costo_ayudantes_recorrido: 0,
    estado: "disponible",
    tipo_combustible: "gasolina",
    consumo_litros_100km: 10,
    cantidad_ayudantes: 0,
    ...extras,
  };
}

/**
 * Genera distancias para un grafo completo dirigido.
 * d[i][j] definida por la matriz pasada (simétrica si no se especifica d[j][i]).
 */
function distanciasCompletas(
  ids: number[],
  dist: (a: number, b: number) => number
): DistanciaSolver[] {
  const result: DistanciaSolver[] = [];
  for (const a of ids) {
    for (const b of ids) {
      if (a === b) continue;
      result.push({
        id_origen: a,
        id_destino: b,
        distancia_km: dist(a, b),
        tiempo_min: null,
      });
    }
  }
  return result;
}

// ── 1. Óptimo trivial: 1 vehículo, 2 comunidades ─────────────────────────────

describe("MILP – óptimo trivial 1v/2c", () => {
  /**
   * Instancia:
   *   Depósito  id_comunidad=0
   *   C1  id=1  demanda=5 kg
   *   C2  id=2  demanda=5 kg
   *   Vehículo V1  capacidad=100 kg, solo mantenimiento 1 Bs/km (sin comb)
   *   Distancias simétricas:
   *     d(0,1)=d(1,0)=10 km
   *     d(0,2)=d(2,0)=10 km
   *     d(1,2)=d(2,1)=2  km
   *
   *   Ruta óptima: 0→1→2→0  costo = (10+2+10)×1 = 22 Bs
   *   Alternativa: dos rutas separadas: (0→1→0)+(0→2→0) = 20+20 = 40 Bs
   *   → Una sola ruta es más barata → costo esperado = 22 Bs
   */
  it("encuentra ruta 0→1→2→0 con costo 22 Bs", async () => {
    const dep = deposito(0);
    const coms = [comunidad(1, 5), comunidad(2, 5)];
    const vehs = [vehiculo(1, 100, { mantenimiento_por_km: 1 })];
    const dists = distanciasCompletas([0, 1, 2], (a, b) => {
      if ((a === 0 && b === 1) || (a === 1 && b === 0)) return 10;
      if ((a === 0 && b === 2) || (a === 2 && b === 0)) return 10;
      return 2; // 1↔2
    });

    const cfg = { ...CFG_STD, precio_gasolina_litro: 0, consumo_litros_100km_defecto: 0 };

    const res = await resolverMILP(dep, coms, vehs, dists, cfg, "2026-01-01");

    expect(res.estado_milp).toBe("OPTIMAL");
    expect(res.es_optima).toBe("probada");
    expect(res.costo_total_bs).toBeCloseTo(22, 1);
    expect(res.rutas).toHaveLength(1);
    expect(res.rutas[0].id_vehiculo).toBe(1);
    expect(res.rutas[0].secuencia_comunidades).toHaveLength(2);
    expect(res.rutas[0].distancia_total_km).toBeCloseTo(22, 1);
  }, 15000);
});

// ── 2. Dos vehículos, capacidad los obliga a repartir ────────────────────────

describe("MILP – 2 vehículos capacidad restringida", () => {
  /**
   * C1=6, C2=6, C3=6; vehículos V1 y V2 de capacidad 10 c/u.
   * Solo caben 1 comunidad por vehículo si fuera cap=6, pero cap=10 permite
   * que un vehículo lleve 2 comunidades (6+6=12 > 10 → no caben juntas).
   * Resultado: se necesitan al menos 2 vehículos, 1 ruta c/u.
   * C3 quedará sin asignar si solo hay 2 vehículos y 3 comunidades de 6 kg.
   * → Ajustamos: demandas 4 kg, V1 cap=10, V2 cap=10.
   *   V1: 4+4=8≤10 ✓   V2: 4≤10 ✓   → 2 rutas, costo verificable.
   */
  it("asigna 2 vehículos cuando una sola ruta supera capacidad", async () => {
    const dep = deposito(0);
    const coms = [comunidad(1, 4), comunidad(2, 4), comunidad(3, 4)];
    const vehs = [vehiculo(1, 10, { mantenimiento_por_km: 1 }), vehiculo(2, 10, { mantenimiento_por_km: 1 })];
    // d(0,i)=10 para todos; d(i,j)=2 entre comunidades
    const dists = distanciasCompletas([0, 1, 2, 3], (a, b) => {
      if (a === 0 || b === 0) return 10;
      return 2;
    });
    const cfg = { ...CFG_STD, precio_gasolina_litro: 0, consumo_litros_100km_defecto: 0 };

    const res = await resolverMILP(dep, coms, vehs, dists, cfg, "2026-01-01");

    expect(["OPTIMAL", "FEASIBLE"].includes(res.estado_milp)).toBe(true);
    expect(res.rutas.length).toBeGreaterThanOrEqual(2);
    expect(res.no_asignadas).toHaveLength(0);
    // Cada ruta respeta capacidad
    for (const r of res.rutas) {
      expect(r.demanda_total_kg).toBeLessThanOrEqual(10);
    }
  }, 20000);
});

// ── 3. Capacidad insuficiente → INFEASIBLE ────────────────────────────────────

describe("MILP – capacidad insuficiente", () => {
  it("retorna INFEASIBLE cuando demanda > capacidad total de la flota", async () => {
    const dep = deposito(0);
    const coms = [comunidad(1, 50), comunidad(2, 50)]; // 100 kg total
    const vehs = [vehiculo(1, 30)]; // cap 30 kg – insuficiente (50 > 30)
    const dists = distanciasCompletas([0, 1, 2], () => 10);
    // validarEntradaMILP ya lo cacha porque capMax(30) < demandaMax(50)
    const res = await resolverMILP(dep, coms, vehs, dists, CFG_STD, "2026-01-01");

    expect(res.estado_milp).toBe("INFEASIBLE");
    expect(res.factible).toBe(false);
    expect(res.rutas).toHaveLength(0);
  }, 10000);
});

// ── 4. Arco faltante en la matriz → ERROR ────────────────────────────────────

describe("MILP – arco faltante", () => {
  it("retorna ERROR cuando falta un arco necesario en la matriz", async () => {
    const dep = deposito(0);
    const coms = [comunidad(1, 5), comunidad(2, 5)];
    const vehs = [vehiculo(1, 100)];
    // Solo algunos arcos — falta el d(1,2) y otros
    const dists: DistanciaSolver[] = [
      { id_origen: 0, id_destino: 1, distancia_km: 10, tiempo_min: null },
      { id_origen: 1, id_destino: 0, distancia_km: 10, tiempo_min: null },
      { id_origen: 0, id_destino: 2, distancia_km: 10, tiempo_min: null },
      { id_origen: 2, id_destino: 0, distancia_km: 10, tiempo_min: null },
      // Faltan 1→2 y 2→1
    ];

    const res = await resolverMILP(dep, coms, vehs, dists, CFG_STD, "2026-01-01");

    expect(res.estado_milp).toBe("ERROR");
    expect(res.factible).toBe(false);
    expect(res.errores.some((e) => e.codigo === "MISSING_ARC")).toBe(true);
  }, 10000);
});

// ── 5. Sin vehículos disponibles → INFEASIBLE ────────────────────────────────

describe("MILP – sin vehículos disponibles", () => {
  it("retorna INFEASIBLE cuando todos los vehículos están ocupados", async () => {
    const dep = deposito(0);
    const coms = [comunidad(1, 5)];
    const vehs = [vehiculo(1, 100, { estado: "ocupado" })];
    const dists = distanciasCompletas([0, 1], () => 10);

    const res = await resolverMILP(dep, coms, vehs, dists, CFG_STD, "2026-01-01");

    expect(res.estado_milp).toBe("INFEASIBLE");
    expect(res.rutas).toHaveLength(0);
  }, 10000);
});

// ── 6. Comunidad en misma ubicación que depósito (nodo_id distinto) ───────────

describe("MILP – comunidad misma localidad que depósito", () => {
  /**
   * El depósito (DEPOT:1, id_comunidad=99) está en la misma localidad que
   * la comunidad C1 (id_comunidad=10), pero a 0 km de distancia explícita.
   * Este es el caso de producción: el centro de acopio y la comunidad sede
   * comparten ubicación geográfica pero son entidades distintas (nodo_id ≠).
   * C2 (id=20) está a 10 km.
   *
   * Solución esperada en una sola ruta: 0→C1(0km)→C2(10km)→0(10km) = 20 km.
   */
  it("sirve correctamente cuando una comunidad está a 0 km del depósito", async () => {
    const dep: DepositoSolver = {
      nodo_id: "DEPOT:1",
      tipo: "DEPOT",
      id_centro: 1,
      id_comunidad: 99,
      nombre: "Centro Riberalta",
    };
    const c1: ComunidadSolver = {
      nodo_id: "COMMUNITY:10",
      tipo: "COMMUNITY",
      id_comunidad: 10,
      nombre: "Comunidad sede (cerca al depósito)",
      demanda_kg: 3,
      ids_carga: [100],
    };
    const c2 = comunidad(20, 3);
    const vehs = [vehiculo(1, 100, { mantenimiento_por_km: 1 })];

    const dists: DistanciaSolver[] = [
      { id_origen: 99, id_destino: 10, distancia_km: 0,  tiempo_min: null },
      { id_origen: 10, id_destino: 99, distancia_km: 0,  tiempo_min: null },
      { id_origen: 99, id_destino: 20, distancia_km: 10, tiempo_min: null },
      { id_origen: 20, id_destino: 99, distancia_km: 10, tiempo_min: null },
      { id_origen: 10, id_destino: 20, distancia_km: 10, tiempo_min: null },
      { id_origen: 20, id_destino: 10, distancia_km: 10, tiempo_min: null },
    ];

    const cfg = { ...CFG_STD, precio_gasolina_litro: 0, consumo_litros_100km_defecto: 0 };
    const res = await resolverMILP(dep, [c1, c2], vehs, dists, cfg, "2026-01-01");

    // Debe encontrar solución (no ERROR ni INFEASIBLE)
    expect(["OPTIMAL", "FEASIBLE"].includes(res.estado_milp)).toBe(true);
    expect(res.rutas.length).toBeGreaterThanOrEqual(1);
    // Ruta óptima: 99→C1(0)→C2(10)→99(10) = 20 km
    expect(res.rutas[0].distancia_total_km).toBeCloseTo(20, 1);
  }, 15000);
});

// ── 7. Diesel vs gasolina: diferencia de costo por combustible ────────────────

describe("MILP – diesel vs gasolina", () => {
  /**
   * Dos instancias idénticas en geometría, una con vehículo diésel y otra gasolina.
   * consumo = 10 L/100km, distancia total ruta = 20 km.
   * Costo comb gasolina = 3.74 × (10/100) × 20 = 7.48 Bs
   * Costo comb diesel   = 3.72 × (10/100) × 20 = 7.44 Bs
   */
  it("calcula costos distintos según tipo de combustible", async () => {
    const dep = deposito(0);
    const coms = [comunidad(1, 5)];
    const dists: DistanciaSolver[] = [
      { id_origen: 0, id_destino: 1, distancia_km: 10, tiempo_min: null },
      { id_origen: 1, id_destino: 0, distancia_km: 10, tiempo_min: null },
    ];
    const cfgComb = { ...CFG_STD, mantenimiento_base_km: 0 };

    const resGas = await resolverMILP(
      dep, coms,
      [vehiculo(1, 100, { tipo_combustible: "gasolina", consumo_litros_100km: 10, mantenimiento_por_km: 0 })],
      dists, cfgComb, "2026-01-01"
    );
    const resDie = await resolverMILP(
      dep, coms,
      [vehiculo(1, 100, { tipo_combustible: "diesel", consumo_litros_100km: 10, mantenimiento_por_km: 0 })],
      dists, cfgComb, "2026-01-01"
    );

    expect(resGas.estado_milp).toBe("OPTIMAL");
    expect(resDie.estado_milp).toBe("OPTIMAL");
    // Diesel es ligeramente más barato (3.72 < 3.74 Bs/L)
    expect(resDie.costo_total_bs).toBeLessThan(resGas.costo_total_bs);
    // Diferencia esperada: (3.74-3.72) × 0.1 × 20 = 0.04 Bs
    expect(resGas.costo_total_bs - resDie.costo_total_bs).toBeCloseTo(0.04, 1);
  }, 15000);
});

// ── 8. Ahorro vs baseline ─────────────────────────────────────────────────────

describe("MILP – ahorro vs baseline", () => {
  it("calcula ahorro_vs_baseline cuando se pasa costoBaseline", async () => {
    const dep = deposito(0);
    const coms = [comunidad(1, 5)];
    const dists: DistanciaSolver[] = [
      { id_origen: 0, id_destino: 1, distancia_km: 10, tiempo_min: null },
      { id_origen: 1, id_destino: 0, distancia_km: 10, tiempo_min: null },
    ];
    const cfg = { ...CFG_STD, precio_gasolina_litro: 0, mantenimiento_base_km: 1, consumo_litros_100km_defecto: 0 };
    const baselineFicticio = 999;

    const res = await resolverMILP(
      dep, coms, [vehiculo(1, 100, { mantenimiento_por_km: 1 })],
      dists, cfg, "2026-01-01", 55, baselineFicticio
    );

    expect(res.estado_milp).toBe("OPTIMAL");
    expect(res.costo_baseline_heuristico).toBe(999);
    expect(res.ahorro_vs_baseline).toBeCloseTo(999 - res.costo_total_bs, 1);
    expect(res.justificacion_es).toContain("Ahorro");
  }, 15000);
});

// ── 9. validarEntradaMILP – prueba directa ─────────────────────────────────────

describe("validarEntradaMILP – validaciones unitarias", () => {
  it("retorna null cuando la entrada es válida", () => {
    const dep = deposito(0);
    const coms = [comunidad(1, 5)];
    const vehs = [vehiculo(1, 100)];
    const dists: DistanciaSolver[] = [
      { id_origen: 0, id_destino: 1, distancia_km: 10, tiempo_min: null },
      { id_origen: 1, id_destino: 0, distancia_km: 10, tiempo_min: null },
    ];
    expect(validarEntradaMILP(dep, coms, vehs, dists)).toBeNull();
  });

  it("detecta NO_VEHICLES cuando todos están ocupados", () => {
    const dep = deposito(0);
    const coms = [comunidad(1, 5)];
    const vehs = [vehiculo(1, 100, { estado: "ocupado" })];
    const dists: DistanciaSolver[] = [];
    const err = validarEntradaMILP(dep, coms, vehs, dists);
    expect(err?.codigo).toBe("NO_VEHICLES");
  });

  it("detecta NO_DEMAND cuando demanda_kg = 0", () => {
    const dep = deposito(0);
    const coms = [comunidad(1, 0)];
    const vehs = [vehiculo(1, 100)];
    const dists: DistanciaSolver[] = [];
    const err = validarEntradaMILP(dep, coms, vehs, dists);
    expect(err?.codigo).toBe("NO_DEMAND");
  });

  it("detecta CAPACITY cuando ningún vehículo alcanza la demanda máxima", () => {
    const dep = deposito(0);
    const coms = [comunidad(1, 200)];
    const vehs = [vehiculo(1, 100)];
    const dists: DistanciaSolver[] = [];
    const err = validarEntradaMILP(dep, coms, vehs, dists);
    expect(err?.codigo).toBe("CAPACITY");
  });

  it("detecta MISSING_ARC cuando falta un arco", () => {
    const dep = deposito(0);
    const coms = [comunidad(1, 5)];
    const vehs = [vehiculo(1, 100)];
    const dists: DistanciaSolver[] = [
      { id_origen: 0, id_destino: 1, distancia_km: 10, tiempo_min: null },
      // falta 1→0
    ];
    const err = validarEntradaMILP(dep, coms, vehs, dists);
    expect(err?.codigo).toBe("MISSING_ARC");
  });
});
