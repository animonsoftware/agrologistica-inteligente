"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { esquemaCarga } from "@/lib/validations/modulos";
import type { EstadoAccion } from "./comunidades";

function mensajeDatos(parsed: ReturnType<typeof esquemaCarga.safeParse>): string {
  if (!parsed.success) {
    return parsed.error.issues[0]?.message ?? "Datos inválidos.";
  }
  return "";
}

/** Acción del productor: declara una carga propia en estado pendiente. */
export async function declararCarga(
  _estado: EstadoAccion,
  datos: FormData
): Promise<EstadoAccion> {
  const perfil = await getCurrentProfile();
  if (!perfil) return { ok: false, mensaje: "No autenticado." };

  if (perfil.rol === "administrador") {
    return {
      ok: false,
      mensaje:
        "Cada productor declara sus propias cargas desde su panel. El administrador no registra cargas por ellos.",
    };
  }

  const idProductor = perfil.id_productor;

  if (idProductor === null) {
    return {
      ok: false,
      mensaje:
        "Tu perfil no tiene un productor asignado. Cierra sesión y vuelve a entrar para generarlo automáticamente.",
    };
  }

  const parsed = esquemaCarga.safeParse({
    id_productor: idProductor,
    id_temporada: datos.get("id_temporada"),
    cantidad_kg: datos.get("cantidad_kg"),
    fecha_disponible: datos.get("fecha_disponible"),
    observaciones: datos.get("observaciones"),
  });

  if (!parsed.success) {
    return { ok: false, mensaje: mensajeDatos(parsed) };
  }

  const supabase = await createClient();

  const { data: productor, error: errorProductor } = await supabase
    .from("productor")
    .select("id_productor, activo, owner_id, id_comunidad")
    .eq("id_productor", parsed.data.id_productor)
    .maybeSingle();

  if (errorProductor || !productor || !productor.activo) {
    return {
      ok: false,
      mensaje: "El productor seleccionado no existe o está inactivo.",
    };
  }

  if (productor.owner_id !== perfil.id) {
    return {
      ok: false,
      mensaje: "Tu cuenta no es propietaria del productor seleccionado.",
    };
  }

  if (productor.id_comunidad === null) {
    return {
      ok: false,
      mensaje:
        "El productor no tiene comunidad asignada. Completa tu perfil (CI y comunidad) en /usuario/perfil antes de declarar cargas.",
    };
  }

  const { data: temporada, error: errorTemporada } = await supabase
    .from("temporada")
    .select("id_temporada, activo")
    .eq("id_temporada", parsed.data.id_temporada)
    .maybeSingle();

  if (errorTemporada || !temporada || !temporada.activo) {
    return {
      ok: false,
      mensaje: "La temporada seleccionada no existe o no está activa.",
    };
  }

  const { error } = await supabase.from("carga").insert({
    ...parsed.data,
    estado: "pendiente",
    owner_id: perfil.id,
  });

  if (error) {
    return {
      ok: false,
      mensaje: "No se pudo declarar la carga. Verifica el productor, la temporada y los permisos.",
    };
  }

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
  const perfil = await getCurrentProfile();
  if (!perfil) return { ok: false, mensaje: "No autenticado." };

  const idProductor = perfil.id_productor;
  if (idProductor === null) {
    return {
      ok: false,
      mensaje: "Tu perfil no está vinculado a un productor.",
    };
  }

  const parsed = esquemaCarga.safeParse({
    id_productor: idProductor,
    id_temporada: datos.get("id_temporada"),
    cantidad_kg: datos.get("cantidad_kg"),
    fecha_disponible: datos.get("fecha_disponible"),
    observaciones: datos.get("observaciones"),
  });
  if (!parsed.success) {
    return { ok: false, mensaje: mensajeDatos(parsed) };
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
  if (existente.owner_id !== perfil.id) {
    return { ok: false, mensaje: "No puedes modificar cargas de otro productor." };
  }
  if (existente.estado !== "pendiente") {
    return {
      ok: false,
      mensaje: "No se puede editar una carga que ya fue asignada o recogida.",
    };
  }

  const [{ data: productor, error: errorProductor }, { data: temporada, error: errorTemporada }] =
    await Promise.all([
      supabase
        .from("productor")
        .select("id_productor, activo, id_comunidad")
        .eq("id_productor", idProductor)
        .maybeSingle(),
      supabase
        .from("temporada")
        .select("id_temporada, activo")
        .eq("id_temporada", parsed.data.id_temporada)
        .maybeSingle(),
    ]);

  if (errorProductor || !productor || !productor.activo) {
    return {
      ok: false,
      mensaje: "Tu productor está inactivo; no puedes editar cargas.",
    };
  }
  if (productor.id_comunidad === null) {
    return {
      ok: false,
      mensaje:
        "Completa tu perfil (CI y comunidad) en /usuario/perfil antes de editar cargas.",
    };
  }
  if (errorTemporada || !temporada || !temporada.activo) {
    return {
      ok: false,
      mensaje: "La temporada seleccionada no existe o no está activa.",
    };
  }

  const { error } = await supabase
    .from("carga")
    .update({
      cantidad_kg: parsed.data.cantidad_kg,
      fecha_disponible: parsed.data.fecha_disponible,
      id_temporada: parsed.data.id_temporada,
      observaciones: parsed.data.observaciones ?? null,
    })
    .eq("id_carga", id)
    .eq("owner_id", perfil.id)
    .eq("estado", "pendiente");

  if (error) {
    return { ok: false, mensaje: "No se pudo actualizar la carga." };
  }

  revalidatePath("/usuario/cargas");
  revalidatePath("/admin/cargas");
  return { ok: true, mensaje: "Carga actualizada correctamente." };
}

/**
 * Elimina únicamente cargas en estado pendiente.
 * Cargas asignadas o recogidas forman parte del historial de rutas y no pueden borrarse.
 */
export async function eliminarCargaPropia(id: number): Promise<EstadoAccion> {
  const perfil = await getCurrentProfile();
  if (!perfil) return { ok: false, mensaje: "No autenticado." };

  const supabase = await createClient();
  const { data: existente } = await supabase
    .from("carga")
    .select("id_carga, owner_id, estado")
    .eq("id_carga", id)
    .maybeSingle();

  if (!existente) {
    return { ok: false, mensaje: "Carga no encontrada." };
  }
  if (existente.owner_id !== perfil.id) {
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
    .eq("owner_id", perfil.id)
    .eq("estado", "pendiente");

  if (error) {
    return { ok: false, mensaje: "No se pudo eliminar la carga." };
  }
  revalidatePath("/usuario/cargas");
  revalidatePath("/admin/cargas");
  return { ok: true, mensaje: "Carga pendiente eliminada." };
}
