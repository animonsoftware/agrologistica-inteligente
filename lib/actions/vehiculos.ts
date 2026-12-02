"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { esquemaVehiculo } from "@/lib/validations/modulos";
import type { EstadoAccion } from "./comunidades";

export async function crearVehiculo(
  _estado: EstadoAccion,
  datos: FormData
): Promise<EstadoAccion> {
  const auth = await requireRole("administrador");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };

  const parsed = esquemaVehiculo.safeParse({
    placa: datos.get("placa"),
    capacidad_kg: datos.get("capacidad_kg"),
    costo_por_km: datos.get("costo_por_km"),
    estado: datos.get("estado") || "disponible",
    tipo_combustible: datos.get("tipo_combustible") || "diesel",
    consumo_litros_100km: datos.get("consumo_litros_100km") || 12,
    activo: true,
  });
  if (!parsed.success) {
    return { ok: false, mensaje: parsed.error.issues[0]?.message ?? "Datos del vehículo inválidos." };
  }

  const supabase = await createClient();
  // Flota base sin dueño: el administrador no registra vehículos a nombre de
  // un productor. Cada productor crea y administra los suyos.
  const { error } = await supabase
    .from("vehiculo")
    .insert({ ...parsed.data, owner_id: null });
  if (error) return { ok: false, mensaje: "Error al guardar vehículo: " + error.message };

  revalidatePath("/admin/vehiculos");
  return { ok: true, mensaje: "Vehículo base registrado sin dueño." };
}

export async function editarVehiculo(
  id: number,
  _estado: EstadoAccion,
  datos: FormData
): Promise<EstadoAccion> {
  const auth = await requireRole("administrador");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };

  const parsed = esquemaVehiculo.safeParse({
    placa: datos.get("placa"),
    capacidad_kg: datos.get("capacidad_kg"),
    costo_por_km: datos.get("costo_por_km"),
    estado: datos.get("estado"),
    tipo_combustible: datos.get("tipo_combustible"),
    consumo_litros_100km: datos.get("consumo_litros_100km"),
    activo: datos.get("activo") !== "false",
  });
  if (!parsed.success) {
    return { ok: false, mensaje: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }

  const supabase = await createClient();
  const { data: vehiculo } = await supabase
    .from("vehiculo")
    .select("id_vehiculo, owner_id")
    .eq("id_vehiculo", id)
    .maybeSingle();

  if (!vehiculo) {
    return { ok: false, mensaje: "El vehículo no existe o ya fue eliminado." };
  }
  if (vehiculo.owner_id !== null) {
    return {
      ok: false,
      mensaje:
        "El vehículo pertenece a un productor. Solo su dueño puede editar sus datos y costos.",
    };
  }

  const { error } = await supabase
    .from("vehiculo")
    .update(parsed.data)
    .eq("id_vehiculo", id);
  if (error) return { ok: false, mensaje: "Error al actualizar vehículo: " + error.message };

  revalidatePath("/admin/vehiculos");
  return { ok: true, mensaje: "Vehículo base actualizado." };
}

export async function eliminarVehiculo(id: number): Promise<EstadoAccion> {
  const auth = await requireRole("administrador");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };

  const supabase = await createClient();
  const { data: vehiculo } = await supabase
    .from("vehiculo")
    .select("id_vehiculo, owner_id")
    .eq("id_vehiculo", id)
    .maybeSingle();

  if (!vehiculo) {
    return { ok: false, mensaje: "El vehículo no existe o ya fue eliminado." };
  }
  if (vehiculo.owner_id !== null) {
    return {
      ok: false,
      mensaje:
        "El vehículo pertenece a un productor. Solo su dueño puede darlo de baja o eliminarlo.",
    };
  }

  const { count: cRutas } = await supabase
    .from("ruta")
    .select("*", { count: "exact", head: true })
    .eq("id_vehiculo", id);

  if ((cRutas ?? 0) > 0) {
    const { error } = await supabase
      .from("vehiculo")
      .update({ activo: false, estado: "mantenimiento" })
      .eq("id_vehiculo", id);
    if (error) return { ok: false, mensaje: "No se pudo desactivar: " + error.message };

    revalidatePath("/admin/vehiculos");
    return {
      ok: true,
      mensaje:
        "El vehículo tiene rutas históricas asignadas. Se aplicó baja lógica (inactivo).",
    };
  }

  const { error } = await supabase.from("vehiculo").delete().eq("id_vehiculo", id);
  if (error) return { ok: false, mensaje: "Error al eliminar: " + error.message };

  revalidatePath("/admin/vehiculos");
  return { ok: true, mensaje: "Vehículo eliminado." };
}
