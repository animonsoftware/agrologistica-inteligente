"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { esquemaRutaProductor } from "@/lib/validations/modulos";
import type { EstadoAccion } from "./comunidades";

const esquemaIdRuta = z.coerce.number().int().positive("ID de ruta inválido.");

/**
 * Crea una ruta manual para el productor autenticado llamando al RPC
 * transaccional rpc_crear_ruta_productor. El RPC valida propiedad de vehículo
 * y cargas, capacidad, distancias y calcula el costo con la tarifa del vehículo.
 */
export async function crearMiRuta(
  _estado: EstadoAccion,
  datos: FormData
): Promise<EstadoAccion> {
  const auth = await requireRole("usuario");
  if (!auth.autorizado) {
    return { ok: false, mensaje: "No autorizado para crear rutas." };
  }

  const idsCarga = datos.getAll("id_carga").map((valor) => String(valor));
  const parsed = esquemaRutaProductor.safeParse({
    id_vehiculo: datos.get("id_vehiculo"),
    id_centro: datos.get("id_centro"),
    fecha: datos.get("fecha"),
    ids_carga: idsCarga,
  });

  if (!parsed.success) {
    return {
      ok: false,
      mensaje: parsed.error.issues[0]?.message ?? "Datos de la ruta inválidos.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("rpc_crear_ruta_productor", {
    p_id_vehiculo: parsed.data.id_vehiculo,
    p_id_centro: parsed.data.id_centro,
    p_fecha: parsed.data.fecha,
    p_ids_carga: parsed.data.ids_carga,
  });

  if (error) {
    return {
      ok: false,
      mensaje: "No se pudo crear la ruta: " + error.message,
    };
  }

  const idRuta =
    typeof data === "number" ? data : Number.parseInt(String(data), 10);

  revalidatePath("/usuario/rutas");
  revalidatePath("/usuario/cargas");
  revalidatePath("/usuario/dashboard");
  revalidatePath("/admin/rutas");
  revalidatePath("/admin/cargas");

  const cantCargas = parsed.data.ids_carga.length;
  return {
    ok: true,
    mensaje:
      Number.isFinite(idRuta) && idRuta > 0
        ? `Ruta #${idRuta} creada con ${cantCargas} carga(s) asignada(s).`
        : `Ruta creada con ${cantCargas} carga(s) asignada(s).`,
  };
}

/**
 * Marca como recogidas las cargas propias de una ruta sin cerrarla.
 * La RPC valida sesión, ruta y propiedad de cada carga; no toca cargas ajenas.
 */
export async function marcarCargasRecogidasDeRuta(
  idRuta: number
): Promise<EstadoAccion> {
  const auth = await requireRole("usuario");
  if (!auth.autorizado) {
    return {
      ok: false,
      mensaje: "No autorizado para marcar cargas como recogidas.",
    };
  }

  const parsed = esquemaIdRuta.safeParse(idRuta);
  if (!parsed.success) {
    return {
      ok: false,
      mensaje: parsed.error.issues[0]?.message ?? "ID de ruta inválido.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc(
    "rpc_marcar_cargas_recogidas_ruta_productor",
    { p_id_ruta: parsed.data }
  );

  if (error) {
    const mensajeRpc = String(error.message ?? "");
    const faltaMigracion =
      error.code === "PGRST202" ||
      mensajeRpc.includes("rpc_marcar_cargas_recogidas_ruta_productor");
    return {
      ok: false,
      mensaje: faltaMigracion
        ? "Falta aplicar la migración sql/28_marcar_cargas_recogidas_ruta.sql en Supabase."
        : mensajeRpc || "No se pudieron marcar tus cargas como recogidas.",
    };
  }

  revalidatePath("/usuario/rutas");
  revalidatePath("/usuario/cargas");
  revalidatePath("/usuario/dashboard");
  revalidatePath("/admin/rutas");
  revalidatePath("/admin/cargas");
  revalidatePath("/admin/dashboard");

  const actualizadas = Number(data ?? 0);
  return {
    ok: true,
    mensaje:
      actualizadas > 0
        ? `${actualizadas} carga(s) marcada(s) como recogida(s).`
        : "Tus cargas ya estaban recogidas.",
  };
}
