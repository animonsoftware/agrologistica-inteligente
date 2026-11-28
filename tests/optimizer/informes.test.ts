/**
 * tests/optimizer/informes.test.ts
 *
 * Pruebas para la generación de informes DOCX y TXT UTF-8 desde snapshot histórico
 * y la protección del endpoint `/api/planes/[id]/informe` (solo dueño o admin).
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  generarInformeDocx,
  generarInformeTxt,
  type PlanHistoricoInforme,
} from "@/lib/optimizer/informes";

const PLAN_HISTORICO_BASE: PlanHistoricoInforme = {
  id_plan: 42,
  fecha_plan: "2026-11-27",
  algoritmo: "MILP-HiGHS",
  es_optima: false,
  estado: "borrador",
  creado_por: "user-dueno-1",
  creado_en: "2026-11-27T14:00:00Z",
  aprobado_en: null,
  entrada_json: {
    fecha: "2026-11-27",
    id_temporada: 1,
    semilla: 42,
    deposito: {
      nodo_id: "DEPOT:1",
      tipo: "DEPOT",
      id_centro: 1,
      id_comunidad: 100,
      nombre: "Centro Acopio Riberalta",
    },
    comunidades: [
      {
        nodo_id: "COMMUNITY:1",
        tipo: "COMMUNITY",
        id_comunidad: 1,
        nombre: "San José del Beni",
        demanda_kg: 450,
        ids_carga: [501],
      },
    ],
    vehiculos: [
      {
        id_vehiculo: 3,
        placa: "BEN-303",
        capacidad_kg: 1000,
        combustible_por_km: 0,
        mantenimiento_por_km: 0.5,
        costo_chofer_recorrido: 120,
        costo_ayudantes_recorrido: 60,
        tipo_combustible: "diesel",
        consumo_litros_100km: 15,
        cantidad_ayudantes: 1,
      },
    ],
    distancias: [
      { id_origen: 100, id_destino: 1, distancia_km: 20, tiempo_min: 30 },
      { id_origen: 1, id_destino: 100, distancia_km: 20, tiempo_min: 30 },
    ],
  },
  salida_json: {
    factible: true,
    algoritmo: "MILP-HiGHS",
    es_optima: false,
    estado_milp: "FEASIBLE",
    gap_porcentual: 3.25,
    tiempo_ms: 1420,
    costo_total_bs: 222.32,
    costo_baseline_heuristico: 250,
    ahorro_vs_baseline: 27.68,
    justificacion_es:
      "Solución factible con límite de tiempo; recolección en San José del Beni.",
    rutas: [
      {
        id_vehiculo: 3,
        id_centro: 1,
        fecha: "2026-11-27",
        secuencia_nodos: ["DEPOT:1", "COMMUNITY:1", "DEPOT:1"],
        secuencia_comunidades: [1],
        distancia_total_km: 40,
        tiempo_total_min: 60,
        desglose_costo: {
          combustible: 22.32,
          mantenimiento: 20,
          chofer: 120,
          ayudantes: 60,
          otros: 0,
          total: 222.32,
        },
        cargas_asignadas: [501],
        demanda_total_kg: 450,
      },
    ],
    no_asignadas: [],
    errores: [],
  } as unknown as PlanHistoricoInforme["salida_json"],
};

describe("Generación de informes TXT UTF-8 y DOCX desde snapshot histórico", () => {
  it("genera TXT UTF-8 conservando acentos, formulación MILP, costos reales, estado HiGHS y condición DEMO", () => {
    const txt = generarInformeTxt(PLAN_HISTORICO_BASE);

    // Acentos y caracteres en español intactos
    expect(txt).toContain("AGROLOGÍSTICA INTELIGENTE");
    expect(txt).toContain("FORMULACIÓN MATEMÁTICA");
    expect(txt).toContain("San José del Beni");
    expect(txt).toContain("JUSTIFICACIÓN HISTÓRICA");

    // Variables, función objetivo y restricciones
    expect(txt).toContain("x[i,j,k]");
    expect(txt).toContain("y[k]");
    expect(txt).toContain("u[i,k]");
    expect(txt).toContain("Combustible Bs 22,32");
    expect(txt).toContain("Mantenimiento Bs 20,00");
    expect(txt).toContain("Chofer Bs 120,00");
    expect(txt).toContain("Ayudantes Bs 60,00");

    // Estado, gap, tiempo y no afirmación falsa de optimalidad
    expect(txt).toContain("Estado del solver:   FEASIBLE");
    expect(txt).toContain("3.25%");
    expect(txt).toContain("1420 ms");
    expect(txt).toContain("optimalidad no probada");
    expect(txt).toContain("No se reportan iteraciones");

    // Secuencia y baseline
    expect(txt).toContain("DEPOT:1 -> COMMUNITY:1 -> DEPOT:1");
    expect(txt).toContain("27,68");

    // Límites y condición DEMO
    expect(txt).toContain("Condición DEMO");
  });

  it("genera un archivo DOCX válido (cabecera ZIP PK y estructura OOXML de Word)", async () => {
    const buffer = await generarInformeDocx(PLAN_HISTORICO_BASE);
    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(buffer.length).toBeGreaterThan(2000);

    // Firma mágica ZIP/DOCX: 'PK\x03\x04'
    expect(buffer[0]).toBe(0x50);
    expect(buffer[1]).toBe(0x4b);
    expect(buffer[2]).toBe(0x03);
    expect(buffer[3]).toBe(0x04);

    // Entradas OOXML indispensables para que Microsoft Word abra el documento
    const contenidoAscii = buffer.toString("latin1");
    expect(contenidoAscii).toContain("[Content_Types].xml");
    expect(contenidoAscii).toContain("word/document.xml");
  });
});

// ── Pruebas de autorización del endpoint GET /api/planes/[id]/informe ────────

const mockGetCurrentProfile = vi.fn();
const mockMaybeSingle = vi.fn();

vi.mock("@/lib/auth", () => ({
  getCurrentProfile: () => mockGetCurrentProfile(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: () => mockMaybeSingle(),
        }),
      }),
    }),
  }),
}));

describe("Endpoint /api/planes/[id]/informe — control de acceso (dueño o admin)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rechaza con 401 a usuario no autenticado", async () => {
    mockGetCurrentProfile.mockResolvedValue(null);
    const { GET } = await import("@/app/api/planes/[id]/informe/route");

    const res = await GET(
      new Request("http://localhost:3000/api/planes/42/informe?formato=txt"),
      { params: Promise.resolve({ id: "42" }) }
    );
    expect(res.status).toBe(401);
  });

  it("rechaza con 403 a usuario estándar que NO es dueño del plan", async () => {
    mockGetCurrentProfile.mockResolvedValue({
      id: "user-ajeno",
      correo: "ajeno@demo.bo",
      nombre: "Ajeno",
      rol: "usuario",
      id_productor: null,
    });
    mockMaybeSingle.mockResolvedValue({ data: PLAN_HISTORICO_BASE, error: null });

    const { GET } = await import("@/app/api/planes/[id]/informe/route");
    const res = await GET(
      new Request("http://localhost:3000/api/planes/42/informe?formato=txt"),
      { params: Promise.resolve({ id: "42" }) }
    );
    expect(res.status).toBe(403);
  });

  it("permite descarga TXT UTF-8 con 200 al dueño del plan", async () => {
    mockGetCurrentProfile.mockResolvedValue({
      id: "user-dueno-1",
      correo: "dueno@demo.bo",
      nombre: "Dueño",
      rol: "usuario",
      id_productor: 1,
    });
    mockMaybeSingle.mockResolvedValue({ data: PLAN_HISTORICO_BASE, error: null });

    const { GET } = await import("@/app/api/planes/[id]/informe/route");
    const res = await GET(
      new Request("http://localhost:3000/api/planes/42/informe?formato=txt"),
      { params: Promise.resolve({ id: "42" }) }
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("text/plain; charset=utf-8");
    const texto = await res.text();
    expect(texto).toContain("San José del Beni");
  });

  it("permite descarga DOCX con 200 al administrador aunque no sea creador", async () => {
    mockGetCurrentProfile.mockResolvedValue({
      id: "admin-1",
      correo: "admin@demo.bo",
      nombre: "Admin",
      rol: "administrador",
      id_productor: null,
    });
    mockMaybeSingle.mockResolvedValue({ data: PLAN_HISTORICO_BASE, error: null });

    const { GET } = await import("@/app/api/planes/[id]/informe/route");
    const res = await GET(
      new Request("http://localhost:3000/api/planes/42/informe?formato=docx"),
      { params: Promise.resolve({ id: "42" }) }
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    );
    const bytes = Buffer.from(await res.arrayBuffer());
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
  });
});
