"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { esquemaMiProductor } from "@/lib/validations/modulos";
import type { EstadoAccion } from "./comunidades";

function mensajeErrorProductor(codigo: string | undefined, mensaje: string): string {
  if (codigo === "23505") {
    return "Ese CI ya está registrado por otro productor.";
  }
  if (codigo === "23503") {
    return "La comunidad seleccionada no existe o está inactiva.";
  }
  if (codigo === "42501") {
    return mensaje || "Tu cuenta no tiene un productor asignado.";
  }
  return mensaje || "No se pudieron guardar tus datos de productor.";
}

export async function actualizarMiProductor(
  _estado: EstadoAccion,
  datos: FormData
): Promise<EstadoAccion> {
  const auth = await requireRole("usuario");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };

  if (auth.perfil.id_productor === null) {
    return {
      ok: false,
      mensaje:
        "Tu cuenta aún no tiene un productor asignado. Cierra sesión y vuelve a entrar, o contacta al administrador.",
    };
  }

  const parsed = esquemaMiProductor.safeParse({
    ci: datos.get("ci"),
    nombre: datos.get("nombre"),
    telefono: datos.get("telefono") || null,
    id_comunidad: datos.get("id_comunidad"),
  });
  if (!parsed.success) {
    return {
      ok: false,
      mensaje: parsed.error.issues[0]?.message ?? "Datos del productor inválidos.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("actualizar_mi_productor", {
    p_ci: parsed.data.ci,
    p_nombre: parsed.data.nombre,
    p_telefono: parsed.data.telefono ?? null,
    p_id_comunidad: parsed.data.id_comunidad,
  });

  if (error) {
    return {
      ok: false,
      mensaje: mensajeErrorProductor(error.code, error.message),
    };
  }

  revalidatePath("/usuario/perfil");
  revalidatePath("/usuario/dashboard");
  return { ok: true, mensaje: "Datos de productor actualizados correctamente." };
}
