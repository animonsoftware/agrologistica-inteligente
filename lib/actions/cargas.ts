"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile, requireRole } from "@/lib/auth";
import { esquemaCarga } from "@/lib/validations/modulos";
import type { EstadoAccion } from "./comunidades";

const esquemaEstadoCarga = z.object({
  id_carga: z.coerce.number().int().positive("ID de carga inválido."),
  estado: z.enum(["pendiente", "asignada", "recogida"]),
});

function mensajeDatos(parsed: ReturnType<typeof esquemaCarga.safeParse>): string {
  if (!parsed.success) {
    return parsed.error.issues[0]?.message ?? "Datos inválidos.";
  }
  return "";
}

async function validarComunidadRecogida(
  supabase: Awaited<ReturnType<typeof createClient>>,
  idComunidad: number
): Promise<string | null> {
  const { data, error } = await supabase
    .from("comunidad")
    .select("id_comunidad, activo")
    .eq("id_comunidad", idComunidad)
    .maybeSingle();

  if (error) return "No se pudo verificar el lugar de recogida.";
  if (!data) return "El lugar de recogida no existe.";
  if (!data.activo) return "El lugar de recogida está inactivo.";
  return null;
}

/** Acción del productor: declara una carga propia en estado pendiente. */
export async function declararCarga(
  _estado: EstadoAccion,
  datos: FormData
): Promise<EstadoAccion> {
  const perfil = await getCurrentProfile();
  if (!perfil) return { ok: false, mensaje: "No autenticado." };

  if (perfil.rol === "administrador") {
    return {
      ok: false,
      mensaje:
        "Cada productor declara sus propias cargas desde su panel. El administrador no registra cargas por ellos.",
    };
  }

  const idProductor = perfil.id_productor;

  if (idProductor === null) {
    return {
      ok: false,
      mensaje:
        "Tu perfil no tiene un productor asignado. Cierra sesión y vuelve a entrar para generarlo automáticamente.",
    };
  }

  const parsed = esquemaCarga.safeParse({
    id_productor: idProductor,
    id_temporada: datos.get("id_temporada"),
    id_comunidad_recogida: datos.get("id_comunidad_recogida"),
    cantidad_kg: datos.get("cantidad_kg"),
    fecha_disponible: datos.get("fecha_disponible"),
    observaciones: datos.get("observaciones"),
  });

  if (!parsed.success) {
    return { ok: false, mensaje: mensajeDatos(parsed) };
  }

  const supabase = await createClient();

  const { data: productor, error: errorProductor } = await supabase
    .from("productor")
    .select("id_productor, activo, owner_id, id_comunidad")
    .eq("id_productor", parsed.data.id_productor)
    .maybeSingle();

  if (errorProductor || !productor || !productor.activo) {
    return {
      ok: false,
      mensaje: "El productor seleccionado no existe o está inactivo.",
    };
  }

  if (productor.owner_id !== perfil.id) {
    return {
      ok: false,
      mensaje: "Tu cuenta no es propietaria del productor seleccionado.",
    };
  }

  if (productor.id_comunidad === null) {
    return {
      ok: false,
      mensaje:
        "El productor no tiene comunidad asignada. Completa tu perfil (CI y comunidad) en /usuario/perfil antes de declarar cargas.",
    };
  }

  const { data: temporada, error: errorTemporada } = await supabase
    .from("temporada")
    .select("id_temporada, activo")
    .eq("id_temporada", parsed.data.id_temporada)
    .maybeSingle();

  if (errorTemporada || !temporada || !temporada.activo) {
    return {
      ok: false,
      mensaje: "La temporada seleccionada no existe o no está activa.",
    };
  }

  const errorComunidadRecogida = await validarComunidadRecogida(
    supabase,
    parsed.data.id_comunidad_recogida
  );
  if (errorComunidadRecogida) {
    return { ok: false, mensaje: errorComunidadRecogida };
  }

  const { error } = await supabase.from("carga").insert({
    ...parsed.data,
    estado: "pendiente",
    owner_id: perfil.id,
  });

  if (error) {
    return {
      ok: false,
      mensaje: "No se pudo declarar la carga. Verifica el productor, la temporada y los permisos.",
    };
  }

  revalidatePath("/usuario/cargas");
  revalidatePath("/admin/cargas");
  return { ok: true, mensaje: "Carga declarada correctamente." };
}

export async function crearCarga(
  estado: EstadoAccion,
  datos: FormData
): Promise<EstadoAccion> {
  return declararCarga(estado, datos);
}

/**
 * Permite al dueño editar su propia carga únicamente mientras esté pendiente.
 * La sesión del usuario y RLS restringen el acceso a owner_id = auth.uid().
 */
export async function editarCargaPropia(
  id: number,
  _estado: EstadoAccion,
  datos: FormData
): Promise<EstadoAccion> {
  const perfil = await getCurrentProfile();
  if (!perfil) return { ok: false, mensaje: "No autenticado." };

  const idProductor = perfil.id_productor;
  if (idProductor === null) {
    return {
      ok: false,
      mensaje: "Tu perfil no está vinculado a un productor.",
    };
  }

  const parsed = esquemaCarga.safeParse({
    id_productor: idProductor,
    id_temporada: datos.get("id_temporada"),
    id_comunidad_recogida: datos.get("id_comunidad_recogida"),
    cantidad_kg: datos.get("cantidad_kg"),
    fecha_disponible: datos.get("fecha_disponible"),
    observaciones: datos.get("observaciones"),
  });
  if (!parsed.success) {
    return { ok: false, mensaje: mensajeDatos(parsed) };
  }

  const supabase = await createClient();
  const { data: existente } = await supabase
    .from("carga")
    .select("id_carga, owner_id, estado")
    .eq("id_carga", id)
    .maybeSingle();

  if (!existente) {
    return { ok: false, mensaje: "Carga no encontrada o sin acceso." };
  }
  if (existente.owner_id !== perfil.id) {
    return { ok: false, mensaje: "No puedes modificar cargas de otro productor." };
  }
  if (existente.estado !== "pendiente") {
    return {
      ok: false,
      mensaje: "No se puede editar una carga que ya fue asignada o recogida.",
    };
  }

  const [{ data: productor, error: errorProductor }, { data: temporada, error: errorTemporada }] =
    await Promise.all([
      supabase
        .from("productor")
        .select("id_productor, activo, id_comunidad")
        .eq("id_productor", idProductor)
        .maybeSingle(),
      supabase
        .from("temporada")
        .select("id_temporada, activo")
        .eq("id_temporada", parsed.data.id_temporada)
        .maybeSingle(),
    ]);

  if (errorProductor || !productor || !productor.activo) {
    return {
      ok: false,
      mensaje: "Tu productor está inactivo; no puedes editar cargas.",
    };
  }
  if (productor.id_comunidad === null) {
    return {
      ok: false,
      mensaje:
        "Completa tu perfil (CI y comunidad) en /usuario/perfil antes de editar cargas.",
    };
  }
  if (errorTemporada || !temporada || !temporada.activo) {
    return {
      ok: false,
      mensaje: "La temporada seleccionada no existe o no está activa.",
    };
  }

  const errorComunidadRecogida = await validarComunidadRecogida(
    supabase,
    parsed.data.id_comunidad_recogida
  );
  if (errorComunidadRecogida) {
    return { ok: false, mensaje: errorComunidadRecogida };
  }

  const { error } = await supabase
    .from("carga")
    .update({
      cantidad_kg: parsed.data.cantidad_kg,
      fecha_disponible: parsed.data.fecha_disponible,
      id_temporada: parsed.data.id_temporada,
      id_comunidad_recogida: parsed.data.id_comunidad_recogida,
      observaciones: parsed.data.observaciones ?? null,
    })
    .eq("id_carga", id)
    .eq("owner_id", perfil.id)
    .eq("estado", "pendiente");

  if (error) {
    return { ok: false, mensaje: "No se pudo actualizar la carga." };
  }

  revalidatePath("/usuario/cargas");
  revalidatePath("/admin/cargas");
  return { ok: true, mensaje: "Carga actualizada correctamente." };
}

/**
 * Elimina una carga propia en cualquier estado (pendiente, asignada o recogida).
 * Usa la RPC transaccional, que valida la propiedad y borra la ruta si queda
 * vacía. Si la migración 37 aún no está aplicada, conserva el borrado directo
 * de cargas pendientes.
 */
export async function eliminarCargaPropia(id: number): Promise<EstadoAccion> {
  const perfil = await getCurrentProfile();
  if (!perfil) return { ok: false, mensaje: "No autenticado." };

  const parsed = z.coerce
    .number()
    .int()
    .positive("ID de carga inválido.")
    .safeParse(id);
  if (!parsed.success) {
    return {
      ok: false,
      mensaje: parsed.error.issues[0]?.message ?? "ID de carga inválido.",
    };
  }

  const supabase = await createClient();
  const { data: existente, error: errorConsulta } = await supabase
    .from("carga")
    .select("id_carga, owner_id, estado, id_ruta")
    .eq("id_carga", parsed.data)
    .maybeSingle();

  if (errorConsulta) {
    return { ok: false, mensaje: "No se pudo verificar la carga." };
  }
  if (!existente) {
    return { ok: false, mensaje: "Carga no encontrada." };
  }
  if (existente.owner_id !== perfil.id) {
    return { ok: false, mensaje: "No puedes eliminar cargas de otro productor." };
  }

  const { error } = await supabase.rpc("rpc_eliminar_carga_productor", {
    p_id_carga: parsed.data,
  });

  if (error) {
    const mensajeRpc = String(error.message ?? "");
    const faltaMigracion =
      error.code === "PGRST202" ||
      mensajeRpc.includes("rpc_eliminar_carga_productor");

    if (
      faltaMigracion &&
      existente.estado === "pendiente" &&
      existente.id_ruta === null
    ) {
      const { error: errorDelete } = await supabase
        .from("carga")
        .delete()
        .eq("id_carga", parsed.data)
        .eq("owner_id", perfil.id)
        .eq("estado", "pendiente");

      if (errorDelete) {
        return { ok: false, mensaje: "No se pudo eliminar la carga." };
      }
    } else {
      return {
        ok: false,
        mensaje: faltaMigracion
          ? "Falta aplicar la migración sql/37_eliminar_carga_productor.sql en Supabase."
          : mensajeRpc || "No se pudo eliminar la carga.",
      };
    }
  }

  revalidatePath("/usuario/cargas");
  revalidatePath("/usuario/rutas");
  revalidatePath("/usuario/dashboard");
  revalidatePath("/usuario/optimizar");
  revalidatePath("/admin/cargas");
  revalidatePath("/admin/rutas");
  revalidatePath("/admin/dashboard");
  return { ok: true, mensaje: "Carga eliminada." };
}

/**
 * Cambia el estado de una carga propia ya asignada a una ruta.
 * La RPC valida propiedad, coherencia con id_ruta y estado de la ruta.
 */
export async function cambiarEstadoCarga(
  idCarga: number,
  estado: string
): Promise<EstadoAccion> {
  const auth = await requireRole("usuario");
  if (!auth.autorizado) {
    return {
      ok: false,
      mensaje: "No autorizado para cambiar el estado de cargas.",
    };
  }

  const parsed = esquemaEstadoCarga.safeParse({ id_carga: idCarga, estado });
  if (!parsed.success) {
    return {
      ok: false,
      mensaje: parsed.error.issues[0]?.message ?? "Datos inválidos.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc(
    "rpc_actualizar_estado_carga_productor",
    {
      p_id_carga: parsed.data.id_carga,
      p_estado: parsed.data.estado,
    }
  );

  if (error) {
    const mensajeRpc = String(error.message ?? "");
    const faltaMigracion =
      error.code === "PGRST202" ||
      mensajeRpc.includes("rpc_actualizar_estado_carga_productor");
    return {
      ok: false,
      mensaje: faltaMigracion
        ? "Falta aplicar la migración sql/30_recogida_sin_ruta.sql (y previamente sql/27_estado_carga_productor.sql) en Supabase."
        : mensajeRpc || "No se pudo actualizar el estado de la carga.",
    };
  }

  revalidatePath("/usuario/cargas");
  revalidatePath("/usuario/rutas");
  revalidatePath("/usuario/dashboard");
  revalidatePath("/admin/cargas");
  revalidatePath("/admin/rutas");
  revalidatePath("/admin/dashboard");
  return {
    ok: true,
    mensaje: `Carga marcada como ${parsed.data.estado}.`,
  };
}
