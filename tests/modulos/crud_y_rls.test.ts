/**
 * Pruebas por módulo (8 módulos) y por propiedad multiusuario (RLS / ownership):
 * - Validaciones Zod alineadas con restricciones SQL
 * - Manejo seguro de eliminación (baja lógica si hay relaciones históricas)
 * - Aislamiento multiusuario en cargas (Usuario A vs Usuario B y bloqueo de historial)
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// ── Mocks de auth, cache y Supabase server ───────────────────────────────────

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

const mockRequireRole = vi.fn();
const mockGetCurrentUser = vi.fn();
const mockGetCurrentProfile = vi.fn();

vi.mock("@/lib/auth", () => ({
  requireRole: (...args: unknown[]) => mockRequireRole(...args),
  getCurrentUser: () => mockGetCurrentUser(),
  getCurrentProfile: () => mockGetCurrentProfile(),
}));

const mockUpdate = vi.fn();
const mockDelete = vi.fn();
const mockInsert = vi.fn();
const mockSelect = vi.fn();
const mockFrom = vi.fn();
const mockRpc = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    from: mockFrom,
    rpc: mockRpc,
  })),
}));

import {
  esquemaComunidad,
  esquemaCentroAcopio,
  esquemaProductor,
  esquemaTemporada,
  esquemaVehiculo,
  esquemaDistancia,
  esquemaCarga,
  esquemaConfiguracionCostos,
  esquemaMiProductor,
  esquemaVehiculoPropio,
} from "@/lib/validations/modulos";
import { eliminarComunidad } from "@/lib/actions/comunidades";
import { eliminarCentro } from "@/lib/actions/centros";
import { editarProductor, eliminarProductor } from "@/lib/actions/productores";
import { eliminarTemporada } from "@/lib/actions/temporadas";
import { eliminarVehiculo } from "@/lib/actions/vehiculos";
import { eliminarConfiguracionCostos } from "@/lib/actions/costos";
import {
  declararCarga,
  editarCargaPropia,
  eliminarCargaPropia,
} from "@/lib/actions/cargas";

describe("Validaciones Zod alineadas con SQL (8 módulos)", () => {
  it("comunidad: valida rangos de latitud [-90, 90] y longitud [-180, 180]", () => {
    expect(
      esquemaComunidad.safeParse({
        nombre: "Cachuela Esperanza",
        latitud: -10.538,
        longitud: -65.581,
      }).success
    ).toBe(true);
    expect(
      esquemaComunidad.safeParse({
        nombre: "Inválida",
        latitud: -95,
        longitud: -65,
      }).success
    ).toBe(false);
    expect(
      esquemaComunidad.safeParse({
        nombre: "Cachuela Esperanza",
        latitud: -10.538,
        longitud: -65.581,
        region: "Beni",
        zona: "Riberalta",
      }).success
    ).toBe(true);
    expect(
      esquemaComunidad.safeParse({
        nombre: "Cachuela Esperanza",
        latitud: -10.538,
        longitud: -65.581,
        region: "x".repeat(81),
      }).success
    ).toBe(false);
  });

  it("centro_acopio: requiere nombre e id_comunidad positivo", () => {
    expect(
      esquemaCentroAcopio.safeParse({
        nombre: "Acopio Riberalta",
        direccion: "Av. Beni s/n",
        id_comunidad: 1,
      }).success
    ).toBe(true);
    expect(
      esquemaCentroAcopio.safeParse({
        nombre: "A",
        id_comunidad: 0,
      }).success
    ).toBe(false);
  });

  it("productor: valida CI entre 5 y 15 caracteres", () => {
    expect(
      esquemaProductor.safeParse({
        ci: "7584921",
        nombre: "Carlos Mendoza",
        id_comunidad: 2,
      }).success
    ).toBe(true);
    expect(
      esquemaProductor.safeParse({
        ci: "123",
        nombre: "Carlos",
        id_comunidad: 2,
      }).success
    ).toBe(false);
  });

  it("temporada: exige fecha_fin > fecha_inicio (como chk_temporada_fechas)", () => {
    expect(
      esquemaTemporada.safeParse({
        nombre: "Zafra 2026",
        fecha_inicio: "2026-01-01",
        fecha_fin: "2026-04-30",
      }).success
    ).toBe(true);
    expect(
      esquemaTemporada.safeParse({
        nombre: "Zafra inválida",
        fecha_inicio: "2026-04-30",
        fecha_fin: "2026-04-30",
      }).success
    ).toBe(false);
  });

  it("vehiculo: exige capacidad > 0, costo_por_km > 0, consumo L/100km > 0 y enum válido", () => {
    expect(
      esquemaVehiculo.safeParse({
        placa: "4582-BND",
        capacidad_kg: 3500,
        costo_por_km: 4.5,
        estado: "disponible",
        tipo_combustible: "diesel",
        consumo_litros_100km: 14.5,
      }).success
    ).toBe(true);
    expect(
      esquemaVehiculo.safeParse({
        placa: "4582-BND",
        capacidad_kg: 0,
        costo_por_km: 4.5,
        estado: "disponible",
        tipo_combustible: "diesel",
        consumo_litros_100km: 14.5,
      }).success
    ).toBe(false);
  });

  it("distancia: rechaza id_origen === id_destino (como chk_distancia_comunidades)", () => {
    expect(
      esquemaDistancia.safeParse({
        id_origen: 1,
        id_destino: 2,
        distancia_km: 18.4,
        tiempo_min: 35,
      }).success
    ).toBe(true);
    expect(
      esquemaDistancia.safeParse({
        id_origen: 3,
        id_destino: 3,
        distancia_km: 10,
      }).success
    ).toBe(false);
  });

  it("carga: exige cantidad_kg > 0, fecha ISO y lugar de recogida", () => {
    expect(
      esquemaCarga.safeParse({
        id_productor: 1,
        id_temporada: 1,
        id_comunidad_recogida: 3,
        cantidad_kg: 450,
        fecha_disponible: "2026-02-15",
      }).success
    ).toBe(true);
    expect(
      esquemaCarga.safeParse({
        id_productor: 1,
        id_temporada: 1,
        id_comunidad_recogida: 3,
        cantidad_kg: -10,
        fecha_disponible: "2026-02-15",
      }).success
    ).toBe(false);
    expect(
      esquemaCarga.safeParse({
        id_productor: 1,
        id_temporada: 1,
        cantidad_kg: 450,
        fecha_disponible: "2026-02-15",
      }).success
    ).toBe(false);
  });

  it("configuracion_costos: valida precios >= 0 y cantidad_ayudantes entero >= 0", () => {
    expect(
      esquemaConfiguracionCostos.safeParse({
        nombre: "Tarifa Zafra 2026",
        precio_diesel_litro: 3.72,
        precio_gasolina_litro: 3.74,
        precio_gnv_m3: 1.66,
        mantenimiento_base_km: 1.2,
        costo_chofer_recorrido: 180,
        costo_ayudante_recorrido: 110,
        cantidad_ayudantes: 2,
        activa: true,
      }).success
    ).toBe(true);
    expect(
      esquemaConfiguracionCostos.safeParse({
        nombre: "Inválida",
        precio_diesel_litro: 3.72,
        precio_gasolina_litro: 3.74,
        precio_gnv_m3: 1.66,
        mantenimiento_base_km: 1.2,
        costo_chofer_recorrido: 180,
        costo_ayudante_recorrido: 110,
        cantidad_ayudantes: -1,
      }).success
    ).toBe(false);
  });
});

describe("Autoservicio del productor y vehículos propios", () => {
  it("mi productor: exige CI válido y comunidad seleccionada", () => {
    expect(
      esquemaMiProductor.safeParse({
        ci: "7584921",
        nombre: "Carlos Mendoza",
        telefono: "71234567",
        id_comunidad: 2,
      }).success
    ).toBe(true);

    expect(
      esquemaMiProductor.safeParse({
        ci: "12",
        nombre: "Carlos Mendoza",
        id_comunidad: 2,
      }).success
    ).toBe(false);

    expect(
      esquemaMiProductor.safeParse({
        ci: "7584921",
        nombre: "Carlos Mendoza",
        id_comunidad: 0,
      }).success
    ).toBe(false);
  });

  it("vehículo propio: valida capacidad, consumo, tarifas no negativas y costo por km > 0", () => {
    expect(
      esquemaVehiculoPropio.safeParse({
        placa: "4582-BND",
        capacidad_kg: 3500,
        estado: "disponible",
        tipo_vehiculo: "camion",
        tipo_combustible: "diesel",
        consumo_litros_100km: 14.5,
        precio_combustible_litro: 3.72,
        mantenimiento_por_km: 0.8,
        costo_chofer_recorrido: 150,
        costo_ayudantes_recorrido: 60,
        cantidad_ayudantes: 2,
      }).success
    ).toBe(true);

    expect(
      esquemaVehiculoPropio.safeParse({
        placa: "4582-BND",
        capacidad_kg: 3500,
        estado: "disponible",
        tipo_vehiculo: "camion",
        tipo_combustible: "diesel",
        consumo_litros_100km: 14.5,
        precio_combustible_litro: -1,
        mantenimiento_por_km: 0.8,
        costo_chofer_recorrido: 150,
        costo_ayudantes_recorrido: 60,
        cantidad_ayudantes: 2,
      }).success
    ).toBe(false);

    expect(
      esquemaVehiculoPropio.safeParse({
        placa: "4582-BND",
        capacidad_kg: 3500,
        estado: "disponible",
        tipo_vehiculo: "camion",
        tipo_combustible: "diesel",
        consumo_litros_100km: 14.5,
        precio_combustible_litro: 0,
        mantenimiento_por_km: 0,
        costo_chofer_recorrido: 150,
        costo_ayudantes_recorrido: 60,
        cantidad_ayudantes: 2,
      }).success
    ).toBe(false);
  });
});

describe("Eliminación segura vs baja lógica según relaciones históricas", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireRole.mockResolvedValue({
      autorizado: true,
      perfil: { id: "admin-1", rol: "administrador" },
    });
  });

  function configurarMocksConRelaciones(conteoRelacionado: number) {
    mockUpdate.mockReturnValue({
      eq: vi.fn().mockResolvedValue({ error: null }),
    });
    mockDelete.mockReturnValue({
      eq: vi.fn().mockResolvedValue({ error: null }),
    });
    mockSelect.mockReturnValue({
      eq: vi.fn(() => ({
        maybeSingle: vi.fn().mockResolvedValue({
          data: { owner_id: null },
          error: null,
        }),
        then: (resolver: (valor: { count: number; error: null }) => unknown) =>
          resolver({ count: conteoRelacionado, error: null }),
      })),
    });
    mockFrom.mockReturnValue({
      select: mockSelect,
      update: mockUpdate,
      delete: mockDelete,
    });
  }

  it("aplica baja lógica a comunidad, centro, temporada, vehículo y costos con historial", async () => {
    configurarMocksConRelaciones(2);

    const resCom = await eliminarComunidad(1);
    const resCen = await eliminarCentro(1);
    const resTemp = await eliminarTemporada(1);
    const resVeh = await eliminarVehiculo(1);
    const resCos = await eliminarConfiguracionCostos(1);

    for (const r of [resCom, resCen, resTemp, resVeh, resCos]) {
      expect(r.ok).toBe(true);
      expect(r.mensaje.toLowerCase()).toContain("baja");
    }

    expect(mockDelete).not.toHaveBeenCalled();
    expect(mockUpdate).toHaveBeenCalledTimes(5);
  });

  it("el admin no edita datos personales del productor", async () => {
    const res = await editarProductor();

    expect(res.ok).toBe(false);
    expect(res.mensaje).toContain("Mi perfil");
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("el admin no elimina productores con cargas o cuenta: los administra el propio productor", async () => {
    configurarMocksConRelaciones(2);

    const resProd = await eliminarProductor(1);

    expect(resProd.ok).toBe(false);
    expect(resProd.mensaje.toLowerCase()).toContain("no se puede eliminar");
    expect(mockDelete).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("permite DELETE físico cuando no existen registros históricos relacionados", async () => {
    configurarMocksConRelaciones(0);

    const res = await eliminarTemporada(99);
    expect(res.ok).toBe(true);
    expect(mockDelete).toHaveBeenCalledTimes(1);
    expect(mockUpdate).not.toHaveBeenCalled();
  });
});

describe("Propiedad multiusuario y aislamiento en cargas (RLS / ownership)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCurrentProfile.mockResolvedValue({
      id: "usuario-A",
      correo: "productor-a@ejemplo.com",
      nombre: "Productor A",
      rol: "usuario",
      id_productor: 10,
    });
  });

  function configurarProductorYTemporada(
    productor: { id_productor: number; activo: boolean; owner_id: string | null },
    temporadaActiva = true,
    comunidadActiva = true
  ) {
    mockFrom.mockImplementation((tabla: string) => {
      if (tabla === "productor") {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              maybeSingle: vi.fn().mockResolvedValue({ data: productor, error: null }),
            })),
          })),
        };
      }
      if (tabla === "temporada") {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              maybeSingle: vi.fn().mockResolvedValue({
                data: { id_temporada: 1, activo: temporadaActiva },
                error: null,
              }),
            })),
          })),
        };
      }
      if (tabla === "comunidad") {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              maybeSingle: vi.fn().mockResolvedValue({
                data: { id_comunidad: 5, activo: comunidadActiva },
                error: null,
              }),
            })),
          })),
        };
      }
      return { insert: mockInsert };
    });
  }

  it("declararCarga inserta con owner_id del propietario y estado pendiente", async () => {
    mockGetCurrentUser.mockResolvedValue({ id: "usuario-A" });
    mockInsert.mockResolvedValue({ error: null });
    configurarProductorYTemporada({
      id_productor: 10,
      activo: true,
      owner_id: "usuario-A",
    });

    const fd = new FormData();
    fd.set("id_productor", "10");
    fd.set("id_temporada", "1");
    fd.set("id_comunidad_recogida", "5");
    fd.set("cantidad_kg", "320");
    fd.set("fecha_disponible", "2026-02-10");

    const res = await declararCarga({ ok: false, mensaje: "" }, fd);
    expect(res.ok).toBe(true);
    expect(mockInsert).toHaveBeenCalledWith({
      id_productor: 10,
      id_temporada: 1,
      id_comunidad_recogida: 5,
      cantidad_kg: 320,
      fecha_disponible: "2026-02-10",
      observaciones: null,
      estado: "pendiente",
      owner_id: "usuario-A",
    });
  });

  it("el admin no declara cargas a nombre de un productor", async () => {
    mockGetCurrentProfile.mockResolvedValue({
      id: "admin-1",
      correo: "admin@ejemplo.com",
      nombre: "Administrador",
      rol: "administrador",
      id_productor: null,
    });
    mockInsert.mockResolvedValue({ error: null });

    const fd = new FormData();
    fd.set("id_productor", "10");
    fd.set("id_temporada", "1");
    fd.set("cantidad_kg", "250");
    fd.set("fecha_disponible", "2026-02-11");

    const res = await declararCarga({ ok: false, mensaje: "" }, fd);
    expect(res.ok).toBe(false);
    expect(res.mensaje).toContain("Cada productor declara");
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it("rechaza declarar carga con productor inactivo sin intentar insertar", async () => {
    mockInsert.mockResolvedValue({ error: null });
    configurarProductorYTemporada({
      id_productor: 10,
      activo: false,
      owner_id: "usuario-A",
    });

    const fd = new FormData();
    fd.set("id_productor", "10");
    fd.set("id_temporada", "1");
    fd.set("id_comunidad_recogida", "5");
    fd.set("cantidad_kg", "250");
    fd.set("fecha_disponible", "2026-02-11");

    const res = await declararCarga({ ok: false, mensaje: "" }, fd);
    expect(res.ok).toBe(false);
    expect(res.mensaje).toContain("inactivo");
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it("rechaza declarar carga con lugar de recogida inactivo", async () => {
    mockGetCurrentUser.mockResolvedValue({ id: "usuario-A" });
    mockInsert.mockResolvedValue({ error: null });
    configurarProductorYTemporada(
      { id_productor: 10, activo: true, owner_id: "usuario-A" },
      true,
      false
    );

    const fd = new FormData();
    fd.set("id_productor", "10");
    fd.set("id_temporada", "1");
    fd.set("id_comunidad_recogida", "5");
    fd.set("cantidad_kg", "250");
    fd.set("fecha_disponible", "2026-02-11");

    const res = await declararCarga({ ok: false, mensaje: "" }, fd);
    expect(res.ok).toBe(false);
    expect(res.mensaje).toContain("lugar de recogida");
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it("rechaza declarar carga sin lugar de recogida", async () => {
    mockGetCurrentUser.mockResolvedValue({ id: "usuario-A" });
    mockInsert.mockResolvedValue({ error: null });

    const fd = new FormData();
    fd.set("id_productor", "10");
    fd.set("id_temporada", "1");
    fd.set("cantidad_kg", "250");
    fd.set("fecha_disponible", "2026-02-11");

    const res = await declararCarga({ ok: false, mensaje: "" }, fd);
    expect(res.ok).toBe(false);
    expect(res.mensaje).toContain("lugar de recogida");
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it("Usuario B no puede editar ni eliminar una carga perteneciente a Usuario A", async () => {
    mockGetCurrentUser.mockResolvedValue({ id: "usuario-B" });
    mockGetCurrentProfile.mockResolvedValue({
      id: "usuario-B",
      correo: "productor-b@ejemplo.com",
      nombre: "Productor B",
      rol: "usuario",
      id_productor: 20,
    });
    mockFrom.mockReturnValue({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn().mockResolvedValue({
            data: { id_carga: 50, owner_id: "usuario-A", estado: "pendiente" },
            error: null,
          }),
        })),
      })),
      update: mockUpdate,
      delete: mockDelete,
    });

    const fd = new FormData();
    fd.set("id_productor", "10");
    fd.set("id_temporada", "1");
    fd.set("id_comunidad_recogida", "5");
    fd.set("cantidad_kg", "999");
    fd.set("fecha_disponible", "2026-02-10");

    const resEdit = await editarCargaPropia(50, { ok: false, mensaje: "" }, fd);
    const resDel = await eliminarCargaPropia(50);

    expect(resEdit.ok).toBe(false);
    expect(resEdit.mensaje).toContain("otro productor");
    expect(resDel.ok).toBe(false);
    expect(resDel.mensaje).toContain("otro productor");
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it("permite eliminar una carga propia aunque ya esté asignada a una ruta", async () => {
    mockRpc.mockResolvedValue({ error: null });
    mockGetCurrentUser.mockResolvedValue({ id: "usuario-A" });
    mockFrom.mockReturnValue({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn().mockResolvedValue({
            data: {
              id_carga: 51,
              owner_id: "usuario-A",
              estado: "asignada",
              id_ruta: 7,
            },
            error: null,
          }),
        })),
      })),
      update: mockUpdate,
      delete: mockDelete,
    });

    const fd = new FormData();
    fd.set("id_productor", "10");
    fd.set("id_temporada", "1");
    fd.set("id_comunidad_recogida", "5");
    fd.set("cantidad_kg", "100");
    fd.set("fecha_disponible", "2026-02-10");

    const resEdit = await editarCargaPropia(51, { ok: false, mensaje: "" }, fd);
    const resDel = await eliminarCargaPropia(51);

    expect(resEdit.ok).toBe(false);
    expect(resDel.ok).toBe(true);
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockDelete).not.toHaveBeenCalled();
    expect(mockRpc).toHaveBeenCalledWith("rpc_eliminar_carga_productor", {
      p_id_carga: 51,
    });
  });
});
