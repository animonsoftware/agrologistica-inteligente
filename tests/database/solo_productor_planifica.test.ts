import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RAIZ = process.cwd();
const SQL = readFileSync(
  join(RAIZ, "sql/31_solo_productor_planifica.sql"),
  "utf8"
);

describe("Migración 31 — solo el productor planifica", () => {
  it("revoca la planificación administrativa para authenticated", () => {
    expect(SQL).toContain("REVOKE EXECUTE ON FUNCTION public.rpc_guardar_plan_borrador");
    expect(SQL).toContain("REVOKE EXECUTE ON FUNCTION public.rpc_aprobar_plan_rutas");
    expect(SQL).toContain("FROM PUBLIC, authenticated");
  });

  it("no vuelve a conceder ejecución a roles autenticados", () => {
    expect(SQL).not.toContain("GRANT EXECUTE");
    expect(SQL).not.toContain("TO authenticated");
    expect(SQL).not.toContain("TO anon");
  });

  it("deja constancia de que el productor es quien planifica", () => {
    expect(SQL.toLowerCase()).toContain("el productor crea sus rutas");
  });
});
