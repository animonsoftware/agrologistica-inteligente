import { createClient } from "@/lib/supabase/server";
import { EncabezadoPagina } from "@/components/ui/EncabezadoPagina";
import { AlertaEstado } from "@/components/ui/AlertaEstado";
import { ModuloCargas, type CargaFila } from "@/components/modulos/ModuloCargas";

export default async function CargasAdminPage() {
  const supabase = await createClient();

  const { data: cargasRaw, error } = await supabase
    .from("carga")
    .select(
      "id_carga, cantidad_kg, fecha_disponible, estado, id_productor, id_temporada, id_ruta, observaciones, productor(nombre), temporada(nombre)"
    )
    .order("fecha_disponible", { ascending: false });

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
        observaciones: c.observaciones ?? null,
        productor_nombre:
          (Array.isArray(c.productor) ? c.productor[0]?.nombre : (c.productor as { nombre: string } | null)?.nombre) ?? "—",
        temporada_nombre:
          (Array.isArray(c.temporada) ? c.temporada[0]?.nombre : (c.temporada as { nombre: string } | null)?.nombre) ?? "—",
      }));

  const totalKg = cargas
    .filter((c) => c.estado === "pendiente")
    .reduce((acc, c) => acc + c.cantidad_kg, 0);

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Cargas declaradas"
        descripcion={`Vista de planificación: cargas por productor y temporada. Pendientes: ${totalKg.toLocaleString("es-BO")} kg. Cada productor administra las suyas.`}
      />
      <AlertaEstado
        tipo="info"
        titulo="Vista de solo lectura"
        mensaje="Cada productor declara, edita y da de baja sus propias cargas. El administrador las usa para planificar rutas y no puede modificar cantidades, productor ni fechas."
      />
      {error ? (
        <AlertaEstado tipo="error" titulo="Error al cargar cargas" mensaje="No se pudo consultar public.carga." />
      ) : null}
      <ModuloCargas registros={cargas} soloLectura />
    </div>
  );
}
