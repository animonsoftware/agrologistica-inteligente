import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { EncabezadoPagina } from "@/components/ui/EncabezadoPagina";
import { AlertaEstado } from "@/components/ui/AlertaEstado";
import { ModuloCentros } from "@/components/modulos/ModuloCentros";

export default async function UsuarioCentrosPage() {
  const perfil = await getCurrentProfile();
  if (!perfil) redirect("/login?next=/usuario/centros");

  const supabase = await createClient();
  const [{ data, error }, { data: comunidades }] = await Promise.all([
    supabase
      .from("centro_acopio")
      .select("id_centro, nombre, direccion, id_comunidad, activo, comunidad(nombre)")
      .order("nombre"),
    supabase
      .from("comunidad")
      .select("id_comunidad, nombre")
      .eq("activo", true)
      .order("nombre"),
  ]);

  const centros = error
    ? []
    : (data ?? []).map((c) => ({
        id_centro: c.id_centro,
        nombre: c.nombre,
        direccion: c.direccion ?? null,
        id_comunidad: c.id_comunidad,
        activo: c.activo ?? true,
        comunidad_nombre:
          (Array.isArray(c.comunidad)
            ? c.comunidad[0]?.nombre
            : (c.comunidad as { nombre: string } | null)?.nombre) ?? "—",
      }));

  const opcionesComunidades = (comunidades ?? []).map((c) => ({
    valor: c.id_comunidad,
    etiqueta: c.nombre,
  }));

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Centros de acopio"
        descripcion="Registra centros de acopio (nodos DEPOT) para tus rutas y consulta los centros disponibles. Puedes editar o dar de baja los centros que registres."
      />
      {error ? (
        <AlertaEstado
          tipo="error"
          titulo="Error al cargar centros"
          mensaje="No se pudo consultar public.centro_acopio."
        />
      ) : null}
      <ModuloCentros registros={centros} comunidades={opcionesComunidades} />
    </div>
  );
}
