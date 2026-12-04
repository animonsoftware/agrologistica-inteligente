import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

const mockRequireRole = vi.fn();
const mockFrom = vi.fn();
const mockRpc = vi.fn();

vi.mock("@/lib/auth", () => ({
  requireRole: (...args: unknown[]) => mockRequireRole(...args),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    from: mockFrom,
    rpc: mockRpc,
  })),
}));

import { optimizarMisRutas } from "@/lib/actions/optimizar_productor";

interface ResultadoTabla {
  data: unknown;
  error: null;
}

function crearCadena(
  resultado: ResultadoTabla,
  resultadoMaybeSingle: ResultadoTabla = resultado
) {
  const cadena = {
    eq: () => cadena,
    order: () => cadena,
    is: () => cadena,
    lte: () => cadena,
    in: () => Promise.resolve(resultado),
    maybeSingle: () => Promise.resolve(resultadoMaybeSingle),
    then: (
      resolver: (valor: ResultadoTabla) => unknown,
      rechazar?: (motivo: unknown) => unknown
    ) => Promise.resolve(resultado).then(resolver, rechazar),
  };
  return cadena;
}

describe("optimizarMisRutas — lugar de recogida por carga", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireRole.mockResolvedValue({
      autorizado: true,
      perfil: {
        id: "usuario-A",
        correo: "productor-a@ejemplo.com",
        nombre: "Productor A",
        rol: "usuario",
        id_productor: 10,
      },
    });

    mockRpc.mockResolvedValue({ data: [101, 102], error: null });

    mockFrom.mockImplementation((tabla: string) => {
      if (tabla === "productor") {
        return {
          select: () =>
            crearCadena(
              { data: null, error: null },
              {
                data: { id_productor: 10, id_comunidad: 1, activo: true },
                error: null,
              }
            ),
        };
      }

      if (tabla === "temporada") {
        return {
          select: () =>
            crearCadena(
              { data: null, error: null },
              {
                data: {
                  id_temporada: 1,
                  nombre: "Zafra",
                  fecha_inicio: "2026-01-01",
                  fecha_fin: "2026-04-30",
                  activo: true,
                },
                error: null,
              }
            ),
        };
      }

      if (tabla === "centro_acopio") {
        return {
          select: () =>
            crearCadena(
              { data: null, error: null },
              {
                data: {
                  id_centro: 1,
                  nombre: "Centro",
                  id_comunidad: 1,
                  activo: true,
                  comunidad: { activo: true },
                },
                error: null,
              }
            ),
        };
      }

      if (tabla === "carga") {
        return {
          select: () =>
            crearCadena({
              data: [
                {
                  id_carga: 1,
                  cantidad_kg: 1500,
                  fecha_disponible: "2026-02-10",
                  id_temporada: 1,
                  id_comunidad_recogida: 2,
                },
                {
                  id_carga: 2,
                  cantidad_kg: 1000,
                  fecha_disponible: "2026-02-10",
                  id_temporada: 1,
                  id_comunidad_recogida: 1,
                },
              ],
              error: null,
            }),
        };
      }

      if (tabla === "vehiculo") {
        return {
          select: () =>
            crearCadena({
              data: [
                {
                  id_vehiculo: 1,
                  placa: "V-1",
                  capacidad_kg: 2000,
                  costo_por_km: 2,
                  estado: "disponible",
                  activo: true,
                  vehiculo_tarifa: null,
                },
                {
                  id_vehiculo: 2,
                  placa: "V-2",
                  capacidad_kg: 2000,
                  costo_por_km: 2,
                  estado: "disponible",
                  activo: true,
                  vehiculo_tarifa: null,
                },
              ],
              error: null,
            }),
        };
      }

      if (tabla === "ruta") {
        return {
          select: () => crearCadena({ data: [], error: null }),
        };
      }

      if (tabla === "comunidad") {
        return {
          select: () =>
            crearCadena(
              {
                data: [
                  { id_comunidad: 1, nombre: "Centro", activo: true },
                  { id_comunidad: 2, nombre: "Comunidad Dos", activo: true },
                ],
                error: null,
              },
              {
                data: { id_comunidad: 1, nombre: "Centro", activo: true },
                error: null,
              }
            ),
        };
      }

      if (tabla === "distancia") {
        return {
          select: () =>
            crearCadena(
              { data: null, error: null },
              { data: { distancia_km: 4.5 }, error: null }
            ),
        };
      }

      throw new Error(`Tabla no simulada: ${tabla}`);
    });
  });

  it("agrupa por comunidad, no reutiliza vehículos y calcula la distancia de cada grupo", async () => {
    const res = await optimizarMisRutas({
      id_temporada: 1,
      id_centro: 1,
      fecha: "2026-02-20",
    });

    expect(res.ok).toBe(true);
    expect(res.rutas).toHaveLength(2);
    expect(res.total_kg).toBe(2500);
    expect(res.total_km).toBe(9);

    const rutas = res.rutas ?? [];
    const rutaLejana = rutas.find((r) => r.id_comunidad_recogida === 2);
    const rutaCentro = rutas.find((r) => r.id_comunidad_recogida === 1);

    expect(rutaLejana?.comunidad_recogida_nombre).toBe("Comunidad Dos");
    expect(rutaLejana?.distancia_km).toBe(9);
    expect(rutaLejana?.ids_carga).toEqual([1]);

    expect(rutaCentro?.comunidad_recogida_nombre).toBe("Centro");
    expect(rutaCentro?.distancia_km).toBe(0);
    expect(rutaCentro?.ids_carga).toEqual([2]);

    expect(new Set(rutas.map((r) => r.id_vehiculo)).size).toBe(2);
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(mockRpc).toHaveBeenCalledWith("rpc_crear_rutas_productor", {
      p_id_centro: 1,
      p_fecha: "2026-02-20",
      p_asignaciones: expect.arrayContaining([
        { id_vehiculo: 1, ids_carga: [1] },
        { id_vehiculo: 2, ids_carga: [2] },
      ]),
    });
  });
});
