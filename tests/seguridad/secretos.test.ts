/**
 * Prueba de humo — seguridad (sin secretos en entorno de test)
 *
 * Verifica que las variables de entorno de prueba son ficticias
 * y que no hay valores reales hardcodeados en el setup.
 */

import { describe, it, expect } from "vitest";

describe("Entorno de prueba — protección de secretos", () => {
  it("NEXT_PUBLIC_SUPABASE_URL es ficticia (no apunta a supabase.co real)", () => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
    // El dominio real tiene project-id.supabase.co; el ficticio usa 'ejemplo'
    expect(url).toContain("ejemplo");
    expect(url).not.toMatch(/^https:\/\/[a-z]{20,}\.supabase\.co/);
  });

  it("NEXT_PUBLIC_SUPABASE_ANON_KEY no es un JWT real (no tiene 3 segmentos base64)", () => {
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
    const partes = key.split(".");
    // Un JWT real de Supabase tiene exactamente 3 partes separadas por punto
    expect(partes.length).not.toBe(3);
  });

  it("no hay variable SERVICE_ROLE_KEY definida en el entorno de test", () => {
    expect(process.env.SERVICE_ROLE_KEY).toBeUndefined();
    expect(process.env.SUPABASE_SERVICE_ROLE_KEY).toBeUndefined();
  });
});
