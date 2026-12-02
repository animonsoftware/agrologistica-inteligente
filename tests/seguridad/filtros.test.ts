import { describe, expect, it } from "vitest";
import { filtroCargasPropias } from "@/lib/supabase/filtros";

describe("filtroCargasPropias", () => {
  it("filtra solo por owner_id cuando no hay productor vinculado", () => {
    expect(
      filtroCargasPropias({
        id: "11111111-1111-1111-1111-111111111111",
        id_productor: null,
      })
    ).toBe("owner_id.eq.11111111-1111-1111-1111-111111111111");
  });

  it("incluye el productor vinculado para cargas históricas sin owner_id", () => {
    expect(
      filtroCargasPropias({
        id: "11111111-1111-1111-1111-111111111111",
        id_productor: 42,
      })
    ).toBe(
      "owner_id.eq.11111111-1111-1111-1111-111111111111,id_productor.eq.42"
    );
  });
});
