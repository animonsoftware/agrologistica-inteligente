import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  resolverMILP,
  type ConfigCostosMILP,
  type VehiculoMILP,
} from "@/lib/optimizer/milp";
import {
  costoCombustiblePorKm,
  desgloseAyudantesRecorrido,
} from "@/lib/optimizer/costos";
import type {
  ComunidadSolver,
  DepositoSolver,
  DistanciaSolver,
} from "@/lib/validations/optimizer";

const estadoHiGHS = vi.hoisted(() => ({
  Status: "Optimal",
  MipGap: 0 as number | null,
  Columns: {} as Record<string, { Primal: number }>,
}));

vi.mock("highs", () => ({
  default: async () => ({
    solve: () => ({
      Status: estadoHiGHS.Status,
      ObjectiveValue: 20,
      Columns: estadoHiGHS.Columns,
      Info: { MipGap: estadoHiGHS.MipGap },
    }),
  }),
}));

const CFG: ConfigCostosMILP = {
  precio_diesel_litro: 3.72,
  precio_gasolina_litro: 3.74,
  precio_gnv_m3: 1.56,
  mantenimiento_base_km: 0,
  costo_chofer_recorrido: 0,
  costo_ayudante_recorrido: 50,
  cantidad_ayudantes: 1,
  consumo_litros_100km_defecto: 10,
};

const DEPOSITO: DepositoSolver = {
  nodo_id: "DEPOT:1",
  tipo: "DEPOT",
  id_centro: 1,
  id_comunidad: 0,
  nombre: "Centro de acopio",
};

const COMUNIDADES: ComunidadSolver[] = [
  {
    nodo_id: "COMMUNITY:1",
    tipo: "COMMUNITY",
    id_comunidad: 1,
    nombre: "Comunidad 1",
    demanda_kg: 5,
    ids_carga: [10],
  },
];

const DISTANCIAS: DistanciaSolver[] = [
  { id_origen: 0, id_destino: 1, distancia_km: 10, tiempo_min: null },
  { id_origen: 1, id_destino: 0, distancia_km: 10, tiempo_min: null },
];

function vehiculo(extras?: Partial<VehiculoMILP>): VehiculoMILP {
  return {
    id_vehiculo: 1,
    placa: "ABC-1",
    capacidad_kg: 100,
    combustible_por_km: 0,
    mantenimiento_por_km: 0,
    costo_chofer_recorrido: 0,
    costo_ayudantes_recorrido: 0,
    estado: "disponible",
    tipo_combustible: "diesel",
    consumo_litros_100km: 10,
    ...extras,
  };
}

describe("costos – modelo único de combustible", () => {
  it("usa el costo por km declarado cuando es mayor que cero", () => {
    const resultado = costoCombustiblePorKm(
      {
        combustible_por_km: 0.8,
        tipo_combustible: "diesel",
        consumo_litros_100km: 99,
      },
      CFG
    );

    expect(resultado).toEqual({
      costo_por_km: 0.8,
      modelo: "costo_por_km_declarado",
    });
  });

  it("calcula precio por unidad × consumo/100 cuando no hay tarifa mayor que cero", () => {
    const resultado = costoCombustiblePorKm(
      {
        combustible_por_km: 0,
        tipo_combustible: "diesel",
        consumo_litros_100km: 10,
      },
      CFG
    );

    expect(resultado.modelo).toBe("precio_por_consumo");
    expect(resultado.costo_por_km).toBeCloseTo(0.372, 5);
  });

  it("multiplica el pago por ayudante una sola vez", () => {
    expect(
      desgloseAyudantesRecorrido(
        { costo_ayudantes_recorrido: 60, cantidad_ayudantes: 2 },
        { costo_ayudante_recorrido: 50, cantidad_ayudantes: 1 }
      )
    ).toEqual({ por_ayudante: 60, cantidad: 2, total: 120 });
  });
});

describe("MILP – certificación de optimalidad por gap", () => {
  beforeEach(() => {
    estadoHiGHS.Status = "Optimal";
    estadoHiGHS.MipGap = 0;
    estadoHiGHS.Columns = {
      x_0_1_1: { Primal: 1 },
      x_1_0_1: { Primal: 1 },
    };
  });

  it("certifica optimalidad cuando HiGHS cierra el gap", async () => {
    const res = await resolverMILP(
      DEPOSITO,
      COMUNIDADES,
      [vehiculo({ combustible_por_km: 0.5 })],
      DISTANCIAS,
      CFG,
      "2026-01-01"
    );

    expect(res.estado_milp).toBe("OPTIMAL");
    expect(res.es_optima).toBe("probada");
    expect(res.gap_porcentual).toBe(0);
    expect(res.justificacion_es).toContain("Gap reportado por HiGHS: 0.00%");
    expect(res.justificacion_es).toContain("No se suman ambos modelos");
  });

  it("no certifica optimalidad cuando HiGHS reporta gap positivo", async () => {
    estadoHiGHS.MipGap = 0.01;

    const res = await resolverMILP(
      DEPOSITO,
      COMUNIDADES,
      [vehiculo({ combustible_por_km: 0.5 })],
      DISTANCIAS,
      CFG,
      "2026-01-01"
    );

    expect(res.estado_milp).toBe("FEASIBLE");
    expect(res.es_optima).toBe(false);
    expect(res.gap_porcentual).toBe(1);
    expect(res.justificacion_es).toContain("sin prueba de optimalidad");
  });
});
