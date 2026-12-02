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
 * Cierra una ruta propia del productor mediante rpc_cerrar_ruta_productor.
 * Solo el rol "usuario" propietario de las cargas de la ruta puede cerrarla;
 * el administrador tiene acceso de solo lectura.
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
        ? "Falta aplicar la migración sql/32_inversion_cierre_rutas.sql en Supabase."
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
