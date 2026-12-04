import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { EncabezadoPagina } from "@/components/ui/EncabezadoPagina";
import { AlertaEstado } from "@/components/ui/AlertaEstado";
import { ModuloCargas, type CargaFila } from "@/components/modulos/ModuloCargas";
import type { EstadoRuta } from "@/lib/types/dominio";
import { filtroCargasPropias } from "@/lib/supabase/filtros";

export default async function UsuarioCargasPage() {
  const perfil = await getCurrentProfile();
  if (!perfil) redirect("/login?next=/usuario/cargas");

  const supabase = await createClient();

  const idProductor = perfil.id_productor;

  // RLS filtra las filas privadas; el filtro explícito refuerza el aislamiento.
  const [
    { data: cargasRaw, error },
    { data: temporadas },
    { data: comunidades, error: errorComunidades },
  ] = await Promise.all([
    supabase
      .from("carga")
      .select(
        "id_carga, cantidad_kg, fecha_disponible, estado, id_productor, id_temporada, id_comunidad_recogida, id_ruta, observaciones, ruta(estado), productor(nombre), temporada(nombre)"
      )
      .or(filtroCargasPropias(perfil))
      .order("fecha_disponible", { ascending: false }),
    supabase
      .from("temporada")
      .select("id_temporada, nombre")
      .eq("activo", true)
      .order("fecha_inicio", { ascending: false }),
    supabase
      .from("comunidad")
      .select("id_comunidad, nombre")
      .eq("activo", true)
      .order("nombre"),
  ]);

  const productores = idProductor
    ? (
        await supabase
          .from("productor")
          .select("id_productor, ci, nombre, id_comunidad")
          .eq("id_productor", idProductor)
          .eq("activo", true)
      ).data
    : [];

  const mapaComunidades = new Map(
    (comunidades ?? []).map((c) => [c.id_comunidad, c.nombre] as const)
  );
  const comunidadPorProductor = new Map(
    (productores ?? []).map(
      (p) => [p.id_productor, p.id_comunidad] as const
    )
  );

  const cargas: CargaFila[] = error
    ? []
    : (cargasRaw ?? []).map((c) => {
        const idComunidadRecogida =
          c.id_comunidad_recogida ??
          comunidadPorProductor.get(c.id_productor) ??
          null;

        return {
          id_carga: c.id_carga,
          cantidad_kg: Number(c.cantidad_kg),
          fecha_disponible: c.fecha_disponible,
          estado: c.estado,
          id_productor: c.id_productor,
          id_temporada: c.id_temporada,
          id_comunidad_recogida: idComunidadRecogida,
          comunidad_recogida_nombre:
            idComunidadRecogida !== null
              ? (mapaComunidades.get(idComunidadRecogida) ?? "—")
              : "—",
          id_ruta: c.id_ruta ?? null,
          observaciones: c.observaciones ?? null,
          ruta_estado:
            (Array.isArray(c.ruta)
              ? c.ruta[0]?.estado
              : (c.ruta as { estado: EstadoRuta } | null)?.estado) ?? null,
          productor_nombre:
            (Array.isArray(c.productor) ? c.productor[0]?.nombre : (c.productor as { nombre: string } | null)?.nombre) ?? "—",
          temporada_nombre:
            (Array.isArray(c.temporada) ? c.temporada[0]?.nombre : (c.temporada as { nombre: string } | null)?.nombre) ?? "—",
        };
      });

  const opcionesProd = (productores ?? []).map((p) => ({
    valor: p.id_productor,
    etiqueta: p.ci ? `${p.nombre} (CI ${p.ci})` : p.nombre,
  }));
  const opcionesTemp = (temporadas ?? []).map((t) => ({
    valor: t.id_temporada,
    etiqueta: t.nombre,
  }));
  const opcionesCom = (comunidades ?? []).map((c) => ({
    valor: c.id_comunidad,
    etiqueta: c.nombre,
  }));

  const productorActivo = opcionesProd.length > 0;
  const comunidadDefinida = (productores ?? []).some(
    (p) => p.id_comunidad !== null
  );
  const puedeCrear =
    idProductor !== null &&
    productorActivo &&
    comunidadDefinida &&
    opcionesTemp.length > 0 &&
    opcionesCom.length > 0;

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Mis cargas"
        descripcion="Declara, edita o elimina cualquiera de tus cargas, y marca como recogidas las que ya entregaste. Si una carga ya está en una ruta, se quita de ella y la ruta se borra si queda vacía. Las filas están aisladas por tu sesión y RLS."
      />
      <AlertaEstado
        tipo="info"
        titulo="Tus cargas, bajo tu control"
        mensaje="Puedes eliminar cargas pendientes, asignadas o recogidas con el botón de papelera. Al borrar la última carga de una ruta, la ruta vacía también se elimina."
      />
      {error ? (
        <AlertaEstado tipo="error" titulo="Error al cargar tus cargas" mensaje="No se pudieron consultar tus registros." />
      ) : null}
      {errorComunidades ? (
        <AlertaEstado
          tipo="error"
          titulo="Error al cargar las comunidades"
          mensaje="No se pudo consultar el listado de lugares de recogida disponibles."
        />
      ) : null}
      {idProductor === null ? (
        <AlertaEstado
          tipo="advertencia"
          titulo="Perfil sin productor vinculado"
          mensaje="Tu cuenta aún no tiene un productor asignado. Cierra sesión y vuelve a entrar para generarlo automáticamente; si persiste, contacta al administrador."
        />
      ) : null}
      {idProductor !== null && !productorActivo ? (
        <AlertaEstado
          tipo="advertencia"
          titulo="Productor vinculado inactivo"
          mensaje="El productor asociado a tu cuenta está inactivo. Contacta al administrador para revisar tu registro antes de declarar nuevas cargas."
        />
      ) : null}
      {idProductor !== null && productorActivo && !comunidadDefinida ? (
        <AlertaEstado
          tipo="advertencia"
          titulo="Perfil de productor incompleto"
          mensaje="Completa tu CI y tu comunidad en /usuario/perfil antes de declarar cargas. El optimizador necesita la comunidad para calcular la ruta."
        />
      ) : null}
      {opcionesTemp.length === 0 ? (
        <AlertaEstado
          tipo="advertencia"
          titulo="Sin temporada activa"
          mensaje="No hay una temporada de zafra activa. Solicita al administrador que registre y active una temporada."
        />
      ) : null}
      <ModuloCargas
        registros={cargas}
        productores={opcionesProd}
        temporadas={opcionesTemp}
        comunidades={opcionesCom}
        idProductorFijo={idProductor ?? undefined}
        puedeCrear={puedeCrear}
      />
    </div>
  );
}
