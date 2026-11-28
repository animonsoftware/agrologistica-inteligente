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
 * Marca la ruta como completada, sus cargas como recogidas y libera el vehículo.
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
  return { ok: true, mensaje: "Ruta cerrada y cargas marcadas como recogidas." };
}
