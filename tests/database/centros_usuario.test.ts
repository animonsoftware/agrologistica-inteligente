/**
 * tests/database/centros_usuario.test.ts
 *
 * Verifica que los usuarios autenticados (rol 'usuario') puedan registrar centros
 * de acopio igual que el administrador, manteniendo aislamiento por owner_id en RLS.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NAVEGACION_USUARIO } from "@/lib/navegacion";

const RAIZ = process.cwd();

describe("Migración 36 — centros de acopio para usuarios autenticados", () => {
  const sql = readFileSync(
    join(RAIZ, "sql/36_centros_acopio_usuario_rls.sql"),
    "utf8"
  );

  it("agrega owner_id y restringe INSERT/UPDATE/DELETE al administrador o dueño", () => {
    expect(sql).toContain("ADD COLUMN IF NOT EXISTS owner_id uuid");
    expect(sql).toContain("REVOKE UPDATE (owner_id) ON public.centro_acopio");
    expect(sql).toContain('CREATE POLICY "centro_insert" ON public.centro_acopio');
    expect(sql).toContain('CREATE POLICY "centro_update" ON public.centro_acopio');
    expect(sql).toContain('CREATE POLICY "centro_delete" ON public.centro_acopio');
    expect(sql).toContain("owner_id = auth.uid()");
    expect(sql).not.toContain("TO anon");
  });

  it("incluye /usuario/centros en el menú lateral del usuario", () => {
    const item = NAVEGACION_USUARIO.find((i) => i.href === "/usuario/centros");
    expect(item).toBeDefined();
    expect(item?.etiqueta).toBe("Centros de acopio");
  });
});

// ── Mock de Server Action crearCentro ────────────────────────────────────────

const mockRequireRole = vi.fn();
const mockInsert = vi.fn();

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  requireRole: (rol: string) => mockRequireRole(rol),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: () => ({
      insert: (fila: unknown) => mockInsert(fila),
    }),
  }),
}));

describe("Server Action crearCentro — accesible para usuario y administrador", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rechaza si no hay sesión iniciada", async () => {
    mockRequireRole.mockResolvedValue({
      autorizado: false,
      motivo: "no_autenticado",
    });
    const { crearCentro } = await import("@/lib/actions/centros");

    const fd = new FormData();
    fd.set("nombre", "Centro Nuevo");
    fd.set("id_comunidad", "1");

    const res = await crearCentro({ ok: false, mensaje: "" }, fd);
    expect(res.ok).toBe(false);
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it("permite a rol 'usuario' registrar un centro asignando owner_id", async () => {
    mockRequireRole.mockImplementation(async (rol: string) => {
      if (rol === "usuario") {
        return {
          autorizado: true,
          perfil: {
            id: "user-123",
            correo: "prod@ejemplo.com",
            nombre: "Productor",
            rol: "usuario",
            id_productor: 5,
          },
        };
      }
      return { autorizado: false, motivo: "rol_incorrecto" };
    });
    mockInsert.mockResolvedValue({ error: null });

    const { crearCentro } = await import("@/lib/actions/centros");
    const fd = new FormData();
    fd.set("nombre", "Centro Comunal Norte");
    fd.set("direccion", "Km 12");
    fd.set("id_comunidad", "2");

    const res = await crearCentro({ ok: false, mensaje: "" }, fd);

    expect(res.ok).toBe(true);
    expect(mockInsert).toHaveBeenCalledWith({
      nombre: "Centro Comunal Norte",
      direccion: "Km 12",
      id_comunidad: 2,
      activo: true,
      owner_id: "user-123",
    });
  });
});
