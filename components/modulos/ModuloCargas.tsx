"use client";

import { GestorCatalogo, type ColumnaModulo, type DefinicionCampo, type OpcionCampo } from "@/components/modulos/GestorCatalogo";
import { declararCarga, editarCargaPropia, eliminarCargaPropia } from "@/lib/actions/cargas";
import type { Carga } from "@/lib/types/dominio";

export type CargaFila = Carga & {
  productor_nombre: string;
  temporada_nombre: string;
};

const COLUMNAS: ColumnaModulo<CargaFila>[] = [
  { clave: "productor_nombre", encabezado: "Productor", renderizar: (c) => c.productor_nombre },
  { clave: "temporada_nombre", encabezado: "Temporada", renderizar: (c) => c.temporada_nombre },
  {
    clave: "cantidad_kg",
    encabezado: "Cantidad (kg)",
    alineacion: "derecha",
    renderizar: (c) => Number(c.cantidad_kg).toLocaleString("es-BO"),
  },
  { clave: "fecha_disponible", encabezado: "Disponible desde", renderizar: (c) => c.fecha_disponible },
  { clave: "estado", encabezado: "Estado", renderizar: (c) => c.estado },
];

export function ModuloCargas({
  registros,
  productores,
  temporadas,
  idProductorFijo,
}: {
  registros: CargaFila[];
  productores: OpcionCampo[];
  temporadas: OpcionCampo[];
  idProductorFijo?: number;
}) {
  const campos: DefinicionCampo<CargaFila>[] = [
    ...(idProductorFijo
      ? [
          {
            clave: "id_productor",
            etiqueta: "Productor asignado",
            tipo: "select" as const,
            requerido: true,
            opciones: productores.filter((p) => Number(p.valor) === idProductorFijo),
          },
        ]
      : [
          {
            clave: "id_productor",
            etiqueta: "Productor",
            tipo: "select" as const,
            requerido: true,
            opciones: productores,
          },
        ]),
    {
      clave: "id_temporada",
      etiqueta: "Temporada",
      tipo: "select",
      requerido: true,
      opciones: temporadas,
    },
    {
      clave: "cantidad_kg",
      etiqueta: "Cantidad (kg)",
      tipo: "number",
      requerido: true,
      step: "0.01",
      min: "0.01",
    },
    {
      clave: "fecha_disponible",
      etiqueta: "Fecha disponible",
      tipo: "date",
      requerido: true,
    },
  ];

  return (
    <GestorCatalogo
      tituloEntidad="Cargas"
      registros={registros}
      columnas={COLUMNAS}
      campos={campos}
      obtenerId={(c) => c.id_carga}
      obtenerTitulo={(c) => `Carga #${c.id_carga} — ${c.productor_nombre}`}
      obtenerTextoBusqueda={(c) => `${c.productor_nombre} ${c.temporada_nombre} ${c.estado} ${c.fecha_disponible}`}
      filtroExtraEtiqueta="Estado"
      filtroExtraOpciones={[
        { valor: "pendiente", etiqueta: "Pendiente" },
        { valor: "asignada", etiqueta: "Asignada" },
        { valor: "recogida", etiqueta: "Recogida" },
      ]}
      obtenerValorFiltroExtra={(c) => c.estado}
      puedeEditar={(c) => c.estado === "pendiente"}
      puedeEliminar={(c) => c.estado === "pendiente"}
      accionCrear={declararCarga}
      accionEditar={editarCargaPropia}
      accionEliminar={eliminarCargaPropia}
    />
  );
}
