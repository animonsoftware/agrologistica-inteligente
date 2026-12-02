"use client";

import { GestorCatalogo, type ColumnaModulo, type DefinicionCampo } from "@/components/modulos/GestorCatalogo";
import { crearVehiculo, editarVehiculo, eliminarVehiculo } from "@/lib/actions/vehiculos";
import type { Vehiculo } from "@/lib/types/dominio";

type VehiculoFila = Vehiculo & {
  tipo_combustible: "diesel" | "gasolina" | "gnv" | "electrico";
  consumo_litros_100km: number;
  activo: boolean;
  owner_id: string | null;
};

const COLUMNAS: ColumnaModulo<VehiculoFila>[] = [
  { clave: "placa", encabezado: "Característica / placa", renderizar: (v) => v.placa },
  {
    clave: "capacidad_kg",
    encabezado: "Capacidad (kg)",
    alineacion: "derecha",
    renderizar: (v) => Number(v.capacidad_kg).toLocaleString("es-BO"),
  },
  { clave: "tipo_combustible", encabezado: "Combustible", renderizar: (v) => v.tipo_combustible },
  {
    clave: "consumo_litros_100km",
    encabezado: "Consumo (L/100km)",
    alineacion: "derecha",
    renderizar: (v) => Number(v.consumo_litros_100km).toFixed(2),
  },
  {
    clave: "costo_por_km",
    encabezado: "Tarifa ref. (Bs/km)",
    alineacion: "derecha",
    renderizar: (v) => Number(v.costo_por_km).toFixed(2),
  },
  { clave: "estado", encabezado: "Operación", renderizar: (v) => v.estado },
  {
    clave: "owner_id",
    encabezado: "Titular",
    renderizar: (v) => (v.owner_id ? "Productor" : "Flota base"),
  },
];

const CAMPOS: DefinicionCampo<VehiculoFila>[] = [
  { clave: "placa", etiqueta: "Característica o placa", tipo: "text", requerido: true, placeholder: "Ej: 4582-BND, camioneta blanca" },
  { clave: "capacidad_kg", etiqueta: "Capacidad (kg)", tipo: "number", requerido: true, step: "0.01", min: "1" },
  { clave: "costo_por_km", etiqueta: "Costo referencial (Bs/km)", tipo: "number", requerido: true, step: "0.01", min: "0.01" },
  {
    clave: "estado",
    etiqueta: "Estado operativo",
    tipo: "select",
    requerido: true,
    opciones: [
      { valor: "disponible", etiqueta: "Disponible" },
      { valor: "en_ruta", etiqueta: "En ruta" },
      { valor: "mantenimiento", etiqueta: "Mantenimiento" },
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
  { clave: "consumo_litros_100km", etiqueta: "Consumo (L/100km)", tipo: "number", requerido: true, step: "0.01", min: "0.01" },
];

export function ModuloVehiculos({ registros }: { registros: VehiculoFila[] }) {
  return (
    <GestorCatalogo
      tituloEntidad="Vehículos"
      registros={registros}
      columnas={COLUMNAS}
      campos={CAMPOS}
      obtenerId={(v) => v.id_vehiculo}
      obtenerTitulo={(v) => v.placa}
      obtenerTextoBusqueda={(v) => `${v.placa} ${v.tipo_combustible} ${v.estado}`}
      obtenerActivo={(v) => v.activo}
      filtroExtraEtiqueta="Operación"
      filtroExtraOpciones={[
        { valor: "disponible", etiqueta: "Disponible" },
        { valor: "en_ruta", etiqueta: "En ruta" },
        { valor: "mantenimiento", etiqueta: "Mantenimiento" },
      ]}
      obtenerValorFiltroExtra={(v) => v.estado}
      puedeEditar={(v) => v.owner_id === null}
      puedeEliminar={(v) => v.owner_id === null}
      accionCrear={crearVehiculo}
      accionEditar={editarVehiculo}
      accionEliminar={eliminarVehiculo}
    />
  );
}
