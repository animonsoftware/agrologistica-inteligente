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

vi.mock("@/lib/auth", () => ({
  requireRole: (...args: unknown[]) => mockRequireRole(...args),
  getCurrentUser: () => mockGetCurrentUser(),
}));

const mockUpdate = vi.fn();
const mockDelete = vi.fn();
const mockInsert = vi.fn();
const mockSelect = vi.fn();
const mockFrom = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    from: mockFrom,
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
} from "@/lib/validations/modulos";
import { eliminarComunidad } from "@/lib/actions/comunidades";
import { eliminarCentro } from "@/lib/actions/centros";
import { eliminarProductor } from "@/lib/actions/productores";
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

  it("carga: exige cantidad_kg > 0 y fecha ISO", () => {
    expect(
      esquemaCarga.safeParse({
        id_productor: 1,
        id_temporada: 1,
        cantidad_kg: 450,
        fecha_disponible: "2026-02-15",
      }).success
    ).toBe(true);
    expect(
      esquemaCarga.safeParse({
        id_productor: 1,
        id_temporada: 1,
        cantidad_kg: -10,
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
      eq: vi.fn().mockResolvedValue({ count: conteoRelacionado, error: null }),
    });
    mockFrom.mockReturnValue({
      select: mockSelect,
      update: mockUpdate,
      delete: mockDelete,
    });
  }

  it("impide borrado físico de comunidad, centro, productor, temporada, vehículo y costos con historial y aplica baja lógica", async () => {
    configurarMocksConRelaciones(2);

    const resCom = await eliminarComunidad(1);
    const resCen = await eliminarCentro(1);
    const resProd = await eliminarProductor(1);
    const resTemp = await eliminarTemporada(1);
    const resVeh = await eliminarVehiculo(1);
    const resCos = await eliminarConfiguracionCostos(1);

    for (const r of [resCom, resCen, resProd, resTemp, resVeh, resCos]) {
      expect(r.ok).toBe(true);
      expect(r.mensaje.toLowerCase()).toContain("baja");
    }

    expect(mockDelete).not.toHaveBeenCalled();
    expect(mockUpdate).toHaveBeenCalledTimes(6);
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
  });

  it("declararCarga inserta siempre con owner_id del usuario autenticado y estado pendiente", async () => {
    mockGetCurrentUser.mockResolvedValue({ id: "usuario-A" });
    mockInsert.mockResolvedValue({ error: null });
    mockFrom.mockReturnValue({ insert: mockInsert });

    const fd = new FormData();
    fd.set("id_productor", "10");
    fd.set("id_temporada", "1");
    fd.set("cantidad_kg", "320");
    fd.set("fecha_disponible", "2026-02-10");

    const res = await declararCarga({ ok: false, mensaje: "" }, fd);
    expect(res.ok).toBe(true);
    expect(mockInsert).toHaveBeenCalledWith({
      id_productor: 10,
      id_temporada: 1,
      cantidad_kg: 320,
      fecha_disponible: "2026-02-10",
      estado: "pendiente",
      owner_id: "usuario-A",
    });
  });

  it("Usuario B no puede editar ni eliminar una carga perteneciente a Usuario A", async () => {
    mockGetCurrentUser.mockResolvedValue({ id: "usuario-B" });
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

  it("impide editar o borrar una carga propia si ya fue asignada a una ruta", async () => {
    mockGetCurrentUser.mockResolvedValue({ id: "usuario-A" });
    mockFrom.mockReturnValue({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn().mockResolvedValue({
            data: { id_carga: 51, owner_id: "usuario-A", estado: "asignada" },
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
    fd.set("cantidad_kg", "100");
    fd.set("fecha_disponible", "2026-02-10");

    const resEdit = await editarCargaPropia(51, { ok: false, mensaje: "" }, fd);
    const resDel = await eliminarCargaPropia(51);

    expect(resEdit.ok).toBe(false);
    expect(resDel.ok).toBe(false);
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockDelete).not.toHaveBeenCalled();
  });
});
