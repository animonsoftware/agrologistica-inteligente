"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { esquemaCentroAcopio } from "@/lib/validations/modulos";
import type { EstadoAccion } from "./comunidades";

export async function crearCentro(
  _estado: EstadoAccion,
  datos: FormData
): Promise<EstadoAccion> {
  const auth = await requireRole("administrador");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };

  const parsed = esquemaCentroAcopio.safeParse({
    nombre: datos.get("nombre"),
    direccion: datos.get("direccion") || null,
    id_comunidad: datos.get("id_comunidad"),
    activo: true,
  });
  if (!parsed.success) {
    return { ok: false, mensaje: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("centro_acopio").insert(parsed.data);
  if (error) return { ok: false, mensaje: "Error al guardar centro: " + error.message };

  revalidatePath("/admin/centros");
  return { ok: true, mensaje: "Centro de acopio registrado correctamente." };
}

export async function editarCentro(
  id: number,
  _estado: EstadoAccion,
  datos: FormData
): Promise<EstadoAccion> {
  const auth = await requireRole("administrador");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };

  const parsed = esquemaCentroAcopio.safeParse({
    nombre: datos.get("nombre"),
    direccion: datos.get("direccion") || null,
    id_comunidad: datos.get("id_comunidad"),
    activo: datos.get("activo") !== "false",
  });
  if (!parsed.success) {
    return { ok: false, mensaje: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("centro_acopio")
    .update(parsed.data)
    .eq("id_centro", id);
  if (error) return { ok: false, mensaje: "Error al actualizar centro: " + error.message };

  revalidatePath("/admin/centros");
  return { ok: true, mensaje: "Centro de acopio actualizado correctamente." };
}

export async function eliminarCentro(id: number): Promise<EstadoAccion> {
  const auth = await requireRole("administrador");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };

  const supabase = await createClient();
  const [{ count: cRutas }, { count: cDistCentro }, { count: cPlanes }] = await Promise.all([
    supabase.from("ruta").select("*", { count: "exact", head: true }).eq("id_centro", id),
    supabase.from("distancia_centro").select("*", { count: "exact", head: true }).eq("id_centro", id),
    supabase.from("plan_optimizacion").select("*", { count: "exact", head: true }).eq("id_centro", id),
  ]);

  if ((cRutas ?? 0) > 0 || (cDistCentro ?? 0) > 0 || (cPlanes ?? 0) > 0) {
    const { error } = await supabase
      .from("centro_acopio")
      .update({ activo: false })
      .eq("id_centro", id);
    if (error) return { ok: false, mensaje: "No se pudo desactivar: " + error.message };

    revalidatePath("/admin/centros");
    return {
      ok: true,
      mensaje: "El centro tiene rutas o planes asociados. Se aplicó baja lógica (inactivo).",
    };
  }

  const { error } = await supabase.from("centro_acopio").delete().eq("id_centro", id);
  if (error) return { ok: false, mensaje: "Error al eliminar: " + error.message };

  revalidatePath("/admin/centros");
  return { ok: true, mensaje: "Centro de acopio eliminado." };
}
