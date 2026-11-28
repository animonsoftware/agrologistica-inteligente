"use client";

import { GestorCatalogo, type ColumnaModulo, type DefinicionCampo, type OpcionCampo } from "@/components/modulos/GestorCatalogo";
import { crearCentro, editarCentro, eliminarCentro } from "@/lib/actions/centros";
import type { CentroAcopio } from "@/lib/types/dominio";

type CentroFila = CentroAcopio & { comunidad_nombre: string; activo: boolean };

const COLUMNAS: ColumnaModulo<CentroFila>[] = [
  { clave: "nombre", encabezado: "Centro de acopio", renderizar: (c) => c.nombre },
  { clave: "comunidad_nombre", encabezado: "Comunidad sede", renderizar: (c) => c.comunidad_nombre },
  { clave: "direccion", encabezado: "Dirección", renderizar: (c) => c.direccion ?? "—" },
];

export function ModuloCentros({
  registros,
  comunidades,
}: {
  registros: CentroFila[];
  comunidades: OpcionCampo[];
}) {
  const campos: DefinicionCampo<CentroFila>[] = [
    { clave: "nombre", etiqueta: "Nombre del centro", tipo: "text", requerido: true },
    { clave: "id_comunidad", etiqueta: "Comunidad sede (DEPOT)", tipo: "select", requerido: true, opciones: comunidades },
    { clave: "direccion", etiqueta: "Dirección", tipo: "text", placeholder: "Opcional" },
  ];

  return (
    <GestorCatalogo
      tituloEntidad="Centros de acopio"
      registros={registros}
      columnas={COLUMNAS}
      campos={campos}
      obtenerId={(c) => c.id_centro}
      obtenerTitulo={(c) => c.nombre}
      obtenerTextoBusqueda={(c) => `${c.nombre} ${c.comunidad_nombre} ${c.direccion ?? ""}`}
      obtenerActivo={(c) => c.activo}
      accionCrear={crearCentro}
      accionEditar={editarCentro}
      accionEliminar={eliminarCentro}
    />
  );
}
