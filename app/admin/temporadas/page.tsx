import { createClient } from "@/lib/supabase/server";
import { EncabezadoPagina } from "@/components/ui/EncabezadoPagina";
import { AlertaEstado } from "@/components/ui/AlertaEstado";
import { ModuloTemporadas } from "@/components/modulos/ModuloTemporadas";

export default async function TemporadasPage() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("temporada")
    .select("id_temporada, nombre, fecha_inicio, fecha_fin, activo")
    .order("fecha_inicio", { ascending: false });

  const registros = error
    ? []
    : (data ?? []).map((t) => ({
        id_temporada: t.id_temporada,
        nombre: t.nombre,
        fecha_inicio: t.fecha_inicio,
        fecha_fin: t.fecha_fin,
        activo: t.activo ?? true,
      }));

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Temporadas de zafra"
        descripcion="Períodos de recolección. La fecha de fin debe ser estrictamente posterior a la fecha de inicio."
      />
      {error ? (
        <AlertaEstado tipo="error" titulo="Error al cargar temporadas" mensaje="No se pudo consultar public.temporada." />
      ) : null}
      <ModuloTemporadas registros={registros} />
    </div>
  );
}
