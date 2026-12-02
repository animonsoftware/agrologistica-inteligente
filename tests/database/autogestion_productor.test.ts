/**
 * tests/database/autogestion_productor.test.ts
 *
 * Verifica que la migración 19 mantenga las garantías de seguridad del
 * autoservicio: productor incompleto, RPC acotada al dueño y RLS por owner_id
 * en vehículos y tarifas.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";

const RAIZ = process.cwd();
const SQL = readFileSync(
  join(RAIZ, "sql/19_autogestion_productor_vehiculos.sql"),
  "utf8"
);

describe("Migración 19 — autoservicio del productor y vehículos propios", () => {
  it("permite productor incompleto sin inventar CI ni comunidad", () => {
    expect(SQL).toContain("ALTER COLUMN ci DROP NOT NULL");
    expect(SQL).toContain("ALTER COLUMN id_comunidad DROP NOT NULL");
  });

  it("agrega ownership de vehículos y precio de combustible por vehículo", () => {
    expect(SQL).toContain("ADD COLUMN IF NOT EXISTS owner_id uuid");
    expect(SQL).toContain("idx_vehiculo_owner_id");
    expect(SQL).toContain("precio_combustible_litro");
  });

  it("limita la actualización del productor al dueño autenticado", () => {
    expect(SQL).toContain("CREATE OR REPLACE FUNCTION public.actualizar_mi_productor");
    expect(SQL).toContain("AND owner_id = v_uid");
    expect(SQL).toContain(
      "GRANT EXECUTE ON FUNCTION public.actualizar_mi_productor"
    );
  });

  it("aísla vehículos y tarifas por dueño sin usar USING (true)", () => {
    const policies = SQL.match(/CREATE POLICY[\s\S]*?;/g) ?? [];
    expect(policies.length).toBeGreaterThanOrEqual(8);
    for (const policy of policies) {
      expect(policy).not.toContain("USING (true)");
    }
    expect(SQL).toContain("public.es_dueno_vehiculo(id_vehiculo)");
    expect(SQL).toContain("owner_id = auth.uid()");
  });

  it("crea productor vacío al registrarse y rellena usuarios existentes", () => {
    expect(SQL).toContain("INSERT INTO public.productor (nombre, ci, telefono, id_comunidad, owner_id, activo)");
    expect(SQL).toContain("VALUES (LEFT(v_nombre, 80), NULL, NULL, NULL, NULL, true)");
    expect(SQL).toContain("SET owner_id = NEW.id");
    expect(SQL).toContain("WHERE p.rol = 'usuario'");
    expect(SQL).toContain("AND p.id_productor IS NULL");
  });
});
