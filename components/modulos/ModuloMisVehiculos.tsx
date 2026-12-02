"use client";

import {
  GestorCatalogo,
  type ColumnaModulo,
  type DefinicionCampo,
} from "@/components/modulos/GestorCatalogo";
import {
  crearMiVehiculo,
  editarMiVehiculo,
  eliminarMiVehiculo,
} from "@/lib/actions/mis_vehiculos";
import type { EstadoVehiculo } from "@/lib/types/dominio";

export interface VehiculoPropio {
  id_vehiculo: number;
  placa: string;
  capacidad_kg: number;
  costo_por_km: number;
  estado: EstadoVehiculo;
  tipo_vehiculo: "camion" | "camioneta" | "volquete" | "motocicleta" | "otro";
  tipo_combustible: "diesel" | "gasolina" | "gnv" | "electrico";
  consumo_litros_100km: number;
  activo: boolean;
  precio_combustible_litro: number | null;
  mantenimiento_por_km: number;
  costo_chofer_recorrido: number;
  costo_ayudantes_recorrido: number;
  cantidad_ayudantes: number;
}

const COLUMNAS: ColumnaModulo<VehiculoPropio>[] = [
  { clave: "placa", encabezado: "Característica / placa", renderizar: (v) => v.placa },
  {
    clave: "capacidad_kg",
    encabezado: "Capacidad (kg)",
    alineacion: "derecha",
    renderizar: (v) => Number(v.capacidad_kg).toLocaleString("es-BO"),
  },
  {
    clave: "tipo_vehiculo",
    encabezado: "Tipo",
    renderizar: (v) => v.tipo_vehiculo,
  },
  {
    clave: "tipo_combustible",
    encabezado: "Combustible",
    renderizar: (v) => v.tipo_combustible,
  },
  {
    clave: "consumo_litros_100km",
    encabezado: "Consumo (L/100km)",
    alineacion: "derecha",
    renderizar: (v) => Number(v.consumo_litros_100km).toFixed(2),
  },
  {
    clave: "costo_por_km",
    encabezado: "Costo (Bs/km)",
    alineacion: "derecha",
    renderizar: (v) => Number(v.costo_por_km).toFixed(2),
  },
  {
    clave: "costo_chofer_recorrido",
    encabezado: "Chofer (Bs/viaje)",
    alineacion: "derecha",
    renderizar: (v) => Number(v.costo_chofer_recorrido).toFixed(2),
  },
  {
    clave: "cantidad_ayudantes",
    encabezado: "Ayudantes",
    alineacion: "derecha",
    renderizar: (v) => v.cantidad_ayudantes,
  },
  { clave: "estado", encabezado: "Operación", renderizar: (v) => v.estado },
];

const CAMPOS: DefinicionCampo<VehiculoPropio>[] = [
  {
    clave: "placa",
    etiqueta: "Característica o placa",
    tipo: "text",
    requerido: true,
    placeholder: "Ej: 4582-BND, camioneta blanca",
  },
  {
    clave: "capacidad_kg",
    etiqueta: "Capacidad (kg)",
    tipo: "number",
    requerido: true,
    step: "0.01",
    min: "1",
  },
  {
    clave: "tipo_vehiculo",
    etiqueta: "Tipo de vehículo",
    tipo: "select",
    requerido: true,
    opciones: [
      { valor: "camion", etiqueta: "Camión" },
      { valor: "camioneta", etiqueta: "Camioneta" },
      { valor: "volquete", etiqueta: "Volquete" },
      { valor: "motocicleta", etiqueta: "Motocicleta" },
      { valor: "otro", etiqueta: "Otro" },
    ],
  },
  {
    clave: "tipo_combustible",
    etiqueta: "Tipo de combustible",
    tipo: "select",
    requerido: true,
    opciones: [
      { valor: "diesel", etiqueta: "Diésel" },
      { valor: "gasolina", etiqueta: "Gasolina" },
      { valor: "gnv", etiqueta: "GNV" },
      { valor: "electrico", etiqueta: "Eléctrico" },
    ],
  },
  {
    clave: "consumo_litros_100km",
    etiqueta: "Consumo (L/100km)",
    tipo: "number",
    requerido: true,
    step: "0.01",
    min: "0.01",
  },
  {
    clave: "estado",
    etiqueta: "Estado operativo",
    tipo: "select",
    requerido: true,
    opciones: [
      { valor: "disponible", etiqueta: "Disponible" },
      { valor: "mantenimiento", etiqueta: "Mantenimiento" },
      { valor: "en_ruta", etiqueta: "En ruta" },
    ],
  },
  {
    clave: "precio_combustible_litro",
    etiqueta: "Precio combustible (Bs/L)",
    tipo: "number",
    requerido: true,
    step: "0.01",
    min: "0",
  },
  {
    clave: "mantenimiento_por_km",
    etiqueta: "Mantenimiento (Bs/km)",
    tipo: "number",
    requerido: true,
    step: "0.01",
    min: "0",
  },
  {
    clave: "costo_chofer_recorrido",
    etiqueta: "Pago chofer (Bs/viaje)",
    tipo: "number",
    requerido: true,
    step: "0.01",
    min: "0",
  },
  {
    clave: "costo_ayudantes_recorrido",
    etiqueta: "Pago por ayudante (Bs/viaje)",
    tipo: "number",
    requerido: true,
    step: "0.01",
    min: "0",
  },
  {
    clave: "cantidad_ayudantes",
    etiqueta: "Cantidad de ayudantes",
    tipo: "number",
    requerido: true,
    step: "1",
    min: "0",
    max: "10",
  },
];

export function ModuloMisVehiculos({ registros }: { registros: VehiculoPropio[] }) {
  return (
    <GestorCatalogo
      tituloEntidad="Mis vehículos"
      registros={registros}
      columnas={COLUMNAS}
      campos={CAMPOS}
      obtenerId={(v) => v.id_vehiculo}
      obtenerTitulo={(v) => v.placa}
      obtenerTextoBusqueda={(v) =>
        `${v.placa} ${v.tipo_vehiculo} ${v.tipo_combustible} ${v.estado}`
      }
      obtenerActivo={(v) => v.activo}
      filtroExtraEtiqueta="Operación"
      filtroExtraOpciones={[
        { valor: "disponible", etiqueta: "Disponible" },
        { valor: "en_ruta", etiqueta: "En ruta" },
        { valor: "mantenimiento", etiqueta: "Mantenimiento" },
      ]}
      obtenerValorFiltroExtra={(v) => v.estado}
      accionCrear={crearMiVehiculo}
      accionEditar={editarMiVehiculo}
      accionEliminar={eliminarMiVehiculo}
    />
  );
}
