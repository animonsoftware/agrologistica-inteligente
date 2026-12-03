/**
 * tests/admin/resumen_operativo.test.ts
 *
 * Pruebas unitarias de agrupación operativa por productor y comunidad para el
 * Panel de Administración (solo lectura).
 */

import { describe, expect, it } from "vitest";
import {
  construirResumenComunidades,
  construirResumenProductores,
  formatearKg,
  type CargaDashboardCruda,
  type ComunidadDashboardCruda,
} from "@/lib/admin/resumen_operativo";

const COMUNIDADES: ComunidadDashboardCruda[] = [
  { id_comunidad: 1, nombre: "Comunidad Norte" },
  { id_comunidad: 2, nombre: "Comunidad Sur" },
  { id_comunidad: 3, nombre: "Comunidad Este" },
];

const CARGAS_EJEMPLO: CargaDashboardCruda[] = [
  {
    id_carga: 101,
    cantidad_kg: 850,
    fecha_disponible: "2026-11-20",
    estado: "pendiente",
    id_productor: 10,
    productor_nombre: "Productor A",
    id_comunidad: 1,
    comunidad_nombre: "Comunidad Norte",
    temporada_nombre: "Zafra 2026-2027",
    vehiculo_placa: null,
  },
  {
    id_carga: 102,
    cantidad_kg: 600,
    fecha_disponible: "2026-11-20",
    estado: "pendiente",
    id_productor: 20,
    productor_nombre: "Productor B",
    id_comunidad: 2,
    comunidad_nombre: "Comunidad Sur",
    temporada_nombre: "Zafra 2026-2027",
    vehiculo_placa: null,
  },
  {
    id_carga: 103,
    cantidad_kg: 400,
    fecha_disponible: "2026-11-21",
    estado: "pendiente",
    id_productor: 10,
    productor_nombre: "Productor A",
    id_comunidad: 1,
    comunidad_nombre: "Comunidad Norte",
    temporada_nombre: "Zafra 2026-2027",
    vehiculo_placa: null,
  },
  {
    id_carga: 104,
    cantidad_kg: 500,
    fecha_disponible: "2026-11-22",
    estado: "asignada",
    id_productor: 30,
    productor_nombre: "Productor C",
    id_comunidad: 3,
    comunidad_nombre: "Comunidad Este",
    temporada_nombre: "Zafra 2026-2027",
    vehiculo_placa: "BEN-101",
  },
];

describe("Resumen operativo del panel de administración", () => {
  it("agrupa declaraciones pendientes por productor, ordena por KG descendente y conserva la suma exacta (1.850 kg en 3 declaraciones)", () => {
    const filas = construirResumenProductores(CARGAS_EJEMPLO, "pendientes");

    expect(filas).toHaveLength(2);
    // Productor A: 850 + 400 = 1250 kg (2 declaraciones)
    expect(filas[0]).toMatchObject({
      id_productor: 10,
      nombre: "Productor A",
      total_kg: 1250,
      cantidad_cargas: 2,
      vehiculo_asignado: "Sin asignar",
      estado_chip: "Pendiente",
    });
    expect(filas[0].declaraciones).toHaveLength(2);

    // Productor B: 600 kg (1 declaración)
    expect(filas[1]).toMatchObject({
      id_productor: 20,
      nombre: "Productor B",
      total_kg: 600,
      cantidad_cargas: 1,
      vehiculo_asignado: "Sin asignar",
      estado_chip: "Pendiente",
    });

    const sumaKg = filas.reduce((s, f) => s + f.total_kg, 0);
    const totalDeclaraciones = filas.reduce((s, f) => s + f.cantidad_cargas, 0);
    expect(sumaKg).toBe(1850);
    expect(totalDeclaraciones).toBe(3);
  });

  it("filtra asignados con placa de vehículo y estado 'Asignada', y soporta 'todos'", () => {
    const asignados = construirResumenProductores(CARGAS_EJEMPLO, "asignados");
    expect(asignados).toHaveLength(1);
    expect(asignados[0]).toMatchObject({
      id_productor: 30,
      vehiculo_asignado: "BEN-101",
      estado_chip: "Asignada",
      total_kg: 500,
    });

    const todos = construirResumenProductores(CARGAS_EJEMPLO, "todos");
    expect(todos).toHaveLength(3);
    expect(todos.reduce((s, f) => s + f.total_kg, 0)).toBe(2350);
  });

  it("suma kg pendientes por comunidad a partir de las declaraciones", () => {
    const chips = construirResumenComunidades(COMUNIDADES, CARGAS_EJEMPLO);
    expect(chips).toHaveLength(3);
    expect(chips[0]).toMatchObject({
      nombre: "Comunidad Norte",
      kg_pendientes: 1250,
      cargas_pendientes: 2,
    });
    expect(chips[1]).toMatchObject({
      nombre: "Comunidad Sur",
      kg_pendientes: 600,
      cargas_pendientes: 1,
    });
    expect(chips[2]).toMatchObject({
      nombre: "Comunidad Este",
      kg_pendientes: 0,
      cargas_pendientes: 0,
    });
  });

  it("formatea kg con separador de miles y unidad 'kg'", () => {
    expect(formatearKg(1850)).toBe("1.850 kg");
    expect(formatearKg(600)).toBe("600 kg");
  });
});
