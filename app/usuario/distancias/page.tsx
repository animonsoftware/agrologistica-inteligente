import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { EncabezadoPagina } from "@/components/ui/EncabezadoPagina";
import { AlertaEstado } from "@/components/ui/AlertaEstado";
import {
  ModuloDistanciasProductor,
  type CentroDistanciaOpcion,
  type DistanciaProductorFila,
} from "@/components/modulos/ModuloDistanciasProductor";

export default async function UsuarioDistanciasPage() {
  const perfil = await getCurrentProfile();
  if (!perfil) redirect("/login?next=/usuario/distancias");

  const supabase = await createClient();

  const [productorRes, centrosRes, comunidadesRes] = await Promise.all([
    supabase
      .from("productor")
      .select("id_productor, id_comunidad, activo")
      .eq("id_productor", perfil.id_productor ?? 0)
      .maybeSingle(),
    supabase
      .from("centro_acopio")
      .select("id_centro, nombre, id_comunidad")
      .eq("activo", true)
      .order("nombre"),
    supabase
      .from("comunidad")
      .select("id_comunidad, nombre")
      .eq("activo", true)
      .order("nombre"),
  ]);

  const productor = productorRes.data;
  const idComunidad = productor?.id_comunidad ?? null;
  const bloqueado =
    !perfil.id_productor || !productor || !productor.activo || !idComunidad;

  const mapaComunidades = new Map<number, string>(
    (comunidadesRes.data ?? []).map((c) => [c.id_comunidad, c.nombre])
  );

  const distanciasRes = idComunidad
    ? await supabase
        .from("distancia")
        .select(
          "id_distancia, id_origen, id_destino, distancia_km, tiempo_min, fuente, actualizado_en"
        )
        .or(`id_origen.eq.${idComunidad},id_destino.eq.${idComunidad}`)
        .order("actualizado_en", { ascending: false })
    : { data: [], error: null };

  const centros: CentroDistanciaOpcion[] = (centrosRes.data ?? [])
    .filter((c) => c.id_comunidad !== idComunidad)
    .map((c) => ({
      id_centro: c.id_centro,
      nombre: c.nombre,
      id_comunidad: c.id_comunidad,
      nombre_comunidad:
        mapaComunidades.get(c.id_comunidad) ?? `Comunidad #${c.id_comunidad}`,
    }));

  const registros: DistanciaProductorFila[] = (distanciasRes.data ?? []).map(
    (d) => ({
      id_distancia: d.id_distancia,
      id_origen: d.id_origen,
      id_destino: d.id_destino,
      nombre_origen:
        mapaComunidades.get(d.id_origen) ?? `Comunidad #${d.id_origen}`,
      nombre_destino:
        mapaComunidades.get(d.id_destino) ?? `Comunidad #${d.id_destino}`,
      distancia_km: Number(d.distancia_km),
      tiempo_min: d.tiempo_min ?? null,
      fuente: d.fuente ?? "manual",
      actualizado_en: d.actualizado_en ?? "",
    })
  );

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Distancias de mi comunidad"
        descripcion="Registra o edita las distancias viales manuales entre tu comunidad y los centros de acopio para habilitar la planificación de rutas."
        accion={
          <Link
            href="/usuario/optimizar"
            className="rounded-lg bg-forest px-4 py-2 text-sm font-semibold text-white hover:bg-forest-dark"
          >
            Ir a Optimizar rutas
          </Link>
        }
      />

      {bloqueado ? (
        <AlertaEstado
          tipo="advertencia"
          titulo="Completa tu perfil de productor"
          mensaje="Necesitas tener un productor activo y una comunidad asignada en Mi perfil antes de registrar distancias."
        />
      ) : null}

      {distanciasRes.error ? (
        <AlertaEstado
          tipo="error"
          titulo="No se pudieron cargar las distancias"
          mensaje={`Verifica que la migración sql/33_distancias_productor_rls.sql esté aplicada en Supabase: ${distanciasRes.error.message}`}
        />
      ) : null}

      <ModuloDistanciasProductor
        miComunidadNombre={
          idComunidad ? (mapaComunidades.get(idComunidad) ?? null) : null
        }
        centros={centros}
        registros={registros}
        bloqueado={bloqueado}
      />
    </div>
  );
}
