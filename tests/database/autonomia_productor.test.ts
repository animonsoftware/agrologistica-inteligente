/**
 * tests/database/autonomia_productor.test.ts
 *
 * Verifica que la migración 20 mantenga la autonomía del productor:
 * el administrador solo lee y planifica; solo el productor escribe lo suyo.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";

const RAIZ = process.cwd();
const SQL = readFileSync(join(RAIZ, "sql/20_autonomia_productor.sql"), "utf8");

function policy(nombre: string): string {
  const inicio = Math.max(
    SQL.indexOf(`CREATE POLICY ${nombre}`),
    SQL.indexOf(`CREATE POLICY "${nombre}"`)
  );
  expect(inicio, `No se encontró la política ${nombre}`).toBeGreaterThanOrEqual(0);
  const fin = SQL.indexOf(";", inicio);
  return SQL.slice(inicio, fin);
}

describe("Migración 20 — autonomía del productor", () => {
  it("no usa USING (true) en ninguna política de escritura", () => {
    const policies = SQL.match(/CREATE POLICY[\s\S]*?;/g) ?? [];
    expect(policies.length).toBeGreaterThanOrEqual(15);
    for (const definicion of policies) {
      expect(definicion).not.toContain("USING (true)");
    }
  });

  it("reserva el alta de productor al admin y solo sin dueño", () => {
    expect(policy("productor_insert")).toContain(
      "public.es_administrador() AND owner_id IS NULL"
    );
  });

  it("bloquea la edición directa del productor desde el panel admin", () => {
    const bloqueo = policy("productor_update");
    expect(bloqueo).toContain("USING (false)");
    expect(bloqueo).toContain("WITH CHECK (false)");
  });

  it("permite al admin eliminar solo productores base sin cuenta", () => {
    expect(policy("productor_delete")).toContain(
      "public.es_administrador() AND owner_id IS NULL"
    );
  });

  it("da al productor el control de sus cargas pendientes", () => {
    const insert = policy("carga_insert");
    expect(insert).toContain("owner_id = auth.uid()");
    expect(insert).toContain("estado = 'pendiente'");
    expect(insert).toContain("id_ruta IS NULL");
    expect(insert).toContain("FROM public.perfiles p");

    const update = policy("carga_update");
    expect(update).toContain("owner_id = auth.uid()");

    const remove = policy("carga_delete");
    expect(remove).toContain("owner_id = auth.uid()");
  });

  it("mantiene la lectura del admin para planificar sin darle escritura de cargas", () => {
    expect(policy("carga_select")).toContain("public.es_administrador()");
    for (const nombre of ["carga_insert", "carga_update", "carga_delete"]) {
      expect(policy(nombre)).not.toContain("public.es_administrador()");
    }
  });

  it("limita los vehículos del productor y deja al admin la flota base sin dueño", () => {
    for (const nombre of [
      "vehiculo_insert",
      "vehiculo_update",
      "vehiculo_delete",
    ]) {
      const bloque = policy(nombre);
      expect(bloque).toContain("owner_id = auth.uid()");
      expect(bloque).toContain("public.es_administrador() AND owner_id IS NULL");
    }
  });

  it("protege las tarifas con un helper de gestión por dueño o flota base", () => {
    expect(SQL).toContain(
      "CREATE OR REPLACE FUNCTION public.puede_gestionar_vehiculo(p_id_vehiculo integer)"
    );
    expect(SQL).toContain(
      "GRANT EXECUTE ON FUNCTION public.puede_gestionar_vehiculo(integer) TO authenticated"
    );
    for (const nombre of ["tarifa_insert", "tarifa_update", "tarifa_delete"]) {
      expect(policy(nombre)).toContain(
        "public.puede_gestionar_vehiculo(id_vehiculo)"
      );
    }
  });
});
