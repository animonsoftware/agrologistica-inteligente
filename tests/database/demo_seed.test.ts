/**
 * tests/database/demo_seed.test.ts
 *
 * Pruebas de QA sobre los scripts DEMO (`sql/13_seed_demo.sql` y `sql/14_limpiar_demo.sql`)
 * y verificación matemática con HiGHS del escenario DEMO pequeño.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import {
  resolverMILP,
  type ConfigCostosMILP,
  type VehiculoMILP,
} from "@/lib/optimizer/milp";
import type {
  ComunidadSolver,
  DepositoSolver,
  DistanciaSolver,
} from "@/lib/validations/optimizer";

const RAIZ = process.cwd();

describe("Scripts SQL DEMO — reglas de aislamiento, reversibilidad y veracidad", () => {
  it("sql/13_seed_demo.sql marca todos los registros con [DEMO]/DEMO- y declara datos ficticios", () => {
    const sql = readFileSync(join(RAIZ, "sql/13_seed_demo.sql"), "utf8");

    expect(sql).toContain("NO representan datos reales de Riberalta");
    expect(sql).toContain("[DEMO] Sede Acopio Alfa");
    expect(sql).toContain("[DEMO] Comunidad Productora Alfa");
    expect(sql).toContain("DEMO-D01");
    expect(sql).toContain("DEMO-G02");
    expect(sql).toContain("DEMO-N03");
    expect(sql).toContain("cantidad_ayudantes");
    expect(sql).toContain("'diesel'");
    expect(sql).toContain("'gasolina'");
    expect(sql).toContain("'gnv'");
  });

  it("sql/14_limpiar_demo.sql borra exclusivamente filas DEMO sin TRUNCATE ni DELETE global", () => {
    const sql = readFileSync(join(RAIZ, "sql/14_limpiar_demo.sql"), "utf8");

    expect(sql.toUpperCase()).not.toContain("TRUNCATE");
    // Todo DELETE debe estar acotado por filtros [DEMO] % o DEMO-%
    const deletes = sql.match(/DELETE FROM[\s\S]*?;/gi) ?? [];
    expect(deletes.length).toBeGreaterThanOrEqual(8);
    for (const stmt of deletes) {
      expect(stmt).toMatch(/(\[DEMO\] %|DEMO-%)/);
    }
  });
});

describe("Escenario DEMO — resolución MILP verificable", () => {
  it("resuelve el modelo DEMO con depósito y comunidad en mismas coordenadas pero IDs distintos", async () => {
    const deposito: DepositoSolver = {
      nodo_id: "DEPOT:1",
      tipo: "DEPOT",
      id_centro: 1,
      id_comunidad: 100, // Sede Acopio Alfa
      nombre: "[DEMO] Centro Acopio Central",
    };

    const comunidades: ComunidadSolver[] = [
      {
        nodo_id: "COMMUNITY:101",
        tipo: "COMMUNITY",
        id_comunidad: 101, // Comunidad Productora Alfa (mismas coords que 100, distinto ID)
        nombre: "[DEMO] Comunidad Productora Alfa",
        demanda_kg: 400,
        ids_carga: [1],
      },
      {
        nodo_id: "COMMUNITY:102",
        tipo: "COMMUNITY",
        id_comunidad: 102,
        nombre: "[DEMO] Comunidad Beta",
        demanda_kg: 900,
        ids_carga: [2],
      },
      {
        nodo_id: "COMMUNITY:103",
        tipo: "COMMUNITY",
        id_comunidad: 103,
        nombre: "[DEMO] Comunidad Gamma",
        demanda_kg: 800,
        ids_carga: [3],
      },
    ];

    const vehiculos: VehiculoMILP[] = [
      {
        id_vehiculo: 1,
        placa: "DEMO-D01",
        capacidad_kg: 2500,
        combustible_por_km: 0,
        mantenimiento_por_km: 0.8,
        costo_chofer_recorrido: 150,
        costo_ayudantes_recorrido: 60,
        tipo_combustible: "diesel",
        consumo_litros_100km: 18,
        cantidad_ayudantes: 2,
        estado: "disponible",
      },
      {
        id_vehiculo: 2,
        placa: "DEMO-G02",
        capacidad_kg: 1500,
        combustible_por_km: 0,
        mantenimiento_por_km: 0.6,
        costo_chofer_recorrido: 120,
        costo_ayudantes_recorrido: 55,
        tipo_combustible: "gasolina",
        consumo_litros_100km: 12,
        cantidad_ayudantes: 2,
        estado: "disponible",
      },
      {
        id_vehiculo: 3,
        placa: "DEMO-N03",
        capacidad_kg: 1000,
        combustible_por_km: 0,
        mantenimiento_por_km: 0.5,
        costo_chofer_recorrido: 100,
        costo_ayudantes_recorrido: 50,
        tipo_combustible: "gnv",
        consumo_litros_100km: 14,
        cantidad_ayudantes: 2,
        estado: "disponible",
      },
    ];

    const distancias: DistanciaSolver[] = [
      { id_origen: 100, id_destino: 101, distancia_km: 0.05, tiempo_min: 1 },
      { id_origen: 101, id_destino: 100, distancia_km: 0.05, tiempo_min: 1 },
      { id_origen: 100, id_destino: 102, distancia_km: 12.0, tiempo_min: 18 },
      { id_origen: 102, id_destino: 100, distancia_km: 12.5, tiempo_min: 19 },
      { id_origen: 100, id_destino: 103, distancia_km: 15.0, tiempo_min: 22 },
      { id_origen: 103, id_destino: 100, distancia_km: 14.5, tiempo_min: 21 },
      { id_origen: 101, id_destino: 102, distancia_km: 12.0, tiempo_min: 18 },
      { id_origen: 102, id_destino: 101, distancia_km: 12.5, tiempo_min: 19 },
      { id_origen: 101, id_destino: 103, distancia_km: 15.0, tiempo_min: 22 },
      { id_origen: 103, id_destino: 101, distancia_km: 14.5, tiempo_min: 21 },
      { id_origen: 102, id_destino: 103, distancia_km: 9.0, tiempo_min: 14 },
      { id_origen: 103, id_destino: 102, distancia_km: 9.5, tiempo_min: 15 },
    ];

    const cfg: ConfigCostosMILP = {
      precio_diesel_litro: 3.72,
      precio_gasolina_litro: 3.74,
      precio_gnv_m3: 1.66,
      mantenimiento_base_km: 0.6,
      costo_chofer_recorrido: 120,
      costo_ayudante_recorrido: 55,
      cantidad_ayudantes: 2,
      consumo_litros_100km_defecto: 12,
    };

    const res = await resolverMILP(
      deposito,
      comunidades,
      vehiculos,
      distancias,
      cfg,
      "2026-11-27"
    );

    expect(res.estado_milp).toBe("OPTIMAL");
    expect(res.es_optima).toBe("probada");
    expect(res.factible).toBe(true);
    expect(res.no_asignadas).toHaveLength(0);
    // 400 + 900 + 800 = 2100 kg cubiertos por la flota
    const kgTotales = res.rutas.reduce((s, r) => s + r.demanda_total_kg, 0);
    expect(kgTotales).toBe(2100);
  }, 15000);
});
