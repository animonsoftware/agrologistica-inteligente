import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { EncabezadoPagina } from "@/components/ui/EncabezadoPagina";
import { AlertaEstado } from "@/components/ui/AlertaEstado";
import { TablaDatos, type ColumnaTabla } from "@/components/ui/TablaDatos";
import { filtroCargasPropias } from "@/lib/supabase/filtros";

type FilaHistorial = {
  id_carga: number;
  fecha_disponible: string;
  cantidad_kg: number;
  estado: string;
  id_ruta: number | null;
  temporada_nombre: string;
  observaciones: string | null;
};

const COLUMNAS: ColumnaTabla<FilaHistorial>[] = [
  {
    clave: "fecha",
    encabezado: "Fecha disponible",
    renderizar: (c) => c.fecha_disponible,
  },
  {
    clave: "kg",
    encabezado: "Cantidad",
    alineacion: "derecha",
    renderizar: (c) => `${c.cantidad_kg.toLocaleString("es-BO")} kg`,
  },
  {
    clave: "temporada",
    encabezado: "Temporada",
    renderizar: (c) => c.temporada_nombre,
  },
  {
    clave: "estado",
    encabezado: "Estado",
    renderizar: (c) => (
      <span
        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
          c.estado === "recogida"
            ? "bg-emerald-100 text-emerald-900"
            : c.estado === "asignada"
              ? "bg-blue-100 text-blue-900"
              : "bg-amber-100 text-amber-900"
        }`}
      >
        {c.estado.toUpperCase()}
      </span>
    ),
  },
  {
    clave: "ruta",
    encabezado: "Ruta",
    renderizar: (c) => (c.id_ruta ? `#${c.id_ruta}` : "Sin asignar"),
  },
  {
    clave: "observaciones",
    encabezado: "Observaciones",
    renderizar: (c) => c.observaciones ?? "—",
  },
];

export default async function HistorialPage() {
  const perfil = await getCurrentProfile();
  if (!perfil) redirect("/login?next=/usuario/historial");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("carga")
    .select(
      "id_carga, fecha_disponible, cantidad_kg, estado, id_ruta, observaciones, temporada(nombre)"
    )
    .or(filtroCargasPropias(perfil))
    .order("fecha_disponible", { ascending: false });

  const filas: FilaHistorial[] = error
    ? []
    : (data ?? []).map((c) => {
        const temporada = Array.isArray(c.temporada)
          ? c.temporada[0]
          : c.temporada;
        return {
          id_carga: c.id_carga,
          fecha_disponible: c.fecha_disponible,
          cantidad_kg: Number(c.cantidad_kg),
          estado: c.estado,
          id_ruta: c.id_ruta ?? null,
          temporada_nombre: temporada?.nombre ?? "—",
          observaciones: c.observaciones ?? null,
        };
      });

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Historial de recolección"
        descripcion="Todas tus declaraciones de castaña con su estado de asignación y la ruta asociada, ordenadas por fecha."
      />

      {error ? (
        <AlertaEstado
          tipo="error"
          titulo="Error al cargar tu historial"
          mensaje="No se pudieron consultar tus cargas. Verifica la sesión y las migraciones."
        />
      ) : null}

      {perfil.id_productor === null ? (
        <AlertaEstado
          tipo="advertencia"
          titulo="Perfil sin productor vinculado"
          mensaje="Los registros mostrados pertenecen únicamente a tu cuenta. Si esperabas ver cargas de un productor, solicita la vinculación al administrador."
        />
      ) : null}

      <TablaDatos
        columnas={COLUMNAS}
        datos={filas}
        claveFila={(c) => c.id_carga}
        tituloVacio="Sin historial de cargas"
        mensajeVacio="Declara tu primera carga para comenzar el historial de recolección."
      />
    </div>
  );
}
