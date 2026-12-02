import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RAIZ = process.cwd();
const SQL = readFileSync(
  join(RAIZ, "sql/28_marcar_cargas_recogidas_ruta.sql"),
  "utf8"
);

describe("Migración 28 — marcar cargas propias de una ruta como recogidas", () => {
  it("expone una RPC acotada al dueño autenticado", () => {
    expect(SQL).toContain(
      "CREATE OR REPLACE FUNCTION public.rpc_marcar_cargas_recogidas_ruta_productor("
    );
    expect(SQL).toContain("SECURITY DEFINER");
    expect(SQL).toContain("c.owner_id = v_uid");
    expect(SQL).toContain(
      "GRANT EXECUTE ON FUNCTION public.rpc_marcar_cargas_recogidas_ruta_productor(integer) TO authenticated"
    );
  });

  it("solo actualiza las cargas propias asignadas a la ruta", () => {
    expect(SQL).toContain("WHERE id_ruta = p_id_ruta");
    expect(SQL).toContain("AND owner_id = v_uid");
    expect(SQL).toContain("AND estado = 'asignada'");
  });

  it("no modifica el estado de la ruta ni cargas ajenas", () => {
    expect(SQL).not.toContain("UPDATE public.ruta");
    expect(SQL).not.toContain("SET estado = 'completada'");
    expect(SQL).toContain(
      "No tienes cargas en la ruta %."
    );
  });

  it("usa la marca transaccional del trigger sin abrir RLS", () => {
    expect(SQL).toContain("set_config('app.operacion_sistema', 'on', true)");
    expect(SQL).toContain("set_config('app.operacion_sistema', 'off', true)");
    expect(SQL).not.toContain("USING (true)");
    expect(SQL).not.toContain("TO anon");
  });
});
