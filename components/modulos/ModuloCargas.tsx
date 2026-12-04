"use client";

import { GestorCatalogo, type ColumnaModulo, type DefinicionCampo, type OpcionCampo } from "@/components/modulos/GestorCatalogo";
import { SelectorEstadoCarga } from "@/components/modulos/SelectorEstadoCarga";
import {
  declararCarga,
  editarCargaPropia,
  eliminarCargaPropia,
} from "@/lib/actions/cargas";
import type { Carga, EstadoRuta } from "@/lib/types/dominio";

export type CargaFila = Carga & {
  productor_nombre: string;
  temporada_nombre: string;
  id_comunidad_recogida: number | null;
  comunidad_recogida_nombre: string;
  observaciones?: string | null;
  ruta_estado?: EstadoRuta | null;
};

function construirColumnas(soloLectura: boolean): ColumnaModulo<CargaFila>[] {
  return [
    { clave: "productor_nombre", encabezado: "Productor", renderizar: (c) => c.productor_nombre },
    { clave: "temporada_nombre", encabezado: "Temporada", renderizar: (c) => c.temporada_nombre },
    {
      clave: "comunidad_recogida_nombre",
      encabezado: "Lugar de recogida",
      renderizar: (c) => c.comunidad_recogida_nombre,
    },
    {
      clave: "cantidad_kg",
      encabezado: "Cantidad (kg)",
      alineacion: "derecha",
      renderizar: (c) => Number(c.cantidad_kg).toLocaleString("es-BO"),
    },
    {
      clave: "estado",
      encabezado: "Estado",
      renderizar: (c) =>
        soloLectura ? (
          c.estado
        ) : (
          <SelectorEstadoCarga
            idCarga={c.id_carga}
            estado={c.estado}
            idRuta={c.id_ruta}
            rutaEstado={c.ruta_estado ?? null}
          />
        ),
    },
    { clave: "fecha_disponible", encabezado: "Disponible desde", renderizar: (c) => c.fecha_disponible },
    { clave: "observaciones", encabezado: "Observaciones", renderizar: (c) => c.observaciones ?? "—" },
  ];
}

export function ModuloCargas({
  registros,
  productores = [],
  temporadas = [],
  comunidades = [],
  idProductorFijo,
  puedeCrear = true,
  soloLectura = false,
}: {
  registros: CargaFila[];
  productores?: OpcionCampo[];
  temporadas?: OpcionCampo[];
  comunidades?: OpcionCampo[];
  idProductorFijo?: number;
  puedeCrear?: boolean;
  soloLectura?: boolean;
}) {
  const campos: DefinicionCampo<CargaFila>[] = [
    {
      clave: "id_productor",
      etiqueta: idProductorFijo ? "Productor asignado" : "Productor",
      tipo: "select",
      requerido: true,
      opciones: idProductorFijo
        ? productores.filter((p) => Number(p.valor) === idProductorFijo)
        : productores,
    },
    {
      clave: "id_temporada",
      etiqueta: "Temporada",
      tipo: "select",
      requerido: true,
      opciones: temporadas,
    },
    {
      clave: "id_comunidad_recogida",
      etiqueta: "Lugar de recogida",
      tipo: "select",
      requerido: true,
      opciones: comunidades,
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
    {
      clave: "observaciones",
      etiqueta: "Observaciones",
      tipo: "text",
      placeholder: "Opcional",
    },
  ];

  const columnas = construirColumnas(soloLectura);

  return (
    <GestorCatalogo
      tituloEntidad="Cargas"
      registros={registros}
      columnas={columnas}
      campos={campos}
      obtenerId={(c) => c.id_carga}
      obtenerTitulo={(c) => `Carga #${c.id_carga} — ${c.productor_nombre}`}
      obtenerTextoBusqueda={(c) => `${c.productor_nombre} ${c.temporada_nombre} ${c.comunidad_recogida_nombre} ${c.estado} ${c.fecha_disponible}`}
      filtroExtraEtiqueta="Estado"
      filtroExtraOpciones={[
        { valor: "pendiente", etiqueta: "Pendiente" },
        { valor: "asignada", etiqueta: "Asignada" },
        { valor: "recogida", etiqueta: "Recogida" },
      ]}
      obtenerValorFiltroExtra={(c) => c.estado}
      puedeCrear={puedeCrear && !soloLectura}
      puedeEditar={(c) => !soloLectura && c.estado === "pendiente"}
      puedeEliminar={() => !soloLectura}
      mensajeConfirmarEliminar={(c) =>
        `¿Eliminar la carga #${c.id_carga} (${Number(c.cantidad_kg).toLocaleString("es-BO")} kg)? Si está asignada a una ruta, se quitará de ella y la ruta se borrará si queda vacía.`
      }
      accionCrear={declararCarga}
      accionEditar={editarCargaPropia}
      accionEliminar={eliminarCargaPropia}
    />
  );
}
