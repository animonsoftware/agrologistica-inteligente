"use client";

import { GestorCatalogo, type ColumnaModulo, type DefinicionCampo, type OpcionCampo } from "@/components/modulos/GestorCatalogo";
import { crearProductor, editarProductor, eliminarProductor } from "@/lib/actions/productores";
import type { Productor } from "@/lib/types/dominio";

type ProductorFila = Productor & {
  comunidad_nombre: string;
  activo: boolean;
  owner_id: string | null;
};

const COLUMNAS: ColumnaModulo<ProductorFila>[] = [
  { clave: "ci", encabezado: "CI", renderizar: (p) => p.ci || "— (sin completar)" },
  { clave: "nombre", encabezado: "Nombre", renderizar: (p) => p.nombre },
  { clave: "comunidad_nombre", encabezado: "Comunidad", renderizar: (p) => p.comunidad_nombre },
  { clave: "telefono", encabezado: "Teléfono", renderizar: (p) => p.telefono ?? "—" },
  {
    clave: "owner_id",
    encabezado: "Titular",
    renderizar: (p) => (p.owner_id ? "Con cuenta" : "Sin cuenta"),
  },
];

export function ModuloProductores({
  registros,
  comunidades,
}: {
  registros: ProductorFila[];
  comunidades: OpcionCampo[];
}) {
  const campos: DefinicionCampo<ProductorFila>[] = [
    { clave: "ci", etiqueta: "Cédula de identidad (CI)", tipo: "text", requerido: true },
    { clave: "nombre", etiqueta: "Nombre completo", tipo: "text", requerido: true },
    { clave: "telefono", etiqueta: "Teléfono", tipo: "tel", placeholder: "Opcional" },
    { clave: "id_comunidad", etiqueta: "Comunidad", tipo: "select", requerido: true, opciones: comunidades },
  ];

  return (
    <GestorCatalogo
      tituloEntidad="Productores"
      registros={registros}
      columnas={COLUMNAS}
      campos={campos}
      obtenerId={(p) => p.id_productor}
      obtenerTitulo={(p) => p.nombre}
      obtenerTextoBusqueda={(p) => `${p.nombre} ${p.ci} ${p.comunidad_nombre}`}
      obtenerActivo={(p) => p.activo}
      filtroExtraEtiqueta="Comunidad"
      filtroExtraOpciones={comunidades}
      obtenerValorFiltroExtra={(p) => String(p.id_comunidad)}
      puedeEditar={() => false}
      puedeEliminar={(p) => p.owner_id === null}
      accionCrear={crearProductor}
      accionEditar={editarProductor}
      accionEliminar={eliminarProductor}
    />
  );
}
