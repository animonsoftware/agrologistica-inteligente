import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RAIZ = process.cwd();
const SQL = readFileSync(
  join(RAIZ, "sql/38_lugar_recogida_carga.sql"),
  "utf8"
);

describe("Migración 38 — lugar de recogida de la carga", () => {
  it("agrega la columna nullable con respaldo desde el productor", () => {
    expect(SQL).toContain(
      "ADD COLUMN IF NOT EXISTS id_comunidad_recogida integer"
    );
    expect(SQL).toContain("SET id_comunidad_recogida = p.id_comunidad");
    expect(SQL).toContain("fk_carga_comunidad_recogida");
    expect(SQL).toContain("CREATE INDEX IF NOT EXISTS idx_carga_comunidad_recogida");
  });

  it("completa la comunidad desde el productor cuando falta", () => {
    expect(SQL).toContain(
      "CREATE OR REPLACE FUNCTION public.completar_comunidad_recogida_carga()"
    );
    expect(SQL).toContain("IF NEW.id_comunidad_recogida IS NULL THEN");
    expect(SQL).toContain("SELECT p.id_comunidad INTO NEW.id_comunidad_recogida");
    expect(SQL).toContain(
      "BEFORE INSERT OR UPDATE OF id_productor, id_comunidad_recogida"
    );
  });

  it("exige que todas las cargas de la ruta compartan el lugar de recogida", () => {
    expect(SQL).toContain(
      "COUNT(DISTINCT COALESCE(c.id_comunidad_recogida, v_id_comunidad_productor))"
    );
    expect(SQL).toContain(
      "Todas las cargas de una ruta deben tener el mismo lugar de recogida."
    );
    expect(SQL).toContain(
      "El lugar de recogida está inactivo; contacta al administrador."
    );
  });

  it("usa el lugar de recogida para la visita y la distancia", () => {
    expect(SQL).toContain("VALUES (v_id_ruta, v_id_comunidad, 1)");
    expect(SQL).toContain("d.id_destino = v_id_comunidad");
    expect(SQL).toContain("d.id_origen = v_id_comunidad");
    expect(SQL).toContain(
      "PERFORM set_config('app.operacion_sistema', 'on', true)"
    );
    expect(SQL).toContain(
      "PERFORM set_config('app.operacion_sistema', 'off', true)"
    );
  });

  it("mantiene la RPC cerrada a usuarios autenticados", () => {
    expect(SQL).toContain("SECURITY DEFINER");
    expect(SQL).toContain(
      "REVOKE ALL ON FUNCTION public.rpc_crear_ruta_productor(integer, integer, date, integer[]) FROM PUBLIC"
    );
    expect(SQL).toContain(
      "GRANT EXECUTE ON FUNCTION public.rpc_crear_ruta_productor(integer, integer, date, integer[]) TO authenticated"
    );
    expect(SQL).not.toContain("USING (true)");
    expect(SQL).not.toContain("TO anon");
  });
});
