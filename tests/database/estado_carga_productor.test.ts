import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RAIZ = process.cwd();
const SQL = readFileSync(
  join(RAIZ, "sql/27_estado_carga_productor.sql"),
  "utf8"
);

describe("Migración 27 — estado de carga del productor", () => {
  it("expone una RPC acotada al dueño autenticado", () => {
    expect(SQL).toContain(
      "CREATE OR REPLACE FUNCTION public.rpc_actualizar_estado_carga_productor("
    );
    expect(SQL).toContain("SECURITY DEFINER");
    expect(SQL).toContain("v_carga.owner_id IS DISTINCT FROM v_uid");
    expect(SQL).toContain(
      "GRANT EXECUTE ON FUNCTION public.rpc_actualizar_estado_carga_productor(integer, varchar) TO authenticated"
    );
  });

  it("mantiene la coherencia entre estado e id_ruta", () => {
    expect(SQL).toContain(
      "Asigna la carga a una ruta antes de cambiar su estado."
    );
    expect(SQL).toContain(
      "No puedes devolver a pendiente una carga asociada a una ruta."
    );
  });

  it("impide reabrir cargas de una ruta completada", () => {
    expect(SQL).toContain("v_ruta_estado = 'completada'");
    expect(SQL).toContain(
      "La ruta ya está completada; sus cargas deben permanecer recogidas."
    );
  });

  it("usa la marca transaccional del trigger sin abrir RLS", () => {
    expect(SQL).toContain("set_config('app.operacion_sistema', 'on', true)");
    expect(SQL).toContain("set_config('app.operacion_sistema', 'off', true)");
    expect(SQL).not.toContain("USING (true)");
    expect(SQL).not.toContain("TO anon");
  });
});
