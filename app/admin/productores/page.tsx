import { createClient } from "@/lib/supabase/server";
import { EncabezadoPagina } from "@/components/ui/EncabezadoPagina";
import { AlertaEstado } from "@/components/ui/AlertaEstado";
import { ModuloProductores } from "@/components/modulos/ModuloProductores";

export default async function ProductoresPage() {
  const supabase = await createClient();
  const [{ data: productoresRaw, error }, { data: comunidades }] = await Promise.all([
    supabase
      .from("productor")
      .select("id_productor, ci, nombre, telefono, id_comunidad, activo, comunidad(nombre)")
      .order("nombre"),
    supabase.from("comunidad").select("id_comunidad, nombre").order("nombre"),
  ]);

  const registros = error
    ? []
    : (productoresRaw ?? []).map((p) => ({
        id_productor: p.id_productor,
        ci: p.ci,
        nombre: p.nombre,
        telefono: p.telefono ?? null,
        id_comunidad: p.id_comunidad,
        activo: p.activo ?? true,
        comunidad_nombre:
          (Array.isArray(p.comunidad)
            ? p.comunidad[0]?.nombre
            : (p.comunidad as { nombre: string } | null)?.nombre) ?? "—",
      }));

  const opcionesComunidades = (comunidades ?? []).map((c) => ({
    valor: c.id_comunidad,
    etiqueta: c.nombre,
  }));

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Productores"
        descripcion="Registro de productores de castaña amazónica. Si tienen cargas históricas, la baja desactiva el registro sin borrarlo."
      />
      {error ? (
        <AlertaEstado tipo="error" titulo="Error al cargar productores" mensaje="Verifica permisos RLS o migraciones SQL." />
      ) : null}
      <ModuloProductores registros={registros} comunidades={opcionesComunidades} />
    </div>
  );
}
