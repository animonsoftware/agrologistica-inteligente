"use client";

import { GestorCatalogo, type ColumnaModulo, type DefinicionCampo } from "@/components/modulos/GestorCatalogo";
import { crearTemporada, editarTemporada, eliminarTemporada } from "@/lib/actions/temporadas";
import type { Temporada } from "@/lib/types/dominio";

type TemporadaFila = Temporada & { activo: boolean };

const COLUMNAS: ColumnaModulo<TemporadaFila>[] = [
  { clave: "id", encabezado: "ID", renderizar: (t) => t.id_temporada },
  { clave: "nombre", encabezado: "Temporada", renderizar: (t) => t.nombre },
  { clave: "fecha_inicio", encabezado: "Inicio", renderizar: (t) => t.fecha_inicio },
  { clave: "fecha_fin", encabezado: "Fin", renderizar: (t) => t.fecha_fin },
];

const CAMPOS: DefinicionCampo<TemporadaFila>[] = [
  { clave: "nombre", etiqueta: "Nombre", tipo: "text", requerido: true, placeholder: "Ej: Zafra 2026" },
  { clave: "fecha_inicio", etiqueta: "Fecha de inicio", tipo: "date", requerido: true },
  { clave: "fecha_fin", etiqueta: "Fecha de fin", tipo: "date", requerido: true },
];

export function ModuloTemporadas({ registros }: { registros: TemporadaFila[] }) {
  return (
    <GestorCatalogo
      tituloEntidad="Temporadas"
      registros={registros}
      columnas={COLUMNAS}
      campos={CAMPOS}
      obtenerId={(t) => t.id_temporada}
      obtenerTitulo={(t) => t.nombre}
      obtenerTextoBusqueda={(t) => `${t.nombre} ${t.fecha_inicio} ${t.fecha_fin}`}
      obtenerActivo={(t) => t.activo}
      accionCrear={crearTemporada}
      accionEditar={editarTemporada}
      accionEliminar={eliminarTemporada}
    />
  );
}
