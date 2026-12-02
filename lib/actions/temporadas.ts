"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { esquemaTemporada } from "@/lib/validations/modulos";
import type { EstadoAccion } from "./comunidades";

export async function crearTemporada(
  _estado: EstadoAccion,
  datos: FormData
): Promise<EstadoAccion> {
  const auth = await requireRole("administrador");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };

  const parsed = esquemaTemporada.safeParse({
    nombre: datos.get("nombre"),
    fecha_inicio: datos.get("fecha_inicio"),
    fecha_fin: datos.get("fecha_fin"),
    activo: true,
  });
  if (!parsed.success) {
    return { ok: false, mensaje: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }

  const supabase = await createClient();
  let idAnterior: number | null = null;
  if (parsed.data.activo) {
    const { data: anterior } = await supabase
      .from("temporada")
      .select("id_temporada")
      .eq("activo", true)
      .maybeSingle();
    idAnterior = anterior?.id_temporada ?? null;

    const { error: errorDesactivar } = await supabase
      .from("temporada")
      .update({ activo: false })
      .eq("activo", true);
    if (errorDesactivar) {
      return {
        ok: false,
        mensaje: "No se pudo desactivar la temporada anterior: " + errorDesactivar.message,
      };
    }
  }

  const { error } = await supabase.from("temporada").insert(parsed.data);
  if (error) {
    if (idAnterior !== null) {
      await supabase
        .from("temporada")
        .update({ activo: true })
        .eq("id_temporada", idAnterior);
    }
    return { ok: false, mensaje: "Error al guardar temporada: " + error.message };
  }

  revalidatePath("/admin/temporadas");
  return { ok: true, mensaje: "Temporada creada correctamente." };
}

export async function editarTemporada(
  id: number,
  _estado: EstadoAccion,
  datos: FormData
): Promise<EstadoAccion> {
  const auth = await requireRole("administrador");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };

  const parsed = esquemaTemporada.safeParse({
    nombre: datos.get("nombre"),
    fecha_inicio: datos.get("fecha_inicio"),
    fecha_fin: datos.get("fecha_fin"),
    activo: datos.get("activo") !== "false",
  });
  if (!parsed.success) {
    return { ok: false, mensaje: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }

  const supabase = await createClient();
  let idAnterior: number | null = null;
  if (parsed.data.activo) {
    const { data: anterior } = await supabase
      .from("temporada")
      .select("id_temporada")
      .eq("activo", true)
      .neq("id_temporada", id)
      .maybeSingle();
    idAnterior = anterior?.id_temporada ?? null;

    const { error: errorDesactivar } = await supabase
      .from("temporada")
      .update({ activo: false })
      .eq("activo", true)
      .neq("id_temporada", id);
    if (errorDesactivar) {
      return {
        ok: false,
        mensaje: "No se pudo desactivar la temporada anterior: " + errorDesactivar.message,
      };
    }
  }

  const { error } = await supabase
    .from("temporada")
    .update(parsed.data)
    .eq("id_temporada", id);
  if (error) {
    if (idAnterior !== null) {
      await supabase
        .from("temporada")
        .update({ activo: true })
        .eq("id_temporada", idAnterior);
    }
    return { ok: false, mensaje: "Error al actualizar temporada: " + error.message };
  }

  revalidatePath("/admin/temporadas");
  return { ok: true, mensaje: "Temporada actualizada correctamente." };
}

export async function eliminarTemporada(id: number): Promise<EstadoAccion> {
  const auth = await requireRole("administrador");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };

  const supabase = await createClient();
  const [{ count: cCargas }, { count: cPlanes }] = await Promise.all([
    supabase.from("carga").select("*", { count: "exact", head: true }).eq("id_temporada", id),
    supabase.from("plan_optimizacion").select("*", { count: "exact", head: true }).eq("id_temporada", id),
  ]);

  if ((cCargas ?? 0) > 0 || (cPlanes ?? 0) > 0) {
    const { error } = await supabase
      .from("temporada")
      .update({ activo: false })
      .eq("id_temporada", id);
    if (error) return { ok: false, mensaje: "No se pudo desactivar: " + error.message };

    revalidatePath("/admin/temporadas");
    return {
      ok: true,
      mensaje:
        "La temporada tiene cargas o planes históricos asociados. Se aplicó baja lógica (inactiva).",
    };
  }

  const { error } = await supabase.from("temporada").delete().eq("id_temporada", id);
  if (error) return { ok: false, mensaje: "Error al eliminar: " + error.message };

  revalidatePath("/admin/temporadas");
  return { ok: true, mensaje: "Temporada eliminada." };
}
