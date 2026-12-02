"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { esquemaVehiculoPropio } from "@/lib/validations/modulos";
import type { EstadoAccion } from "./comunidades";

function redondear2(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}

function calcularCombustiblePorKm(precioLitro: number, consumo: number): number {
  return redondear2(precioLitro * (consumo / 100));
}

function calcularCostoPorKm(combustiblePorKm: number, mantenimientoPorKm: number): number {
  return Math.max(0.01, redondear2(combustiblePorKm + mantenimientoPorKm));
}

function leerFormulario(datos: FormData) {
  return esquemaVehiculoPropio.safeParse({
    placa: datos.get("placa"),
    capacidad_kg: datos.get("capacidad_kg"),
    estado: datos.get("estado") || "disponible",
    tipo_vehiculo: datos.get("tipo_vehiculo") || "camion",
    tipo_combustible: datos.get("tipo_combustible") || "diesel",
    consumo_litros_100km: datos.get("consumo_litros_100km"),
    precio_combustible_litro: datos.get("precio_combustible_litro"),
    mantenimiento_por_km: datos.get("mantenimiento_por_km") || 0,
    costo_chofer_recorrido: datos.get("costo_chofer_recorrido") || 0,
    costo_ayudantes_recorrido: datos.get("costo_ayudantes_recorrido") || 0,
    cantidad_ayudantes: datos.get("cantidad_ayudantes") || 0,
  });
}

async function verificarPropiedad(
  supabase: Awaited<ReturnType<typeof createClient>>,
  idVehiculo: number,
  idUsuario: string
): Promise<{ ok: true } | { ok: false; mensaje: string }> {
  const { data, error } = await supabase
    .from("vehiculo")
    .select("id_vehiculo, owner_id")
    .eq("id_vehiculo", idVehiculo)
    .maybeSingle();

  if (error) {
    return { ok: false, mensaje: "No se pudo verificar el vehículo: " + error.message };
  }
  if (!data) {
    return { ok: false, mensaje: "El vehículo no existe o no está a tu nombre." };
  }
  if (String(data.owner_id ?? "") !== idUsuario) {
    return { ok: false, mensaje: "No puedes administrar un vehículo que no te pertenece." };
  }
  return { ok: true };
}

export async function crearMiVehiculo(
  _estado: EstadoAccion,
  datos: FormData
): Promise<EstadoAccion> {
  const auth = await requireRole("usuario");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };

  const parsed = leerFormulario(datos);
  if (!parsed.success) {
    return {
      ok: false,
      mensaje: parsed.error.issues[0]?.message ?? "Datos del vehículo inválidos.",
    };
  }

  const combustiblePorKm = calcularCombustiblePorKm(
    parsed.data.precio_combustible_litro,
    parsed.data.consumo_litros_100km
  );
  const costoPorKm = calcularCostoPorKm(
    combustiblePorKm,
    parsed.data.mantenimiento_por_km
  );

  const supabase = await createClient();
  const { data: creado, error } = await supabase
    .from("vehiculo")
    .insert({
      placa: parsed.data.placa,
      capacidad_kg: parsed.data.capacidad_kg,
      costo_por_km: costoPorKm,
      estado: parsed.data.estado,
      tipo_vehiculo: parsed.data.tipo_vehiculo,
      tipo_combustible: parsed.data.tipo_combustible,
      consumo_litros_100km: parsed.data.consumo_litros_100km,
      activo: true,
      owner_id: auth.perfil.id,
    })
    .select("id_vehiculo")
    .single();

  if (error || !creado) {
    if (error?.code === "23505") {
      return { ok: false, mensaje: "Ya existe un vehículo registrado con esa característica o placa." };
    }
    return {
      ok: false,
      mensaje: "No se pudo registrar el vehículo: " + (error?.message ?? "error desconocido"),
    };
  }

  const idVehiculo = Number(creado.id_vehiculo);
  const { error: errorTarifa } = await supabase.from("vehiculo_tarifa").insert({
    id_vehiculo: idVehiculo,
    combustible_por_km: combustiblePorKm,
    mantenimiento_por_km: parsed.data.mantenimiento_por_km,
    costo_chofer_recorrido: parsed.data.costo_chofer_recorrido,
    costo_ayudantes_recorrido: parsed.data.costo_ayudantes_recorrido,
    cantidad_ayudantes: parsed.data.cantidad_ayudantes,
    precio_combustible_litro: parsed.data.precio_combustible_litro,
  });

  if (errorTarifa) {
    await supabase.from("vehiculo").delete().eq("id_vehiculo", idVehiculo);
    return {
      ok: false,
      mensaje: "No se pudo guardar la tarifa del vehículo: " + errorTarifa.message,
    };
  }

  revalidatePath("/usuario/vehiculos");
  revalidatePath("/usuario/dashboard");
  return {
    ok: true,
    mensaje: "Vehículo registrado. Ya puede ser considerado en la planificación.",
  };
}

export async function editarMiVehiculo(
  id: number,
  _estado: EstadoAccion,
  datos: FormData
): Promise<EstadoAccion> {
  const auth = await requireRole("usuario");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };

  const parsed = leerFormulario(datos);
  if (!parsed.success) {
    return {
      ok: false,
      mensaje: parsed.error.issues[0]?.message ?? "Datos del vehículo inválidos.",
    };
  }

  const supabase = await createClient();
  const propiedad = await verificarPropiedad(supabase, id, auth.perfil.id);
  if (!propiedad.ok) return propiedad;

  const combustiblePorKm = calcularCombustiblePorKm(
    parsed.data.precio_combustible_litro,
    parsed.data.consumo_litros_100km
  );
  const costoPorKm = calcularCostoPorKm(
    combustiblePorKm,
    parsed.data.mantenimiento_por_km
  );

  const { error } = await supabase
    .from("vehiculo")
    .update({
      placa: parsed.data.placa,
      capacidad_kg: parsed.data.capacidad_kg,
      costo_por_km: costoPorKm,
      estado: parsed.data.estado,
      tipo_vehiculo: parsed.data.tipo_vehiculo,
      tipo_combustible: parsed.data.tipo_combustible,
      consumo_litros_100km: parsed.data.consumo_litros_100km,
      activo: datos.get("activo") !== "false",
    })
    .eq("id_vehiculo", id)
    .eq("owner_id", auth.perfil.id);

  if (error) {
    if (error.code === "23505") {
      return { ok: false, mensaje: "Ya existe un vehículo registrado con esa característica o placa." };
    }
    return { ok: false, mensaje: "No se pudo actualizar el vehículo: " + error.message };
  }

  const { error: errorTarifa } = await supabase
    .from("vehiculo_tarifa")
    .upsert(
      {
        id_vehiculo: id,
        combustible_por_km: combustiblePorKm,
        mantenimiento_por_km: parsed.data.mantenimiento_por_km,
        costo_chofer_recorrido: parsed.data.costo_chofer_recorrido,
        costo_ayudantes_recorrido: parsed.data.costo_ayudantes_recorrido,
        cantidad_ayudantes: parsed.data.cantidad_ayudantes,
        precio_combustible_litro: parsed.data.precio_combustible_litro,
      },
      { onConflict: "id_vehiculo" }
    );

  if (errorTarifa) {
    return {
      ok: false,
      mensaje: "No se pudo actualizar la tarifa del vehículo: " + errorTarifa.message,
    };
  }

  revalidatePath("/usuario/vehiculos");
  revalidatePath("/usuario/dashboard");
  return { ok: true, mensaje: "Vehículo actualizado correctamente." };
}

export async function eliminarMiVehiculo(id: number): Promise<EstadoAccion> {
  const auth = await requireRole("usuario");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };

  const supabase = await createClient();
  const propiedad = await verificarPropiedad(supabase, id, auth.perfil.id);
  if (!propiedad.ok) return propiedad;

  const { error } = await supabase
    .from("vehiculo")
    .delete()
    .eq("id_vehiculo", id)
    .eq("owner_id", auth.perfil.id);

  if (error?.code === "23503") {
    const { error: errorBaja } = await supabase
      .from("vehiculo")
      .update({ activo: false, estado: "mantenimiento" })
      .eq("id_vehiculo", id)
      .eq("owner_id", auth.perfil.id);

    if (errorBaja) {
      return { ok: false, mensaje: "No se pudo aplicar la baja lógica: " + errorBaja.message };
    }

    revalidatePath("/usuario/vehiculos");
    revalidatePath("/usuario/dashboard");
    return {
      ok: true,
      mensaje:
        "El vehículo tiene rutas históricas asignadas. Se aplicó baja lógica (inactivo).",
    };
  }

  if (error) {
    return { ok: false, mensaje: "No se pudo eliminar el vehículo: " + error.message };
  }

  revalidatePath("/usuario/vehiculos");
  revalidatePath("/usuario/dashboard");
  return { ok: true, mensaje: "Vehículo eliminado." };
}
