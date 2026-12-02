/**
 * tests/optimizer/analisis_plan.test.ts
 *
 * Pruebas unitarias de `construirAnalisisPlan` y validación de desglose en `validarPlanAntesDePersistir`.
 * Verifica que todas las cifras salgan exclusivamente del snapshot y del solver,
 * que el ahorro absoluto y porcentual solo se calcule cuando exista baseline válido,
 * y que nunca se llame "óptima" a una solución sin prueba de optimalidad.
 */

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { construirAnalisisPlan } from "@/lib/optimizer/analisis_plan";
import { validarPlanAntesDePersistir } from "@/lib/optimizer/validar";
import type { EntradaSolver, SalidaSolver } from "@/lib/validations/optimizer";
import type { SalidaMILP } from "@/lib/optimizer/milp";

const ENTRADA_BASE: EntradaSolver = {
  fecha: "2026-11-27",
  id_temporada: 1,
  semilla: 42,
  deposito: {
    nodo_id: "DEPOT:1",
    tipo: "DEPOT",
    id_centro: 1,
    id_comunidad: 100,
    nombre: "Centro Riberalta",
  },
  comunidades: [
    {
      nodo_id: "COMMUNITY:1",
      tipo: "COMMUNITY",
      id_comunidad: 1,
      nombre: "Warnes",
      demanda_kg: 400,
      ids_carga: [10],
    },
    {
      nodo_id: "COMMUNITY:2",
      tipo: "COMMUNITY",
      id_comunidad: 2,
      nombre: "Tumichucua",
      demanda_kg: 500,
      ids_carga: [11],
    },
  ],
  vehiculos: [
    {
      id_vehiculo: 7,
      placa: "BEN-101",
      capacidad_kg: 1200,
      combustible_por_km: 0,
      mantenimiento_por_km: 0.5,
      costo_chofer_recorrido: 100,
      costo_ayudantes_recorrido: 50,
      tipo_combustible: "diesel",
      consumo_litros_100km: 12,
      cantidad_ayudantes: 1,
    },
  ],
  distancias: [
    { id_origen: 100, id_destino: 1, distancia_km: 10, tiempo_min: 15 },
    { id_origen: 1, id_destino: 2, distancia_km: 8, tiempo_min: 12 },
    { id_origen: 2, id_destino: 100, distancia_km: 12, tiempo_min: 18 },
    { id_origen: 1, id_destino: 100, distancia_km: 10, tiempo_min: 15 },
    { id_origen: 100, id_destino: 2, distancia_km: 12, tiempo_min: 18 },
    { id_origen: 2, id_destino: 1, distancia_km: 8, tiempo_min: 12 },
  ],
};

const SALIDA_MILP_OPTIMAL: SalidaMILP = {
  factible: true,
  algoritmo: "MILP-HiGHS",
  es_optima: "probada",
  estado_milp: "OPTIMAL",
  gap_porcentual: 0,
  tiempo_ms: 85,
  costo_total_bs: 178.4,
  costo_baseline_heuristico: 200,
  ahorro_vs_baseline: 21.6,
  ahorro_porcentual_vs_baseline: 10.8,
  justificacion_es: "Solución óptima probada.",
  rutas: [
    {
      id_vehiculo: 7,
      id_centro: 1,
      fecha: "2026-11-27",
      secuencia_nodos: ["DEPOT:1", "COMMUNITY:1", "COMMUNITY:2", "DEPOT:1"],
      secuencia_comunidades: [1, 2],
      distancia_total_km: 30,
      tiempo_total_min: 45,
      desglose_costo: {
        combustible: 13.4,
        mantenimiento: 15,
        chofer: 100,
        ayudantes: 50,
        otros: 0,
        total: 178.4,
      },
      cargas_asignadas: [10, 11],
      demanda_total_kg: 900,
    },
  ],
  no_asignadas: [],
  errores: [],
};

describe("construirAnalisisPlan — trazabilidad estricta al snapshot", () => {
  it("calcula tramos, capacidad, desglose y ahorro absoluto/porcentual desde snapshot", () => {
    const analisis = construirAnalisisPlan(ENTRADA_BASE, SALIDA_MILP_OPTIMAL, null, [
      { id_comunidad: 100, nombre: "Centro Riberalta", latitud: -11.0, longitud: -66.05 },
      { id_comunidad: 1, nombre: "Warnes", latitud: -11.05, longitud: -66.1 },
      { id_comunidad: 2, nombre: "Tumichucua", latitud: -11.1, longitud: -66.15 },
    ]);

    expect(analisis.es_optima_probada).toBe(true);
    expect(analisis.estado_solver).toBe("OPTIMAL");
    expect(analisis.gap_porcentual).toBe(0);
    expect(analisis.tiempo_ms).toBe(85);

    expect(analisis.total_kg_planificados).toBe(900);
    expect(analisis.total_km_viales).toBe(30);
    expect(analisis.costo_total.total).toBe(178.4);

    // Ahorro: 200 - 178.4 = 21.6 Bs (10.8%)
    expect(analisis.comparacion_baseline.calculable).toBe(true);
    expect(analisis.comparacion_baseline.ahorro_absoluto_bs).toBe(21.6);
    expect(analisis.comparacion_baseline.ahorro_porcentual).toBe(10.8);

    // Tabla de tramos: DEPOT -> Warnes (10km) -> Tumichucua (8km) -> DEPOT (12km)
    expect(analisis.tramos_globales).toHaveLength(3);
    expect(analisis.tramos_globales[0].km_tramo).toBe(10);
    expect(analisis.tramos_globales[1].km_acumulados).toBe(18);
    expect(analisis.tramos_globales[2].km_acumulados).toBe(30);
    expect(analisis.tramos_globales[2].kg_acumulados).toBe(900);

    // Mapa secuencial separa DEPOT y COMMUNITY
    expect(analisis.nodos_mapa.some((n) => n.tipo === "DEPOT")).toBe(true);
    expect(analisis.nodos_mapa.filter((n) => n.tipo === "COMMUNITY")).toHaveLength(2);
    expect(analisis.rutas_mapa[0].secuencia_comunidades).toEqual([100, 1, 2, 100]);
  });

  it("no llama óptima a una solución FEASIBLE por time limit y omite ahorro si no hay baseline", () => {
    const salidaFeasible: SalidaMILP = {
      ...SALIDA_MILP_OPTIMAL,
      es_optima: false,
      estado_milp: "FEASIBLE",
      gap_porcentual: 4.5,
      costo_baseline_heuristico: null,
      ahorro_vs_baseline: null,
      ahorro_porcentual_vs_baseline: null,
    };

    const analisis = construirAnalisisPlan(ENTRADA_BASE, salidaFeasible);

    expect(analisis.es_optima_probada).toBe(false);
    expect(analisis.etiqueta_optimalidad.toLowerCase()).toContain("no probada");
    expect(analisis.comparacion_baseline.calculable).toBe(false);
    expect(analisis.comparacion_baseline.ahorro_absoluto_bs).toBeNull();
    expect(analisis.comparacion_baseline.ahorro_porcentual).toBeNull();
    expect(analisis.advertencias.some((a) => a.includes("4.50%"))).toBe(true);
  });

  it("no llama óptima a la heurística de referencia", () => {
    const salidaHeur: SalidaSolver = {
      factible: true,
      algoritmo: "Clarke-Wright Savings dirigido + 2-opt (heurístico)",
      es_optima: false,
      rutas: SALIDA_MILP_OPTIMAL.rutas,
      no_asignadas: [],
      errores: [],
    };

    const analisis = construirAnalisisPlan(ENTRADA_BASE, salidaHeur);
    expect(analisis.es_optima_probada).toBe(false);
    expect(analisis.estado_solver).toBe("HEURISTICA");
    expect(analisis.comparacion_baseline.calculable).toBe(false);
  });

  it("validarPlanAntesDePersistir acepta un plan MILP con desglose de costos consistente", () => {
    const validacion = validarPlanAntesDePersistir(ENTRADA_BASE, SALIDA_MILP_OPTIMAL);
    expect(validacion.valido).toBe(true);
    expect(validacion.errores).toHaveLength(0);
  });

  it("app/api/optimizar/route.ts consulta configuracion_costos activa ordenada por actualizado_en", () => {
    const codigo = readFileSync(
      join(process.cwd(), "app/api/optimizar/route.ts"),
      "utf8"
    );
    expect(codigo).toContain('.eq("activa", true)');
    expect(codigo).toContain('.order("actualizado_en"');
    expect(codigo).not.toContain("creado_en");
  });
});
