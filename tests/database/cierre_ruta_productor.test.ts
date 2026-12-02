import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RAIZ = process.cwd();
const SQL = readFileSync(
  join(RAIZ, "sql/26_cierre_ruta_productor.sql"),
  "utf8"
);

describe("Migración 26 — cierre de rutas del productor", () => {
  it("crea la lista de rutas gestionables acotada al dueño autenticado", () => {
    expect(SQL).toContain(
      "CREATE OR REPLACE FUNCTION public.rpc_mis_rutas_gestionables()"
    );
    expect(SQL).toContain("v.owner_id = auth.uid()");
    expect(SQL).toContain("c.owner_id = auth.uid()");
    expect(SQL).toContain("c.owner_id <> auth.uid()");
    expect(SQL).toContain(
      "GRANT EXECUTE ON FUNCTION public.rpc_mis_rutas_gestionables() TO authenticated"
    );
  });

  it("exige vehículo propio y que todas las cargas sean del productor", () => {
    expect(SQL).toContain(
      "CREATE OR REPLACE FUNCTION public.rpc_cerrar_ruta_productor(p_id_ruta integer)"
    );
    expect(SQL).toContain("Solo puedes cerrar rutas de tus propios vehículos.");
    expect(SQL).toContain(
      "La ruta contiene cargas de otros productores; solo el administrador puede cerrarla."
    );
    expect(SQL).toContain("GRANT EXECUTE ON FUNCTION public.rpc_cerrar_ruta_productor(integer) TO authenticated");
  });

  it("marca la ruta como completada y las cargas asignadas como recogidas", () => {
    expect(SQL).toContain("SET estado = 'completada'");
    expect(SQL).toContain("SET estado = 'recogida'");
    expect(SQL).toContain("AND estado = 'asignada'");
  });

  it("usa la marca transaccional del trigger sin abrir RLS", () => {
    expect(SQL).toContain("set_config('app.operacion_sistema', 'on', true)");
    expect(SQL).toContain("set_config('app.operacion_sistema', 'off', true)");
    expect(SQL).not.toContain("USING (true)");
    expect(SQL).not.toContain("TO anon");
  });
});
