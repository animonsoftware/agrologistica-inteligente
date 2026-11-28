import { createClient } from "@/lib/supabase/server";
import { EncabezadoPagina } from "@/components/ui/EncabezadoPagina";
import { AlertaEstado } from "@/components/ui/AlertaEstado";
import { ModuloCargas, type CargaFila } from "@/components/modulos/ModuloCargas";

export default async function CargasAdminPage() {
  const supabase = await createClient();

  const [{ data: cargasRaw, error }, { data: productores }, { data: temporadas }] =
    await Promise.all([
      supabase
        .from("carga")
        .select(
          "id_carga, cantidad_kg, fecha_disponible, estado, id_productor, id_temporada, id_ruta, productor(nombre), temporada(nombre)"
        )
        .order("fecha_disponible", { ascending: false }),
      supabase.from("productor").select("id_productor, ci, nombre").eq("activo", true).order("nombre"),
      supabase.from("temporada").select("id_temporada, nombre").eq("activo", true).order("fecha_inicio", { ascending: false }),
    ]);

  const cargas: CargaFila[] = error
    ? []
    : (cargasRaw ?? []).map((c) => ({
        id_carga: c.id_carga,
        cantidad_kg: Number(c.cantidad_kg),
        fecha_disponible: c.fecha_disponible,
        estado: c.estado,
        id_productor: c.id_productor,
        id_temporada: c.id_temporada,
        id_ruta: c.id_ruta ?? null,
        productor_nombre:
          (Array.isArray(c.productor) ? c.productor[0]?.nombre : (c.productor as { nombre: string } | null)?.nombre) ?? "—",
        temporada_nombre:
          (Array.isArray(c.temporada) ? c.temporada[0]?.nombre : (c.temporada as { nombre: string } | null)?.nombre) ?? "—",
      }));

  const opcionesProd = (productores ?? []).map((p) => ({
    valor: p.id_productor,
    etiqueta: `${p.nombre} (CI ${p.ci})`,
  }));
  const opcionesTemp = (temporadas ?? []).map((t) => ({
    valor: t.id_temporada,
    etiqueta: t.nombre,
  }));

  const totalKg = cargas
    .filter((c) => c.estado === "pendiente")
    .reduce((acc, c) => acc + c.cantidad_kg, 0);

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Cargas declaradas"
        descripcion={`Cargas por productor y temporada. Pendientes: ${totalKg.toLocaleString("es-BO")} kg. Cargas asignadas o recogidas no pueden eliminarse.`}
      />
      {error ? (
        <AlertaEstado tipo="error" titulo="Error al cargar cargas" mensaje="No se pudo consultar public.carga." />
      ) : null}
      <ModuloCargas registros={cargas} productores={opcionesProd} temporadas={opcionesTemp} />
    </div>
  );
}
