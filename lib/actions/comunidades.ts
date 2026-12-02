"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { esquemaComunidad } from "@/lib/validations/modulos";

export type EstadoAccion = {
  ok: boolean;
  mensaje: string;
};

export async function crearComunidad(
  _estado: EstadoAccion,
  datos: FormData
): Promise<EstadoAccion> {
  const auth = await requireRole("administrador");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };

  const parsed = esquemaComunidad.safeParse({
    nombre: datos.get("nombre"),
    latitud: datos.get("latitud"),
    longitud: datos.get("longitud"),
    region: datos.get("region"),
    zona: datos.get("zona"),
    activo: true,
  });
  if (!parsed.success) {
    return { ok: false, mensaje: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("comunidad").insert({
    ...parsed.data,
    region: parsed.data.region?.trim() || null,
    zona: parsed.data.zona?.trim() || null,
  });
  if (error) return { ok: false, mensaje: "Error al guardar comunidad: " + error.message };

  revalidatePath("/admin/comunidades");
  return { ok: true, mensaje: "Comunidad registrada correctamente." };
}

export async function editarComunidad(
  id: number,
  _estado: EstadoAccion,
  datos: FormData
): Promise<EstadoAccion> {
  const auth = await requireRole("administrador");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };

  const parsed = esquemaComunidad.safeParse({
    nombre: datos.get("nombre"),
    latitud: datos.get("latitud"),
    longitud: datos.get("longitud"),
    region: datos.get("region"),
    zona: datos.get("zona"),
    activo: datos.get("activo") !== "false",
  });
  if (!parsed.success) {
    return { ok: false, mensaje: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("comunidad")
    .update({
      ...parsed.data,
      region: parsed.data.region?.trim() || null,
      zona: parsed.data.zona?.trim() || null,
    })
    .eq("id_comunidad", id);
  if (error) return { ok: false, mensaje: "Error al actualizar comunidad: " + error.message };

  revalidatePath("/admin/comunidades");
  return { ok: true, mensaje: "Comunidad actualizada correctamente." };
}

/**
 * Maneja la baja de una comunidad de forma segura:
 * Si tiene productores, centros, distancias o visitas asociadas, aplica baja lógica (activo = false).
 * Solo permite DELETE físico si no tiene ninguna relación histórica.
 */
export async function eliminarComunidad(id: number): Promise<EstadoAccion> {
  const auth = await requireRole("administrador");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };

  const supabase = await createClient();
  const [
    { count: cProd },
    { count: cCentros },
    { count: cVisitas },
    { count: cDistOrigen },
    { count: cDistDest },
  ] = await Promise.all([
    supabase.from("productor").select("*", { count: "exact", head: true }).eq("id_comunidad", id),
    supabase.from("centro_acopio").select("*", { count: "exact", head: true }).eq("id_comunidad", id),
    supabase.from("visita").select("*", { count: "exact", head: true }).eq("id_comunidad", id),
    supabase.from("distancia").select("*", { count: "exact", head: true }).eq("id_origen", id),
    supabase.from("distancia").select("*", { count: "exact", head: true }).eq("id_destino", id),
  ]);

  const tieneRelaciones =
    (cProd ?? 0) > 0 ||
    (cCentros ?? 0) > 0 ||
    (cVisitas ?? 0) > 0 ||
    (cDistOrigen ?? 0) > 0 ||
    (cDistDest ?? 0) > 0;

  if (tieneRelaciones) {
    const { error } = await supabase
      .from("comunidad")
      .update({ activo: false })
      .eq("id_comunidad", id);
    if (error) return { ok: false, mensaje: "No se pudo desactivar: " + error.message };

    revalidatePath("/admin/comunidades");
    return {
      ok: true,
      mensaje:
        "La comunidad tiene registros relacionados (productores, centros, distancias o visitas). Se aplicó baja lógica (inactiva) para preservar el historial.",
    };
  }

  const { error } = await supabase.from("comunidad").delete().eq("id_comunidad", id);
  if (error) return { ok: false, mensaje: "Error al eliminar: " + error.message };

  revalidatePath("/admin/comunidades");
  return { ok: true, mensaje: "Comunidad eliminada físicamente (sin historial asociado)." };
}
