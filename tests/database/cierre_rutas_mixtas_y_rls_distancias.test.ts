/**
 * tests/database/cierre_rutas_mixtas_y_rls_distancias.test.ts
 *
 * Pruebas de la migración `sql/34_cierre_rutas_mixtas_y_rls_distancias.sql`:
 *  - Las rutas mixtas se completan cuando todas sus cargas están recogidas.
 *  - El RLS de `distancia` exige que el otro extremo sea la comunidad de un
 *    centro de acopio activo.
 *  - No se relaja ninguna política (sin `USING (true)` ni `TO anon`).
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";

const RAIZ = process.cwd();

const SQL = readFileSync(
  join(RAIZ, "sql/34_cierre_rutas_mixtas_y_rls_distancias.sql"),
  "utf8"
);

describe("SQL 34 — cierre automático de rutas mixtas", () => {
  it("define el helper interno completar_ruta_si_recogida sin exponerlo al cliente", () => {
    expect(SQL).toContain(
      "CREATE OR REPLACE FUNCTION public.completar_ruta_si_recogida(p_id_ruta integer)"
    );
    expect(SQL).toContain(
      "REVOKE ALL ON FUNCTION public.completar_ruta_si_recogida(integer) FROM PUBLIC, anon, authenticated"
    );
  });

  it("completa la ruta solo cuando no queda ninguna carga sin recoger", () => {
    expect(SQL).toContain("COUNT(*) FILTER (WHERE c.estado = 'recogida')");
    expect(SQL).toContain("IF v_total = 0 OR v_recogidas <> v_total THEN");
    expect(SQL).toContain("SET estado = 'completada'");
  });

  it("invoca el cierre automático desde el marcado y el cambio de estado de cargas", () => {
    expect(SQL).toContain(
      "PERFORM public.completar_ruta_si_recogida(p_id_ruta);"
    );
    expect(SQL).toContain(
      "PERFORM public.completar_ruta_si_recogida(v_carga.id_ruta);"
    );
  });

  it("incluye backfill para rutas históricas ya recogidas", () => {
    expect(SQL).toContain("UPDATE public.ruta r");
    expect(SQL).toContain("AND c.estado <> 'recogida'");
  });
});

describe("SQL 34 — RLS de distancia restringida a comunidades de centros activos", () => {
  it("define es_comunidad_de_centro_activo y valida centro y comunidad activos", () => {
    expect(SQL).toContain(
      "CREATE OR REPLACE FUNCTION public.es_comunidad_de_centro_activo(p_id_comunidad integer)"
    );
    expect(SQL).toContain("AND ca.activo = true");
    expect(SQL).toContain("AND c.activo = true");
  });

  it("reemplaza INSERT y UPDATE exigiendo un centro activo en el otro extremo", () => {
    expect(SQL).toContain('DROP POLICY IF EXISTS "distancia_insert" ON public.distancia');
    expect(SQL).toContain('DROP POLICY IF EXISTS "distancia_update" ON public.distancia');
    const usos = SQL.match(/public\.es_comunidad_de_centro_activo\(/g) ?? [];
    // Definición + condición en INSERT + condición en UPDATE (USING y WITH CHECK).
    expect(usos.length).toBeGreaterThanOrEqual(5);
  });

  it("no debilita políticas ni expone la tabla a anon", () => {
    expect(SQL).not.toContain("USING (true)");
    expect(SQL).not.toContain("TO anon");
  });
});
