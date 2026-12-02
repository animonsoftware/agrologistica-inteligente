"use client";

import { GestorCatalogo, type ColumnaModulo, type DefinicionCampo } from "@/components/modulos/GestorCatalogo";
import { crearComunidad, editarComunidad, eliminarComunidad } from "@/lib/actions/comunidades";
import type { Comunidad } from "@/lib/types/dominio";

type ComunidadFila = Comunidad & { activo: boolean };

const COLUMNAS: ColumnaModulo<ComunidadFila>[] = [
  { clave: "id", encabezado: "ID", renderizar: (c) => c.id_comunidad },
  { clave: "nombre", encabezado: "Nombre", renderizar: (c) => c.nombre },
  {
    clave: "latitud",
    encabezado: "Latitud",
    alineacion: "derecha",
    renderizar: (c) => Number(c.latitud).toFixed(6),
  },
  {
    clave: "longitud",
    encabezado: "Longitud",
    alineacion: "derecha",
    renderizar: (c) => Number(c.longitud).toFixed(6),
  },
  { clave: "region", encabezado: "Región", renderizar: (c) => c.region ?? "—" },
  { clave: "zona", encabezado: "Zona", renderizar: (c) => c.zona ?? "—" },
];

const CAMPOS: DefinicionCampo<ComunidadFila>[] = [
  { clave: "nombre", etiqueta: "Nombre", tipo: "text", requerido: true, placeholder: "Ej: San Pedro" },
  { clave: "latitud", etiqueta: "Latitud", tipo: "number", requerido: true, step: "0.000001", min: "-90", max: "90" },
  { clave: "longitud", etiqueta: "Longitud", tipo: "number", requerido: true, step: "0.000001", min: "-180", max: "180" },
  { clave: "region", etiqueta: "Región", tipo: "text", placeholder: "Ej: Beni" },
  { clave: "zona", etiqueta: "Zona", tipo: "text", placeholder: "Ej: Riberalta" },
];

export function ModuloComunidades({ registros }: { registros: ComunidadFila[] }) {
  return (
    <GestorCatalogo
      tituloEntidad="Comunidades"
      registros={registros}
      columnas={COLUMNAS}
      campos={CAMPOS}
      obtenerId={(c) => c.id_comunidad}
      obtenerTitulo={(c) => c.nombre}
      obtenerTextoBusqueda={(c) =>
        `${c.nombre} ${c.id_comunidad} ${c.region ?? ""} ${c.zona ?? ""}`
      }
      obtenerActivo={(c) => c.activo}
      accionCrear={crearComunidad}
      accionEditar={editarComunidad}
      accionEliminar={eliminarComunidad}
    />
  );
}
