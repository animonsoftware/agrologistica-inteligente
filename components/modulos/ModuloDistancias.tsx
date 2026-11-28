"use client";

import { GestorCatalogo, type ColumnaModulo, type DefinicionCampo, type OpcionCampo } from "@/components/modulos/GestorCatalogo";
import { crearDistancia, editarDistancia, eliminarDistancia } from "@/lib/actions/distancias";
import type { Distancia } from "@/lib/types/dominio";

type DistanciaFila = Distancia & {
  nombre_origen: string;
  nombre_destino: string;
  fuente?: string;
  actualizado_en?: string;
};

const COLUMNAS: ColumnaModulo<DistanciaFila>[] = [
  { clave: "nombre_origen", encabezado: "Origen", renderizar: (d) => d.nombre_origen },
  { clave: "nombre_destino", encabezado: "Destino", renderizar: (d) => d.nombre_destino },
  {
    clave: "distancia_km",
    encabezado: "Distancia vial (km)",
    alineacion: "derecha",
    renderizar: (d) => Number(d.distancia_km).toFixed(2),
  },
  {
    clave: "tiempo_min",
    encabezado: "Tiempo (min)",
    alineacion: "derecha",
    renderizar: (d) => (d.tiempo_min !== null ? d.tiempo_min : "—"),
  },
  {
    clave: "fuente",
    encabezado: "Fuente",
    renderizar: (d) => d.fuente ?? "manual",
  },
  {
    clave: "actualizado_en",
    encabezado: "Fecha",
    renderizar: (d) =>
      d.actualizado_en ? new Date(d.actualizado_en).toLocaleDateString("es-BO") : "—",
  },
];

export function ModuloDistancias({
  registros,
  comunidades,
}: {
  registros: DistanciaFila[];
  comunidades: OpcionCampo[];
}) {
  const campos: DefinicionCampo<DistanciaFila>[] = [
    { clave: "id_origen", etiqueta: "Comunidad origen", tipo: "select", requerido: true, opciones: comunidades },
    { clave: "id_destino", etiqueta: "Comunidad destino", tipo: "select", requerido: true, opciones: comunidades },
    { clave: "distancia_km", etiqueta: "Distancia vial (km)", tipo: "number", requerido: true, step: "0.01", min: "0.01" },
    { clave: "tiempo_min", etiqueta: "Tiempo estimado (min)", tipo: "number", min: "1", placeholder: "Opcional" },
  ];

  return (
    <GestorCatalogo
      tituloEntidad="Distancias viales"
      registros={registros}
      columnas={COLUMNAS}
      campos={campos}
      obtenerId={(d) => d.id_distancia}
      obtenerTitulo={(d) => `${d.nombre_origen} → ${d.nombre_destino}`}
      obtenerTextoBusqueda={(d) => `${d.nombre_origen} ${d.nombre_destino}`}
      filtroExtraEtiqueta="Origen"
      filtroExtraOpciones={comunidades}
      obtenerValorFiltroExtra={(d) => String(d.id_origen)}
      accionCrear={crearDistancia}
      accionEditar={editarDistancia}
      accionEliminar={eliminarDistancia}
    />
  );
}
