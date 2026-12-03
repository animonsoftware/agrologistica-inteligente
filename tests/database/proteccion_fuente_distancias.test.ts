/**
 * tests/database/proteccion_fuente_distancias.test.ts
 *
 * Punto 3 de la revisión: un productor no debe sobrescribir distancias cuya
 * fuente no sea `manual` (p. ej. `csv` u `openrouteservice` cargadas por el
 * administrador).
 *
 *  - `sql/35_proteger_fuente_distancia.sql` instala un trigger que solo deja
 *    escribir fuente manual a los no administradores y bloquea updates sobre
 *    filas no manuales.
 *  - `guardarMiDistanciaCentro` y `editarMiDistancia` rechazan con un mensaje
 *    claro antes de llegar al trigger.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect, vi, beforeEach } from "vitest";

const RAIZ = process.cwd();

describe("SQL 35 — protección de fuente en public.distancia", () => {
  const sql = readFileSync(
    join(RAIZ, "sql/35_proteger_fuente_distancia.sql"),
    "utf8"
  );

  it("crea un trigger BEFORE INSERT OR UPDATE que consulta el rol administrador", () => {
    expect(sql).toContain(
      "CREATE OR REPLACE FUNCTION public.proteger_fuente_distancia()"
    );
    expect(sql).toContain("public.es_administrador()");
    expect(sql).toContain(
      "BEFORE INSERT OR UPDATE ON public.distancia"
    );
  });

  it("bloquea fuentes no manuales y la sobrescritura de filas no manuales", () => {
    expect(sql).toContain("NEW.fuente IS DISTINCT FROM 'manual'");
    expect(sql).toContain("OLD.fuente IS DISTINCT FROM 'manual'");
    expect(sql).toContain("ERRCODE = '42501'");
  });

  it("no relaja RLS ni expone la tabla a anon", () => {
    expect(sql).not.toContain("USING (true)");
    expect(sql).not.toContain("TO anon");
  });
});

// ── Mocks de la Server Action ────────────────────────────────────────────────

const mockRequireRole = vi.fn();
const mockProductorSingle = vi.fn();
const mockCentroSingle = vi.fn();
const mockExistentes = vi.fn();
const mockActual = vi.fn();
const mockUpsert = vi.fn();
const mockUpdate = vi.fn();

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
              maybeSingle: () => mockActual(),
            }),
          }),
          upsert: (filas: unknown, opts: unknown) => mockUpsert(filas, opts),
          update: (valores: unknown) => ({
            eq: () => mockUpdate(valores),
          }),
        };
      }
      return {};
    },
  }),
}));

function formularioGuardar(): FormData {
  const fd = new FormData();
  fd.set("id_centro", "1");
  fd.set("distancia_km", "18.5");
  fd.set("tiempo_min", "25");
  fd.set("bidireccional", "on");
  return fd;
}

function formularioEditar(): FormData {
  const fd = new FormData();
  fd.set("id_distancia", "9");
  fd.set("distancia_km", "20");
  fd.set("tiempo_min", "30");
  return fd;
}

describe("guardarMiDistanciaCentro — no sobrescribe fuentes automáticas", () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
  });

  it("rechaza si la distancia ya existe con fuente openrouteservice", async () => {
    mockExistentes.mockResolvedValue({
      data: [{ id_origen: 1, id_destino: 4, fuente: "openrouteservice" }],
      error: null,
    });

    const { guardarMiDistanciaCentro } = await import("@/lib/actions/distancias");
    const res = await guardarMiDistanciaCentro(
      { ok: false, mensaje: "" },
      formularioGuardar()
    );

    expect(res.ok).toBe(false);
    expect(res.mensaje).toContain("openrouteservice");
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it("permite guardar cuando no hay filas previas", async () => {
    mockExistentes.mockResolvedValue({ data: [], error: null });
    mockUpsert.mockResolvedValue({ error: null });

    const { guardarMiDistanciaCentro } = await import("@/lib/actions/distancias");
    const res = await guardarMiDistanciaCentro(
      { ok: false, mensaje: "" },
      formularioGuardar()
    );

    expect(res.ok).toBe(true);
    expect(mockUpsert).toHaveBeenCalledTimes(1);
  });
});

describe("editarMiDistancia — solo permite fuente manual", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireRole.mockResolvedValue({
      autorizado: true,
      perfil: { id: "u-1", rol: "usuario", id_productor: 10 },
    });
    mockProductorSingle.mockResolvedValue({
      data: { id_comunidad: 4, activo: true },
      error: null,
    });
  });

  it("rechaza editar una distancia con fuente csv", async () => {
    mockActual.mockResolvedValue({
      data: { id_distancia: 9, id_origen: 1, id_destino: 4, fuente: "csv" },
      error: null,
    });

    const { editarMiDistancia } = await import("@/lib/actions/distancias");
    const res = await editarMiDistancia(
      { ok: false, mensaje: "" },
      formularioEditar()
    );

    expect(res.ok).toBe(false);
    expect(res.mensaje).toContain("csv");
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("permite editar una distancia manual de la propia comunidad", async () => {
    mockActual.mockResolvedValue({
      data: { id_distancia: 9, id_origen: 1, id_destino: 4, fuente: "manual" },
      error: null,
    });
    mockUpdate.mockResolvedValue({ error: null });

    const { editarMiDistancia } = await import("@/lib/actions/distancias");
    const res = await editarMiDistancia(
      { ok: false, mensaje: "" },
      formularioEditar()
    );

    expect(res.ok).toBe(true);
    expect(mockUpdate).toHaveBeenCalledTimes(1);
  });
});
