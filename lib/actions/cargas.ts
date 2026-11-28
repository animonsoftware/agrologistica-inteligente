"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser, requireRole } from "@/lib/auth";
import { esquemaCarga } from "@/lib/validations/modulos";
import type { EstadoAccion } from "./comunidades";

/** Acción para usuario o admin: declara una carga en estado pendiente. */
export async function declararCarga(
  _estado: EstadoAccion,
  datos: FormData
): Promise<EstadoAccion> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, mensaje: "No autenticado." };

  const parsed = esquemaCarga.safeParse({
    id_productor: datos.get("id_productor"),
    id_temporada: datos.get("id_temporada"),
    cantidad_kg: datos.get("cantidad_kg"),
    fecha_disponible: datos.get("fecha_disponible"),
  });

  if (!parsed.success) {
    return { ok: false, mensaje: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("carga").insert({
    ...parsed.data,
    estado: "pendiente",
    owner_id: user.id,
  });

  if (error) return { ok: false, mensaje: "Error al declarar carga: " + error.message };

  revalidatePath("/usuario/cargas");
  revalidatePath("/admin/cargas");
  return { ok: true, mensaje: "Carga declarada correctamente." };
}

export async function crearCarga(
  estado: EstadoAccion,
  datos: FormData
): Promise<EstadoAccion> {
  return declararCarga(estado, datos);
}

/**
 * Permite al dueño editar su propia carga únicamente mientras esté pendiente.
 * La sesión del usuario y RLS restringen el acceso a owner_id = auth.uid().
 */
export async function editarCargaPropia(
  id: number,
  _estado: EstadoAccion,
  datos: FormData
): Promise<EstadoAccion> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, mensaje: "No autenticado." };

  const parsed = esquemaCarga.safeParse({
    id_productor: datos.get("id_productor"),
    id_temporada: datos.get("id_temporada"),
    cantidad_kg: datos.get("cantidad_kg"),
    fecha_disponible: datos.get("fecha_disponible"),
  });
  if (!parsed.success) {
    return { ok: false, mensaje: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }

  const supabase = await createClient();
  const { data: existente } = await supabase
    .from("carga")
    .select("id_carga, owner_id, estado")
    .eq("id_carga", id)
    .maybeSingle();

  if (!existente) {
    return { ok: false, mensaje: "Carga no encontrada o sin acceso." };
  }
  if (existente.owner_id !== user.id) {
    return { ok: false, mensaje: "No puedes modificar cargas de otro productor." };
  }
  if (existente.estado !== "pendiente") {
    return {
      ok: false,
      mensaje: "No se puede editar una carga que ya fue asignada o recogida.",
    };
  }

  const { error } = await supabase
    .from("carga")
    .update({
      cantidad_kg: parsed.data.cantidad_kg,
      fecha_disponible: parsed.data.fecha_disponible,
      id_temporada: parsed.data.id_temporada,
    })
    .eq("id_carga", id)
    .eq("owner_id", user.id)
    .eq("estado", "pendiente");

  if (error) return { ok: false, mensaje: "Error al actualizar carga: " + error.message };

  revalidatePath("/usuario/cargas");
  revalidatePath("/admin/cargas");
  return { ok: true, mensaje: "Carga actualizada correctamente." };
}

/** Acción para admin: actualiza estado de cualquier carga. */
export async function actualizarEstadoCarga(
  id: number,
  estado: "pendiente" | "asignada" | "recogida"
): Promise<EstadoAccion> {
  const auth = await requireRole("administrador");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("carga")
    .update({ estado })
    .eq("id_carga", id);

  if (error) return { ok: false, mensaje: "Error: " + error.message };
  revalidatePath("/admin/cargas");
  revalidatePath("/usuario/cargas");
  return { ok: true, mensaje: "Estado actualizado." };
}

/**
 * Elimina únicamente cargas en estado pendiente.
 * Cargas asignadas o recogidas forman parte del historial de rutas y no pueden borrarse.
 */
export async function eliminarCargaPropia(id: number): Promise<EstadoAccion> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, mensaje: "No autenticado." };

  const supabase = await createClient();
  const { data: existente } = await supabase
    .from("carga")
    .select("id_carga, owner_id, estado")
    .eq("id_carga", id)
    .maybeSingle();

  if (!existente) {
    return { ok: false, mensaje: "Carga no encontrada." };
  }
  if (existente.owner_id !== user.id) {
    return { ok: false, mensaje: "No puedes eliminar cargas de otro productor." };
  }
  if (existente.estado !== "pendiente") {
    return {
      ok: false,
      mensaje:
        "No se permite borrar cargas asignadas o recogidas porque pertenecen al historial de rutas.",
    };
  }

  const { error } = await supabase
    .from("carga")
    .delete()
    .eq("id_carga", id)
    .eq("owner_id", user.id)
    .eq("estado", "pendiente");

  if (error) return { ok: false, mensaje: "Error al eliminar: " + error.message };
  revalidatePath("/usuario/cargas");
  revalidatePath("/admin/cargas");
  return { ok: true, mensaje: "Carga pendiente eliminada." };
}
