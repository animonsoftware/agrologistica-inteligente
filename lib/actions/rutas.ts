"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import type { EstadoAccion } from "./comunidades";

const esquemaCerrarRuta = z.object({
  id_ruta: z.coerce.number().int().positive("ID de ruta inválido."),
});

/**
 * Cierra una ruta llamando al RPC transaccional rpc_cerrar_ruta.
 * Marca la ruta como completada y sus cargas como recogidas.
 */
export async function cerrarRuta(idRuta: number): Promise<EstadoAccion> {
  const auth = await requireRole("administrador");
  if (!auth.autorizado) {
    return { ok: false, mensaje: "No autorizado para cerrar rutas." };
  }

  const parsed = esquemaCerrarRuta.safeParse({ id_ruta: idRuta });
  if (!parsed.success) {
    return { ok: false, mensaje: "ID de ruta inválido." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("rpc_cerrar_ruta", {
    p_id_ruta: parsed.data.id_ruta,
  });

  if (error) {
    return { ok: false, mensaje: "No se pudo cerrar la ruta: " + error.message };
  }

  revalidatePath("/admin/rutas");
  revalidatePath("/admin/cargas");
  revalidatePath("/admin/vehiculos");
  revalidatePath("/admin/dashboard");
  revalidatePath("/usuario/rutas");
  revalidatePath("/usuario/cargas");
  revalidatePath("/usuario/dashboard");
  return { ok: true, mensaje: "Ruta cerrada y cargas marcadas como recogidas." };
}

/**
 * Cierra una ruta propia del productor mediante rpc_cerrar_ruta_productor.
 * La RPC valida que el vehículo y todas las cargas pertenezcan al usuario.
 */
export async function cerrarMiRuta(idRuta: number): Promise<EstadoAccion> {
  const auth = await requireRole("usuario");
  if (!auth.autorizado) {
    return { ok: false, mensaje: "No autorizado para cerrar rutas." };
  }

  const parsed = esquemaCerrarRuta.safeParse({ id_ruta: idRuta });
  if (!parsed.success) {
    return { ok: false, mensaje: "ID de ruta inválido." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("rpc_cerrar_ruta_productor", {
    p_id_ruta: parsed.data.id_ruta,
  });

  if (error) {
    const mensajeRpc = String(error.message ?? "");
    const faltaMigracion =
      error.code === "PGRST202" ||
      mensajeRpc.includes("rpc_cerrar_ruta_productor");
    return {
      ok: false,
      mensaje: faltaMigracion
        ? "Falta aplicar la migración sql/26_cierre_ruta_productor.sql en Supabase."
        : "No se pudo cerrar la ruta: " + mensajeRpc,
    };
  }

  revalidatePath("/usuario/rutas");
  revalidatePath("/usuario/cargas");
  revalidatePath("/usuario/dashboard");
  revalidatePath("/admin/rutas");
  revalidatePath("/admin/cargas");
  revalidatePath("/admin/dashboard");
  return { ok: true, mensaje: "Ruta cerrada y cargas marcadas como recogidas." };
}
