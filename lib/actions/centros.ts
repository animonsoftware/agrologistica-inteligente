"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole, type PerfilUsuario } from "@/lib/auth";
import { esquemaCentroAcopio } from "@/lib/validations/modulos";
import type { EstadoAccion } from "./comunidades";

async function obtenerActorCentro(): Promise<PerfilUsuario | null> {
  const comoAdmin = await requireRole("administrador");
  if (comoAdmin.autorizado) return comoAdmin.perfil;

  const comoUsuario = await requireRole("usuario");
  if (comoUsuario.autorizado) return comoUsuario.perfil;

  return null;
}

function revalidarRutasCentros() {
  revalidatePath("/admin/centros");
  revalidatePath("/usuario/centros");
  revalidatePath("/usuario/rutas");
  revalidatePath("/usuario/optimizar");
  revalidatePath("/usuario/distancias");
}

export async function crearCentro(
  _estado: EstadoAccion,
  datos: FormData
): Promise<EstadoAccion> {
  const perfil = await obtenerActorCentro();
  if (!perfil) return { ok: false, mensaje: "No autorizado." };

  const parsed = esquemaCentroAcopio.safeParse({
    nombre: datos.get("nombre"),
    direccion: datos.get("direccion") || null,
    id_comunidad: datos.get("id_comunidad"),
    activo: true,
  });
  if (!parsed.success) {
    return {
      ok: false,
      mensaje: parsed.error.issues[0]?.message ?? "Datos inválidos.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("centro_acopio").insert({
    ...parsed.data,
    owner_id: perfil.id,
  });
  if (error) {
    return { ok: false, mensaje: "Error al guardar centro: " + error.message };
  }

  revalidarRutasCentros();
  return { ok: true, mensaje: "Centro de acopio registrado correctamente." };
}

export async function editarCentro(
  id: number,
  _estado: EstadoAccion,
  datos: FormData
): Promise<EstadoAccion> {
  const perfil = await obtenerActorCentro();
  if (!perfil) return { ok: false, mensaje: "No autorizado." };

  const parsed = esquemaCentroAcopio.safeParse({
    nombre: datos.get("nombre"),
    direccion: datos.get("direccion") || null,
    id_comunidad: datos.get("id_comunidad"),
    activo: datos.get("activo") !== "false",
  });
  if (!parsed.success) {
    return {
      ok: false,
      mensaje: parsed.error.issues[0]?.message ?? "Datos inválidos.",
    };
  }

  const supabase = await createClient();

  if (perfil.rol !== "administrador") {
    const { data: actual } = await supabase
      .from("centro_acopio")
      .select("owner_id")
      .eq("id_centro", id)
      .maybeSingle();

    if (!actual || actual.owner_id !== perfil.id) {
      return {
        ok: false,
        mensaje: "Solo puedes editar centros de acopio registrados por tu cuenta.",
      };
    }
  }

  const { error } = await supabase
    .from("centro_acopio")
    .update(parsed.data)
    .eq("id_centro", id);

  if (error) {
    return {
      ok: false,
      mensaje: "Error al actualizar centro: " + error.message,
    };
  }

  revalidarRutasCentros();
  return { ok: true, mensaje: "Centro de acopio actualizado correctamente." };
}

export async function eliminarCentro(id: number): Promise<EstadoAccion> {
  const perfil = await obtenerActorCentro();
  if (!perfil) return { ok: false, mensaje: "No autorizado." };

  const supabase = await createClient();

  if (perfil.rol !== "administrador") {
    const { data: actual } = await supabase
      .from("centro_acopio")
      .select("owner_id")
      .eq("id_centro", id)
      .maybeSingle();

    if (!actual || actual.owner_id !== perfil.id) {
      return {
        ok: false,
        mensaje:
          "Solo puedes eliminar o desactivar centros de acopio registrados por tu cuenta.",
      };
    }
  }

  const [{ count: cRutas }, { count: cDistCentro }, { count: cPlanes }] =
    await Promise.all([
      supabase
        .from("ruta")
        .select("*", { count: "exact", head: true })
        .eq("id_centro", id),
      supabase
        .from("distancia_centro")
        .select("*", { count: "exact", head: true })
        .eq("id_centro", id),
      supabase
        .from("plan_optimizacion")
        .select("*", { count: "exact", head: true })
        .eq("id_centro", id),
    ]);

  if ((cRutas ?? 0) > 0 || (cDistCentro ?? 0) > 0 || (cPlanes ?? 0) > 0) {
    const { error } = await supabase
      .from("centro_acopio")
      .update({ activo: false })
      .eq("id_centro", id);

    if (error) {
      return { ok: false, mensaje: "No se pudo desactivar: " + error.message };
    }

    revalidarRutasCentros();
    return {
      ok: true,
      mensaje:
        "El centro tiene rutas o planes asociados. Se aplicó baja lógica (inactivo).",
    };
  }

  const { error } = await supabase
    .from("centro_acopio")
    .delete()
    .eq("id_centro", id);

  if (error) {
    return { ok: false, mensaje: "Error al eliminar: " + error.message };
  }

  revalidarRutasCentros();
  return { ok: true, mensaje: "Centro de acopio eliminado." };
}
