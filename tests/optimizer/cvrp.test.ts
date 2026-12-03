import { describe, expect, it } from "vitest";
import {
  generarCvrpJson,
  generarCvrpTxt,
  resumirCvrp,
  type CvrpRuta,
} from "@/lib/optimizer/cvrp";

const RUTA: CvrpRuta = {
  id_ruta: 7,
  fecha: "2026-12-02",
  estado: "planificada",
  distancia_total_km: 12.5,
  costo_total: 123.45,
  vehiculo: {
    placa: "ABC-123",
    capacidad_kg: 1000,
  },
  centro: {
    nombre: "Centro Central",
    comunidad: "Comunidad Centro",
  },
  visitas: [
    { id_comunidad: 2, comunidad: "Comunidad Norte", orden: 1 },
    { id_comunidad: 3, comunidad: "Comunidad Sur", orden: 2 },
  ],
  cargas: [
    {
      id_carga: 11,
      cantidad_kg: 100,
      fecha_disponible: "2026-12-01",
      estado: "asignada",
    },
    {
      id_carga: 12,
      cantidad_kg: 200,
      fecha_disponible: "2026-12-02",
      estado: "asignada",
    },
  ],
  nodos: [
    { id_comunidad: 1, nombre: "Comunidad Centro", orden: 0, demanda_kg: 0 },
    { id_comunidad: 2, nombre: "Comunidad Norte", orden: 1, demanda_kg: 100 },
    { id_comunidad: 3, nombre: "Comunidad Sur", orden: 2, demanda_kg: 200 },
  ],
  tramos: [
    {
      desde_id: 1,
      desde: "Comunidad Centro",
      hasta_id: 2,
      hasta: "Comunidad Norte",
      distancia_km: 6.2,
    },
    {
      desde_id: 2,
      desde: "Comunidad Norte",
      hasta_id: 3,
      hasta: "Comunidad Sur",
      distancia_km: 3.3,
    },
    {
      desde_id: 3,
      desde: "Comunidad Sur",
      hasta_id: 1,
      hasta: "Comunidad Centro",
      distancia_km: 3,
    },
  ],
};

describe("CVRP de ruta del productor", () => {
  it("resume cargas, kilogramos y visitas", () => {
    expect(resumirCvrp(RUTA)).toEqual({
      total_cargas: 2,
      total_kg: 300,
      total_visitas: 2,
    });
  });

  it("genera un TXT legible con secuencia, cargas y totales", () => {
    const texto = generarCvrpTxt(RUTA);

    expect(texto).toContain("CVRP DE RUTA #7");
    expect(texto).toContain("Centro Central (Comunidad Centro)");
    expect(texto).toContain("Depósito: Centro Central");
    expect(texto).toContain("1. Comunidad Norte");
    expect(texto).toContain("2. Comunidad Sur");
    expect(texto).toContain("Regreso al depósito");
    expect(texto).toContain("Total cargas: 2");
    expect(texto).toContain("Total kg: 300,00");
    expect(texto).toContain("Bs 123,45");
    expect(texto).toContain("no certifica optimalidad");
  });

  it("incluye la formulación matemática CVRP con datos reales de la ruta", () => {
    const texto = generarCvrpTxt(RUTA);

    expect(texto).toContain(
      "4. FORMULACIÓN MATEMÁTICA (PROGRAMACIÓN LINEAL ENTERA MIXTA - CVRP)"
    );
    expect(texto).toContain("N = {0, 1, 2}");
    expect(texto).toContain("Q    = capacidad del vehículo ABC-123 = 1.000,00 kg");
    expect(texto).toContain("Demanda total Σ q_i = 300,00 kg");
    expect(texto).toContain("0 → 1");
    expect(texto).toContain("1 → 2");
    expect(texto).toContain("2 → 0");
    expect(texto).toContain("min Z = Σ_i Σ_j c_ij · x_ij");
    expect(texto).toContain("300,00 kg ≤ 1.000,00 kg  ✓");
    expect(texto).toContain("u_i - u_j + Q · x_ij ≤ Q - q_j");
  });

  it("genera un JSON válido con resumen y nota de optimalidad", () => {
    const json = JSON.parse(generarCvrpJson(RUTA)) as CvrpRuta & {
      resumen: { total_cargas: number; total_kg: number; total_visitas: number };
      nota: string;
    };

    expect(json.id_ruta).toBe(7);
    expect(json.visitas).toHaveLength(2);
    expect(json.cargas).toHaveLength(2);
    expect(json.resumen.total_cargas).toBe(2);
    expect(json.resumen.total_kg).toBe(300);
    expect(json.resumen.total_visitas).toBe(2);
    expect(json.nota).toContain("no certifica optimalidad");
  });

  it("admite rutas sin cargas sin producir valores inválidos", () => {
    const resumen = resumirCvrp({ ...RUTA, cargas: [] });
    expect(resumen.total_cargas).toBe(0);
    expect(resumen.total_kg).toBe(0);
  });
});
