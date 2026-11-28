"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { esquemaDistancia } from "@/lib/validations/modulos";
import type { EstadoAccion } from "./comunidades";

export async function crearDistancia(
  _estado: EstadoAccion,
  datos: FormData
): Promise<EstadoAccion> {
  const auth = await requireRole("administrador");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };

  const parsed = esquemaDistancia.safeParse({
    id_origen: datos.get("id_origen"),
    id_destino: datos.get("id_destino"),
    distancia_km: datos.get("distancia_km"),
    tiempo_min: datos.get("tiempo_min") || null,
  });
  if (!parsed.success) {
    return { ok: false, mensaje: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("distancia").insert(parsed.data);
  if (error) return { ok: false, mensaje: "Error al guardar distancia: " + error.message };

  revalidatePath("/admin/distancias");
  return { ok: true, mensaje: "Arco de distancia registrado correctamente." };
}

export async function editarDistancia(
  id: number,
  _estado: EstadoAccion,
  datos: FormData
): Promise<EstadoAccion> {
  const auth = await requireRole("administrador");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };

  const parsed = esquemaDistancia.safeParse({
    id_origen: datos.get("id_origen"),
    id_destino: datos.get("id_destino"),
    distancia_km: datos.get("distancia_km"),
    tiempo_min: datos.get("tiempo_min") || null,
  });
  if (!parsed.success) {
    return { ok: false, mensaje: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("distancia")
    .update(parsed.data)
    .eq("id_distancia", id);
  if (error) return { ok: false, mensaje: "Error al actualizar distancia: " + error.message };

  revalidatePath("/admin/distancias");
  return { ok: true, mensaje: "Arco de distancia actualizado." };
}

export async function eliminarDistancia(id: number): Promise<EstadoAccion> {
  const auth = await requireRole("administrador");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };

  const supabase = await createClient();
  const { error } = await supabase.from("distancia").delete().eq("id_distancia", id);
  if (error) return { ok: false, mensaje: "Error al eliminar: " + error.message };

  revalidatePath("/admin/distancias");
  return { ok: true, mensaje: "Arco eliminado." };
}
