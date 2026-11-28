"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { esquemaProductor } from "@/lib/validations/modulos";
import type { EstadoAccion } from "./comunidades";

export async function crearProductor(
  _estado: EstadoAccion,
  datos: FormData
): Promise<EstadoAccion> {
  const auth = await requireRole("administrador");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };

  const parsed = esquemaProductor.safeParse({
    ci: datos.get("ci"),
    nombre: datos.get("nombre"),
    telefono: datos.get("telefono") || null,
    id_comunidad: datos.get("id_comunidad"),
    activo: true,
  });
  if (!parsed.success) {
    return { ok: false, mensaje: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("productor").insert(parsed.data);
  if (error) return { ok: false, mensaje: "Error al guardar productor: " + error.message };

  revalidatePath("/admin/productores");
  return { ok: true, mensaje: "Productor registrado correctamente." };
}

export async function editarProductor(
  id: number,
  _estado: EstadoAccion,
  datos: FormData
): Promise<EstadoAccion> {
  const auth = await requireRole("administrador");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };

  const parsed = esquemaProductor.safeParse({
    ci: datos.get("ci"),
    nombre: datos.get("nombre"),
    telefono: datos.get("telefono") || null,
    id_comunidad: datos.get("id_comunidad"),
    activo: datos.get("activo") !== "false",
  });
  if (!parsed.success) {
    return { ok: false, mensaje: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("productor")
    .update(parsed.data)
    .eq("id_productor", id);
  if (error) return { ok: false, mensaje: "Error al actualizar productor: " + error.message };

  revalidatePath("/admin/productores");
  return { ok: true, mensaje: "Productor actualizado correctamente." };
}

export async function eliminarProductor(id: number): Promise<EstadoAccion> {
  const auth = await requireRole("administrador");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };

  const supabase = await createClient();
  const [{ count: cCargas }, { count: cPerfiles }] = await Promise.all([
    supabase.from("carga").select("*", { count: "exact", head: true }).eq("id_productor", id),
    supabase.from("perfiles").select("*", { count: "exact", head: true }).eq("id_productor", id),
  ]);

  if ((cCargas ?? 0) > 0 || (cPerfiles ?? 0) > 0) {
    const { error } = await supabase
      .from("productor")
      .update({ activo: false })
      .eq("id_productor", id);
    if (error) return { ok: false, mensaje: "No se pudo desactivar: " + error.message };

    revalidatePath("/admin/productores");
    return {
      ok: true,
      mensaje:
        "El productor tiene cargas históricas o cuenta vinculada. Se aplicó baja lógica (inactivo).",
    };
  }

  const { error } = await supabase.from("productor").delete().eq("id_productor", id);
  if (error) return { ok: false, mensaje: "Error al eliminar: " + error.message };

  revalidatePath("/admin/productores");
  return { ok: true, mensaje: "Productor eliminado." };
}
