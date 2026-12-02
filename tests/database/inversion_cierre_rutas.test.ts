/**
 * tests/database/inversion_cierre_rutas.test.ts
 *
 * Verifica la inversión de permisos de cierre de rutas entre Administrador y Productor:
 *  - `/admin/rutas` es de solo lectura (sin BotonCerrarRuta ni acciones de cierre).
 *  - `/usuario/rutas` mantiene `BotonCerrarRutaProductor` y muestra "Cerrada" cuando está completada.
 *  - `lib/actions/rutas.ts` solo expone `cerrarMiRuta` con `requireRole("usuario")`.
 *  - `sql/32_inversion_cierre_rutas.sql` revoca `rpc_cerrar_ruta`, bloquea admin en `ruta_update`
 *    y refuerza `rpc_cerrar_ruta_productor` sin debilitar RLS.
 */

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RAIZ = process.cwd();

describe("Inversión de permisos de cierre de rutas (Admin solo lectura, Productor cierra)", () => {
  it("elimina BotonCerrarRuta y cualquier acción de cierre en /admin/rutas", () => {
    expect(existsSync(join(RAIZ, "components/rutas/BotonCerrarRuta.tsx"))).toBe(
      false
    );

    const adminRutas = readFileSync(
      join(RAIZ, "app/admin/rutas/page.tsx"),
      "utf8"
    );
    expect(adminRutas).not.toContain("BotonCerrarRuta");
    expect(adminRutas).not.toContain("cerrarRuta");
    expect(adminRutas).not.toContain("Cerrar ruta");
  });

  it("mantiene BotonCerrarRutaProductor en /usuario/rutas para rutas gestionables no completadas", () => {
    const usuarioRutas = readFileSync(
      join(RAIZ, "app/usuario/rutas/page.tsx"),
      "utf8"
    );
    expect(usuarioRutas).toContain("BotonCerrarRutaProductor");
    expect(usuarioRutas).toContain('r.puede_gestionar && r.estado !== "completada"');
    expect(usuarioRutas).toContain("Cerrada");
  });

  it("lib/actions/rutas.ts elimina cerrarRuta de admin y restringe cerrarMiRuta a rol 'usuario'", () => {
    const actionsRutas = readFileSync(
      join(RAIZ, "lib/actions/rutas.ts"),
      "utf8"
    );
    expect(actionsRutas).not.toContain("export async function cerrarRuta");
    expect(actionsRutas).not.toContain('"rpc_cerrar_ruta"');
    expect(actionsRutas).toContain("export async function cerrarMiRuta");
    expect(actionsRutas).toContain('requireRole("usuario")');
    expect(actionsRutas).toContain('"rpc_cerrar_ruta_productor"');
  });

  it("sql/32_inversion_cierre_rutas.sql revoca rpc_cerrar_ruta, restringe RLS y bloquea admin en rpc_cerrar_ruta_productor", () => {
    const sql = readFileSync(
      join(RAIZ, "sql/32_inversion_cierre_rutas.sql"),
      "utf8"
    );
    expect(sql).toContain("REVOKE EXECUTE ON FUNCTION public.rpc_cerrar_ruta(integer)");
    expect(sql).toContain('CREATE POLICY "ruta_update" ON public.ruta');
    expect(sql).toContain("NOT public.es_administrador()");
    expect(sql).toContain("estado = 'completada'");
    expect(sql).toContain("IF public.es_administrador() THEN");
    expect(sql).not.toContain("USING (true)");
    expect(sql).not.toContain("TO anon");
  });
});
