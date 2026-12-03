/**
 * tests/database/distancias_productor.test.ts
 *
 * Pruebas para la gestión de distancias del productor:
 *  - SQL RLS (`sql/33_distancias_productor_rls.sql`) restringida a `mi_comunidad_id()`
 *    para SELECT/INSERT/UPDATE sin relajar DELETE ni permitir `USING (true)`/`TO anon`.
 *  - Navegación del productor incluye `/usuario/distancias`.
 *  - `guardarMiDistanciaCentro` guarda ambos sentidos (1→4 y 4→1) con fuente `manual`.
 *  - Al existir ambos sentidos (1↔4), `GrafoVialDirigido` valida conectividad sin error.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NAVEGACION_USUARIO } from "@/lib/navegacion";
import { GrafoVialDirigido } from "@/lib/optimizer/grafo";

const RAIZ = process.cwd();

describe("SQL RLS 33 — distancias gestionadas por el productor", () => {
  const sql = readFileSync(
    join(RAIZ, "sql/33_distancias_productor_rls.sql"),
    "utf8"
  );

  it("crea mi_comunidad_id() segura y habilita SELECT/INSERT/UPDATE solo sobre la comunidad del productor", () => {
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.mi_comunidad_id()");
    expect(sql).toContain("CREATE POLICY \"distancia_select\" ON public.distancia");
    expect(sql).toContain("CREATE POLICY \"distancia_insert\" ON public.distancia");
    expect(sql).toContain("CREATE POLICY \"distancia_update\" ON public.distancia");
    expect(sql).toContain("id_origen = public.mi_comunidad_id()");
    expect(sql).toContain("id_destino = public.mi_comunidad_id()");
  });

  it("mantiene DELETE solo para administrador y sin políticas laxas", () => {
    expect(sql).toContain('CREATE POLICY "distancia_delete" ON public.distancia');
    expect(sql).not.toContain("USING (true)");
    expect(sql).not.toContain("TO anon");
  });
});

describe("Navegación de usuario — pestaña Distancias", () => {
  it("incluye /usuario/distancias en el menú lateral del productor", () => {
    const item = NAVEGACION_USUARIO.find((i) => i.href === "/usuario/distancias");
    expect(item).toBeDefined();
    expect(item?.etiqueta).toBe("Distancias");
  });
});

// ── Mock de Server Action guardarMiDistanciaCentro ───────────────────────────

const mockRequireRole = vi.fn();
const mockUpsert = vi.fn();
const mockProductorSingle = vi.fn();
const mockCentroSingle = vi.fn();
const mockExistentes = vi.fn();

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  requireRole: (rol: string) => mockRequireRole(rol),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: (tabla: string) => {
      if (tabla === "productor") {
        return {
          select: () => ({
            eq: () => ({ maybeSingle: () => mockProductorSingle() }),
          }),
        };
      }
      if (tabla === "centro_acopio") {
        return {
          select: () => ({
            eq: () => ({ maybeSingle: () => mockCentroSingle() }),
          }),
        };
      }
      if (tabla === "distancia") {
        return {
          select: () => ({
            or: () => mockExistentes(),
            eq: () => ({
              eq: () => mockExistentes(),
              maybeSingle: () => mockExistentes(),
            }),
          }),
          upsert: (filas: unknown, opts: unknown) => mockUpsert(filas, opts),
          update: () => ({ eq: () => ({ error: null }) }),
        };
      }
      return {};
    },
  }),
}));

describe("Flujo guardarMiDistanciaCentro -> habilita conectividad 1 ↔ 4", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("guarda ambos sentidos (1→4 y 4→1) y satisface GrafoVialDirigido sin error de tramo faltante", async () => {
    mockRequireRole.mockResolvedValue({
      autorizado: true,
      perfil: { id: "u-1", rol: "usuario", id_productor: 10 },
    });
    mockProductorSingle.mockResolvedValue({
      data: { id_comunidad: 4, activo: true },
      error: null,
    });
    mockCentroSingle.mockResolvedValue({
      data: { id_centro: 1, nombre: "Centro 1", id_comunidad: 1, activo: true },
      error: null,
    });
    mockExistentes.mockResolvedValue({ data: [], error: null });
    mockUpsert.mockResolvedValue({ error: null });

    const { guardarMiDistanciaCentro } = await import("@/lib/actions/distancias");
    const fd = new FormData();
    fd.set("id_centro", "1");
    fd.set("distancia_km", "18.5");
    fd.set("tiempo_min", "25");
    fd.set("bidireccional", "on");

    const res = await guardarMiDistanciaCentro({ ok: false, mensaje: "" }, fd);

    expect(res.ok).toBe(true);
    expect(mockUpsert).toHaveBeenCalledTimes(1);

    const [filasGuardadas] = mockUpsert.mock.calls[0] as [
      Array<{
        id_origen: number;
        id_destino: number;
        distancia_km: number;
        tiempo_min: number | null;
        fuente: string;
      }>,
      unknown,
    ];

    expect(filasGuardadas).toHaveLength(2);
    expect(filasGuardadas[0]).toMatchObject({
      id_origen: 1,
      id_destino: 4,
      distancia_km: 18.5,
      fuente: "manual",
    });
    expect(filasGuardadas[1]).toMatchObject({
      id_origen: 4,
      id_destino: 1,
      distancia_km: 18.5,
      fuente: "manual",
    });

    // Verificar conectividad directa en GrafoVialDirigido (sin error 1 ↔ 4)
    const grafo = new GrafoVialDirigido(
      {
        nodo_id: "DEPOT:1",
        tipo: "DEPOT",
        id_centro: 1,
        id_comunidad: 1,
        nombre: "Centro 1",
      },
      filasGuardadas
    );
    const faltantes = grafo.verificarConectividad(
      {
        nodo_id: "DEPOT:1",
        tipo: "DEPOT",
        id_centro: 1,
        id_comunidad: 1,
        nombre: "Centro 1",
      },
      [
        {
          nodo_id: "COMMUNITY:4",
          tipo: "COMMUNITY",
          id_comunidad: 4,
          nombre: "Comunidad 4",
          demanda_kg: 100,
          ids_carga: [1],
        },
      ]
    );
    expect(faltantes).toHaveLength(0);
  });
});
