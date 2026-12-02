"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { esquemaConfiguracionCostos } from "@/lib/validations/modulos";
import type { EstadoAccion } from "./comunidades";

export async function crearConfiguracionCostos(
  _estado: EstadoAccion,
  datos: FormData
): Promise<EstadoAccion> {
  const auth = await requireRole("administrador");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };

  const valorActiva = datos.get("activa") ?? datos.get("activo");
  const parsed = esquemaConfiguracionCostos.safeParse({
    nombre: datos.get("nombre"),
    precio_diesel_litro: datos.get("precio_diesel_litro"),
    precio_gasolina_litro: datos.get("precio_gasolina_litro"),
    precio_gnv_m3: datos.get("precio_gnv_m3"),
    mantenimiento_base_km: datos.get("mantenimiento_base_km"),
    costo_chofer_recorrido: datos.get("costo_chofer_recorrido"),
    costo_ayudante_recorrido: datos.get("costo_ayudante_recorrido"),
    cantidad_ayudantes: datos.get("cantidad_ayudantes"),
    activa: valorActiva === null ? true : valorActiva !== "false",
  });
  if (!parsed.success) {
    return { ok: false, mensaje: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }

  const supabase = await createClient();
  let idAnterior: number | null = null;
  if (parsed.data.activa) {
    const { data: anterior } = await supabase
      .from("configuracion_costos")
      .select("id_config")
      .eq("activa", true)
      .maybeSingle();
    idAnterior = anterior?.id_config ?? null;

    const { error: errorDesactivar } = await supabase
      .from("configuracion_costos")
      .update({ activa: false })
      .eq("activa", true);
    if (errorDesactivar) {
      return {
        ok: false,
        mensaje: "No se pudo desactivar la configuración anterior: " + errorDesactivar.message,
      };
    }
  }

  const { error } = await supabase.from("configuracion_costos").insert(parsed.data);
  if (error) {
    if (idAnterior !== null) {
      await supabase
        .from("configuracion_costos")
        .update({ activa: true })
        .eq("id_config", idAnterior);
    }
    return { ok: false, mensaje: "Error al guardar configuración: " + error.message };
  }

  revalidatePath("/admin/costos");
  return { ok: true, mensaje: "Configuración de costos creada correctamente." };
}

export async function editarConfiguracionCostos(
  id: number,
  _estado: EstadoAccion,
  datos: FormData
): Promise<EstadoAccion> {
  const auth = await requireRole("administrador");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };

  const valorActiva = datos.get("activa") ?? datos.get("activo");
  const parsed = esquemaConfiguracionCostos.safeParse({
    nombre: datos.get("nombre"),
    precio_diesel_litro: datos.get("precio_diesel_litro"),
    precio_gasolina_litro: datos.get("precio_gasolina_litro"),
    precio_gnv_m3: datos.get("precio_gnv_m3"),
    mantenimiento_base_km: datos.get("mantenimiento_base_km"),
    costo_chofer_recorrido: datos.get("costo_chofer_recorrido"),
    costo_ayudante_recorrido: datos.get("costo_ayudante_recorrido"),
    cantidad_ayudantes: datos.get("cantidad_ayudantes"),
    activa: valorActiva === null ? true : valorActiva !== "false",
  });
  if (!parsed.success) {
    return { ok: false, mensaje: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }

  const supabase = await createClient();
  let idAnterior: number | null = null;
  if (parsed.data.activa) {
    const { data: anterior } = await supabase
      .from("configuracion_costos")
      .select("id_config")
      .eq("activa", true)
      .neq("id_config", id)
      .maybeSingle();
    idAnterior = anterior?.id_config ?? null;

    const { error: errorDesactivar } = await supabase
      .from("configuracion_costos")
      .update({ activa: false })
      .eq("activa", true)
      .neq("id_config", id);
    if (errorDesactivar) {
      return {
        ok: false,
        mensaje: "No se pudo desactivar la configuración anterior: " + errorDesactivar.message,
      };
    }
  }

  const { error } = await supabase
    .from("configuracion_costos")
    .update({ ...parsed.data, actualizado_en: new Date().toISOString() })
    .eq("id_config", id);
  if (error) {
    if (idAnterior !== null) {
      await supabase
        .from("configuracion_costos")
        .update({ activa: true })
        .eq("id_config", idAnterior);
    }
    return { ok: false, mensaje: "Error al actualizar configuración: " + error.message };
  }

  revalidatePath("/admin/costos");
  return { ok: true, mensaje: "Configuración de costos actualizada." };
}

export async function eliminarConfiguracionCostos(id: number): Promise<EstadoAccion> {
  const auth = await requireRole("administrador");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };

  const supabase = await createClient();
  const { count: cPlanes } = await supabase
    .from("plan_optimizacion")
    .select("*", { count: "exact", head: true })
    .eq("id_config", id);

  if ((cPlanes ?? 0) > 0) {
    const { error } = await supabase
      .from("configuracion_costos")
      .update({ activa: false })
      .eq("id_config", id);
    if (error) return { ok: false, mensaje: "No se pudo desactivar: " + error.message };

    revalidatePath("/admin/costos");
    return {
      ok: true,
      mensaje:
        "Esta configuración fue usada en planes históricos. Se desactivó (baja lógica) sin borrarla.",
    };
  }

  const { error } = await supabase.from("configuracion_costos").delete().eq("id_config", id);
  if (error) return { ok: false, mensaje: "Error al eliminar: " + error.message };

  revalidatePath("/admin/costos");
  return { ok: true, mensaje: "Configuración eliminada." };
}
