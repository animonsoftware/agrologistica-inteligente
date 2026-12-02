import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RAIZ = process.cwd();
const SQL = readFileSync(
  join(RAIZ, "sql/29_cierre_ruta_cargas_propias.sql"),
  "utf8"
);

describe("Migración 29 — cierre de rutas con cargas propias", () => {
  it("permite gestionar rutas sin exigir vehículo propio", () => {
    expect(SQL).toContain(
      "CREATE OR REPLACE FUNCTION public.rpc_mis_rutas_gestionables()"
    );
    expect(SQL).not.toContain("JOIN public.vehiculo");
    expect(SQL).not.toContain("v.owner_id = auth.uid()");
    expect(SQL).toContain("c.owner_id = auth.uid()");
    expect(SQL).toContain("c.owner_id <> auth.uid()");
  });

  it("cierra solo rutas compuestas por cargas del productor", () => {
    expect(SQL).toContain(
      "CREATE OR REPLACE FUNCTION public.rpc_cerrar_ruta_productor(p_id_ruta integer)"
    );
    expect(SQL).not.toContain(
      "Solo puedes cerrar rutas de tus propios vehículos."
    );
    expect(SQL).toContain(
      "La ruta contiene cargas de otros productores; solo el administrador puede cerrarla."
    );
    expect(SQL).toContain("COUNT(*) FILTER (WHERE c.owner_id = v_uid)");
    expect(SQL).toContain("v_cargas_propias <> v_cargas");
  });

  it("no relaja RLS ni permite cargas ajenas", () => {
    expect(SQL).not.toContain("USING (true)");
    expect(SQL).not.toContain("TO anon");
    expect(SQL).toContain(
      "GRANT EXECUTE ON FUNCTION public.rpc_cerrar_ruta_productor(integer) TO authenticated"
    );
  });
});
