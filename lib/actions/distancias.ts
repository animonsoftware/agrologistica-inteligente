"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { esquemaDistancia } from "@/lib/validations/modulos";
import type { EstadoAccion } from "./comunidades";

export async function crearDistancia(
  _estado: EstadoAccion,
  datos: FormData
): Promise<EstadoAccion> {
  const auth = await requireRole("administrador");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };

  const parsed = esquemaDistancia.safeParse({
    id_origen: datos.get("id_origen"),
    id_destino: datos.get("id_destino"),
    distancia_km: datos.get("distancia_km"),
    tiempo_min: datos.get("tiempo_min") || null,
  });
  if (!parsed.success) {
    return { ok: false, mensaje: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("distancia").insert(parsed.data);
  if (error) return { ok: false, mensaje: "Error al guardar distancia: " + error.message };

  revalidatePath("/admin/distancias");
  return { ok: true, mensaje: "Arco de distancia registrado correctamente." };
}

export async function editarDistancia(
  id: number,
  _estado: EstadoAccion,
  datos: FormData
): Promise<EstadoAccion> {
  const auth = await requireRole("administrador");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };

  const parsed = esquemaDistancia.safeParse({
    id_origen: datos.get("id_origen"),
    id_destino: datos.get("id_destino"),
    distancia_km: datos.get("distancia_km"),
    tiempo_min: datos.get("tiempo_min") || null,
  });
  if (!parsed.success) {
    return { ok: false, mensaje: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("distancia")
    .update(parsed.data)
    .eq("id_distancia", id);
  if (error) return { ok: false, mensaje: "Error al actualizar distancia: " + error.message };

  revalidatePath("/admin/distancias");
  return { ok: true, mensaje: "Arco de distancia actualizado." };
}

export async function eliminarDistancia(id: number): Promise<EstadoAccion> {
  const auth = await requireRole("administrador");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };

  const supabase = await createClient();
  const { error } = await supabase.from("distancia").delete().eq("id_distancia", id);
  if (error) return { ok: false, mensaje: "Error al eliminar: " + error.message };

  revalidatePath("/admin/distancias");
  return { ok: true, mensaje: "Arco eliminado." };
}

const esquemaDistanciaProductorCentro = z.object({
  id_centro: z.coerce.number().int().positive("Selecciona un centro de acopio."),
  distancia_km: z.coerce
    .number()
    .positive("La distancia debe ser mayor a 0 km.")
    .max(5000, "La distancia máxima permitida es 5000 km."),
  tiempo_min: z
    .union([
      z.literal(""),
      z.null(),
      z.coerce.number().int().positive("El tiempo debe ser mayor a 0 min."),
    ])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
  bidireccional: z.boolean().default(true),
});

const esquemaEditarDistanciaProductor = z.object({
  id_distancia: z.coerce.number().int().positive("ID de distancia inválido."),
  distancia_km: z.coerce
    .number()
    .positive("La distancia debe ser mayor a 0 km.")
    .max(5000, "La distancia máxima permitida es 5000 km."),
  tiempo_min: z
    .union([
      z.literal(""),
      z.null(),
      z.coerce.number().int().positive("El tiempo debe ser mayor a 0 min."),
    ])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
});

/**
 * Permite al productor registrar o actualizar la distancia manual entre un
 * centro de acopio activo y su propia comunidad (en ambos sentidos por defecto).
 */
export async function guardarMiDistanciaCentro(
  _estado: EstadoAccion,
  datos: FormData
): Promise<EstadoAccion> {
  const auth = await requireRole("usuario");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };
  if (!auth.perfil.id_productor) {
    return {
      ok: false,
      mensaje: "Tu cuenta aún no tiene un productor vinculado.",
    };
  }

  const bidireccionalRaw = datos.get("bidireccional");
  const parsed = esquemaDistanciaProductorCentro.safeParse({
    id_centro: datos.get("id_centro"),
    distancia_km: datos.get("distancia_km"),
    tiempo_min: datos.get("tiempo_min") ?? null,
    bidireccional:
      bidireccionalRaw === null ? true : bidireccionalRaw === "on" || bidireccionalRaw === "true",
  });

  if (!parsed.success) {
    return {
      ok: false,
      mensaje: parsed.error.issues[0]?.message ?? "Datos inválidos.",
    };
  }

  const supabase = await createClient();

  const [{ data: productor, error: errProd }, { data: centro, error: errCentro }] =
    await Promise.all([
      supabase
        .from("productor")
        .select("id_comunidad, activo")
        .eq("id_productor", auth.perfil.id_productor)
        .maybeSingle(),
      supabase
        .from("centro_acopio")
        .select("id_centro, nombre, id_comunidad, activo")
        .eq("id_centro", parsed.data.id_centro)
        .maybeSingle(),
    ]);

  if (errProd || !productor || !productor.activo) {
    return {
      ok: false,
      mensaje: "No se pudo verificar tu perfil de productor activo.",
    };
  }
  if (!productor.id_comunidad) {
    return {
      ok: false,
      mensaje: "Completa tu comunidad en Mi perfil antes de registrar distancias.",
    };
  }
  if (errCentro || !centro || !centro.activo) {
    return {
      ok: false,
      mensaje: "El centro de acopio seleccionado no está activo.",
    };
  }

  const idComunidadProductor = Number(productor.id_comunidad);
  const idComunidadCentro = Number(centro.id_comunidad);

  if (idComunidadProductor === idComunidadCentro) {
    return {
      ok: false,
      mensaje:
        "Tu comunidad coincide con la sede del centro de acopio (distancia implícita 0 km); no requiere registro en la matriz.",
    };
  }

  const direcciones = parsed.data.bidireccional
    ? [
        { id_origen: idComunidadCentro, id_destino: idComunidadProductor },
        { id_origen: idComunidadProductor, id_destino: idComunidadCentro },
      ]
    : [{ id_origen: idComunidadCentro, id_destino: idComunidadProductor }];

  const filtroDirecciones = direcciones
    .map((d) => `and(id_origen.eq.${d.id_origen},id_destino.eq.${d.id_destino})`)
    .join(",");

  const { data: existentes, error: errExistentes } = await supabase
    .from("distancia")
    .select("id_origen, id_destino, fuente")
    .or(filtroDirecciones);

  if (errExistentes) {
    return {
      ok: false,
      mensaje: "No se pudieron verificar las distancias existentes. Intenta nuevamente.",
    };
  }

  const noManual = (existentes ?? []).find(
    (d) => (d.fuente ?? "manual") !== "manual"
  );
  if (noManual) {
    return {
      ok: false,
      mensaje:
        `Esa distancia ya fue registrada con fuente "${noManual.fuente}" ` +
        "(por ejemplo, por el administrador). Solo puedes modificar distancias manuales; " +
        "solicita una nueva sincronización si necesitas actualizarla.",
    };
  }

  const ahora = new Date().toISOString();
  const filas = [
    {
      id_origen: idComunidadCentro,
      id_destino: idComunidadProductor,
      distancia_km: parsed.data.distancia_km,
      tiempo_min: parsed.data.tiempo_min,
      fuente: "manual",
      actualizado_en: ahora,
    },
  ];

  if (parsed.data.bidireccional) {
    filas.push({
      id_origen: idComunidadProductor,
      id_destino: idComunidadCentro,
      distancia_km: parsed.data.distancia_km,
      tiempo_min: parsed.data.tiempo_min,
      fuente: "manual",
      actualizado_en: ahora,
    });
  }

  const { error } = await supabase
    .from("distancia")
    .upsert(filas, { onConflict: "id_origen,id_destino" });

  if (error) {
    return {
      ok: false,
      mensaje: "Error al guardar la distancia: " + error.message,
    };
  }

  revalidatePath("/usuario/distancias");
  revalidatePath("/usuario/optimizar");
  revalidatePath("/usuario/rutas");
  revalidatePath("/admin/distancias");

  return {
    ok: true,
    mensaje: parsed.data.bidireccional
      ? "Distancia guardada en ambos sentidos (ida y vuelta) correctamente."
      : "Distancia de ida guardada correctamente.",
  };
}

/**
 * Permite al productor editar una distancia existente vinculada a su comunidad.
 */
export async function editarMiDistancia(
  _estado: EstadoAccion,
  datos: FormData
): Promise<EstadoAccion> {
  const auth = await requireRole("usuario");
  if (!auth.autorizado) return { ok: false, mensaje: "No autorizado." };
  if (!auth.perfil.id_productor) {
    return { ok: false, mensaje: "Tu cuenta no tiene un productor vinculado." };
  }

  const parsed = esquemaEditarDistanciaProductor.safeParse({
    id_distancia: datos.get("id_distancia"),
    distancia_km: datos.get("distancia_km"),
    tiempo_min: datos.get("tiempo_min") ?? null,
  });

  if (!parsed.success) {
    return {
      ok: false,
      mensaje: parsed.error.issues[0]?.message ?? "Datos inválidos.",
    };
  }

  const supabase = await createClient();
  const [{ data: productor }, { data: actual }] = await Promise.all([
    supabase
      .from("productor")
      .select("id_comunidad")
      .eq("id_productor", auth.perfil.id_productor)
      .maybeSingle(),
    supabase
      .from("distancia")
      .select("id_distancia, id_origen, id_destino, fuente")
      .eq("id_distancia", parsed.data.id_distancia)
      .maybeSingle(),
  ]);

  const idComunidad = Number(productor?.id_comunidad ?? 0);
  if (
    !actual ||
    !idComunidad ||
    (actual.id_origen !== idComunidad && actual.id_destino !== idComunidad)
  ) {
    return {
      ok: false,
      mensaje: "Solo puedes editar distancias vinculadas a tu propia comunidad.",
    };
  }

  if ((actual.fuente ?? "manual") !== "manual") {
    return {
      ok: false,
      mensaje:
        `Solo puedes editar distancias de fuente manual. Esta fue registrada con fuente "${actual.fuente}" ` +
        "por el administrador; solicita una nueva sincronización si necesitas cambiarla.",
    };
  }

  const { error } = await supabase
    .from("distancia")
    .update({
      distancia_km: parsed.data.distancia_km,
      tiempo_min: parsed.data.tiempo_min,
      fuente: "manual",
      actualizado_en: new Date().toISOString(),
    })
    .eq("id_distancia", parsed.data.id_distancia);

  if (error) {
    return {
      ok: false,
      mensaje: "Error al actualizar la distancia: " + error.message,
    };
  }

  revalidatePath("/usuario/distancias");
  revalidatePath("/usuario/optimizar");
  revalidatePath("/usuario/rutas");
  revalidatePath("/admin/distancias");
  return { ok: true, mensaje: "Distancia actualizada correctamente." };
}
