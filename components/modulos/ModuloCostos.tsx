"use client";

import { GestorCatalogo, type ColumnaModulo, type DefinicionCampo } from "@/components/modulos/GestorCatalogo";
import {
  crearConfiguracionCostos,
  editarConfiguracionCostos,
  eliminarConfiguracionCostos,
} from "@/lib/actions/costos";

export interface ConfigCostosFila {
  id_config: number;
  nombre: string;
  precio_diesel_litro: number;
  precio_gasolina_litro: number;
  precio_gnv_m3: number;
  mantenimiento_base_km: number;
  costo_chofer_recorrido: number;
  costo_ayudante_recorrido: number;
  cantidad_ayudantes: number;
  activa: boolean;
}

const COLUMNAS: ColumnaModulo<ConfigCostosFila>[] = [
  { clave: "nombre", encabezado: "Configuración", renderizar: (c) => c.nombre },
  {
    clave: "precio_diesel_litro",
    encabezado: "Diésel (Bs/L)",
    alineacion: "derecha",
    renderizar: (c) => Number(c.precio_diesel_litro).toFixed(2),
  },
  {
    clave: "precio_gasolina_litro",
    encabezado: "Gasolina (Bs/L)",
    alineacion: "derecha",
    renderizar: (c) => Number(c.precio_gasolina_litro).toFixed(2),
  },
  {
    clave: "precio_gnv_m3",
    encabezado: "GNV (Bs/m³)",
    alineacion: "derecha",
    renderizar: (c) => Number(c.precio_gnv_m3).toFixed(2),
  },
  {
    clave: "mantenimiento_base_km",
    encabezado: "Mant. (Bs/km)",
    alineacion: "derecha",
    renderizar: (c) => Number(c.mantenimiento_base_km).toFixed(2),
  },
  {
    clave: "costo_chofer_recorrido",
    encabezado: "Chofer (Bs/viaje)",
    alineacion: "derecha",
    renderizar: (c) => Number(c.costo_chofer_recorrido).toFixed(2),
  },
  {
    clave: "costo_ayudante_recorrido",
    encabezado: "Ayudante (Bs/viaje)",
    alineacion: "derecha",
    renderizar: (c) => Number(c.costo_ayudante_recorrido).toFixed(2),
  },
  {
    clave: "cantidad_ayudantes",
    encabezado: "Ayudantes",
    alineacion: "centro",
    renderizar: (c) => c.cantidad_ayudantes,
  },
];

const CAMPOS: DefinicionCampo<ConfigCostosFila>[] = [
  { clave: "nombre", etiqueta: "Nombre de configuración", tipo: "text", requerido: true, placeholder: "Ej: Zafra 2026 Beni" },
  { clave: "precio_diesel_litro", etiqueta: "Diésel (Bs/litro)", tipo: "number", requerido: true, step: "0.01", min: "0" },
  { clave: "precio_gasolina_litro", etiqueta: "Gasolina (Bs/litro)", tipo: "number", requerido: true, step: "0.01", min: "0" },
  { clave: "precio_gnv_m3", etiqueta: "GNV (Bs/m³)", tipo: "number", requerido: true, step: "0.01", min: "0" },
  { clave: "mantenimiento_base_km", etiqueta: "Mantenimiento (Bs/km)", tipo: "number", requerido: true, step: "0.01", min: "0" },
  { clave: "costo_chofer_recorrido", etiqueta: "Chofer (Bs/viaje)", tipo: "number", requerido: true, step: "0.01", min: "0" },
  { clave: "costo_ayudante_recorrido", etiqueta: "Ayudante (Bs/viaje)", tipo: "number", requerido: true, step: "0.01", min: "0" },
  { clave: "cantidad_ayudantes", etiqueta: "Cantidad de ayudantes", tipo: "number", requerido: true, min: "0" },
];

export function ModuloCostos({ registros }: { registros: ConfigCostosFila[] }) {
  return (
    <GestorCatalogo
      tituloEntidad="Configuraciones de costo"
      registros={registros}
      columnas={COLUMNAS}
      campos={CAMPOS}
      obtenerId={(c) => c.id_config}
      obtenerTitulo={(c) => c.nombre}
      obtenerTextoBusqueda={(c) => c.nombre}
      obtenerActivo={(c) => c.activa}
      accionCrear={crearConfiguracionCostos}
      accionEditar={editarConfiguracionCostos}
      accionEliminar={eliminarConfiguracionCostos}
    />
  );
}
