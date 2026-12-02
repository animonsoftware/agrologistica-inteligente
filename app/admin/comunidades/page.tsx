import { createClient } from "@/lib/supabase/server";
import { EncabezadoPagina } from "@/components/ui/EncabezadoPagina";
import { AlertaEstado } from "@/components/ui/AlertaEstado";
import { ModuloComunidades } from "@/components/modulos/ModuloComunidades";

export default async function ComunidadesPage() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("comunidad")
    .select("id_comunidad, nombre, latitud, longitud, region, zona, activo")
    .order("nombre");

  const registros = (data ?? []).map((c) => ({
    id_comunidad: c.id_comunidad,
    nombre: c.nombre,
    latitud: Number(c.latitud),
    longitud: Number(c.longitud),
    region: c.region ?? null,
    zona: c.zona ?? null,
    activo: c.activo ?? true,
  }));

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Comunidades"
        descripcion="Catálogo geográfico compartido (lectura autenticada según RLS; gestión por administrador)."
      />
      {error ? (
        <AlertaEstado
          tipo="error"
          titulo="Error al cargar comunidades"
          mensaje="Verifica la conexión con Supabase y las migraciones SQL."
        />
      ) : null}
      <ModuloComunidades registros={registros} />
    </div>
  );
}
