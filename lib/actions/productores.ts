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
  // Alta de respaldo para productores sin cuenta: queda sin dueño hasta que
  // una persona reclame el registro. Los datos personales no se editan desde
  // el panel del administrador.
  const { error } = await supabase
    .from("productor")
    .insert({ ...parsed.data, owner_id: null });
  if (error) return { ok: false, mensaje: "Error al guardar productor: " + error.message };

  revalidatePath("/admin/productores");
  return {
    ok: true,
    mensaje:
      "Productor base registrado sin cuenta. La persona podrá completar y administrar sus datos al vincularse.",
  };
}

export async function editarProductor(): Promise<EstadoAccion> {
  const auth = await requireRole("administrador");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };

  return {
    ok: false,
    mensaje:
      "Los datos personales del productor solo los edita el propio productor en Mi perfil.",
  };
}

export async function eliminarProductor(id: number): Promise<EstadoAccion> {
  const auth = await requireRole("administrador");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };

  const supabase = await createClient();
  const { data: productor } = await supabase
    .from("productor")
    .select("id_productor, owner_id")
    .eq("id_productor", id)
    .maybeSingle();

  if (!productor) {
    return { ok: false, mensaje: "El productor no existe o ya fue eliminado." };
  }

  if (productor.owner_id !== null) {
    return {
      ok: false,
      mensaje:
        "El productor tiene una cuenta vinculada. Solo el propio productor administra sus datos; el administrador no puede eliminarlo.",
    };
  }

  const [{ count: cCargas }, { count: cPerfiles }] = await Promise.all([
    supabase.from("carga").select("*", { count: "exact", head: true }).eq("id_productor", id),
    supabase.from("perfiles").select("*", { count: "exact", head: true }).eq("id_productor", id),
  ]);

  if ((cCargas ?? 0) > 0 || (cPerfiles ?? 0) > 0) {
    return {
      ok: false,
      mensaje:
        "El productor base tiene cargas o una cuenta asociada. No se puede eliminar desde el panel del administrador.",
    };
  }

  const { error } = await supabase.from("productor").delete().eq("id_productor", id);
  if (error) return { ok: false, mensaje: "Error al eliminar: " + error.message };

  revalidatePath("/admin/productores");
  return { ok: true, mensaje: "Productor base eliminado." };
}
