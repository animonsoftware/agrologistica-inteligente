import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RAIZ = process.cwd();
const SQL = readFileSync(join(RAIZ, "sql/30_recogida_sin_ruta.sql"), "utf8");

describe("Migración 30 — recogida sin ruta", () => {
  it("permite recogida cuando la carga no tiene ruta", () => {
    expect(SQL).toContain(
      "DROP CONSTRAINT IF EXISTS chk_carga_ruta_estado"
    );
    expect(SQL).toContain(
      "(id_ruta IS NULL AND estado IN ('pendiente', 'recogida'))"
    );
    expect(SQL).toContain(
      "(id_ruta IS NOT NULL AND estado IN ('asignada', 'recogida'))"
    );
  });

  it("mantiene las reglas de ruta y propiedad en la RPC", () => {
    expect(SQL).toContain(
      "CREATE OR REPLACE FUNCTION public.rpc_actualizar_estado_carga_productor("
    );
    expect(SQL).toContain("v_carga.owner_id IS DISTINCT FROM v_uid");
    expect(SQL).toContain(
      "Asigna la carga a una ruta antes de marcarla como asignada."
    );
    expect(SQL).toContain(
      "No puedes devolver a pendiente una carga asociada a una ruta."
    );
    expect(SQL).toContain(
      "La ruta ya está completada; sus cargas deben permanecer recogidas."
    );
  });

  it("no relaja RLS y usa el GUC de operación", () => {
    expect(SQL).not.toContain("USING (true)");
    expect(SQL).not.toContain("TO anon");
    expect(SQL).toContain(
      "GRANT EXECUTE ON FUNCTION public.rpc_actualizar_estado_carga_productor(integer, varchar) TO authenticated"
    );
    expect(SQL).toContain("set_config('app.operacion_sistema', 'on', true)");
  });
});
