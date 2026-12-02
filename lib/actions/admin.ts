"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";

export interface EstadoAdmin {
  ok: boolean;
  mensaje: string;
}

const esquemaCrearUsuario = z.object({
  correo: z
    .string()
    .trim()
    .min(1, "Ingresa el correo electrónico.")
    .email("Ingresa un correo electrónico válido."),
  password: z
    .string()
    .min(8, "La contraseña debe tener al menos 8 caracteres."),
  nombre: z
    .string()
    .trim()
    .min(2, "El nombre debe tener al menos 2 caracteres.")
    .max(120, "El nombre no puede superar 120 caracteres.")
    .optional(),
  id_productor: z
    .string()
    .trim()
    .regex(/^\d+$/, "Selecciona un productor válido.")
    .transform((valor) => Number(valor))
    .optional(),
});

const esquemaIdUsuario = z.string().uuid("Identificador de usuario inválido.");
const esquemaIdProductor = z
  .number()
  .int()
  .positive("Selecciona un productor válido.");
const esquemaActivo = z.boolean();

function valorOpcional(valor: FormDataEntryValue | null): string | undefined {
  if (typeof valor !== "string") {
    return undefined;
  }
  const limpio = valor.trim();
  return limpio.length > 0 ? limpio : undefined;
}

function sinPermisos(): EstadoAdmin {
  return { ok: false, mensaje: "No tienes permisos para realizar esta acción." };
}

export async function crearUsuarioProductor(
  _estado: EstadoAdmin,
  datos: FormData
): Promise<EstadoAdmin> {
  const autorizacion = await requireRole("administrador");
  if (!autorizacion.autorizado) {
    return sinPermisos();
  }

  const resultado = esquemaCrearUsuario.safeParse({
    correo: datos.get("correo"),
    password: datos.get("password"),
    nombre: valorOpcional(datos.get("nombre")),
    id_productor: valorOpcional(datos.get("id_productor")),
  });

  if (!resultado.success) {
    return {
      ok: false,
      mensaje: resultado.error.issues[0]?.message ?? "Revisa los datos del formulario.",
    };
  }

  let admin: ReturnType<typeof getAdminClient>;
  try {
    admin = getAdminClient();
  } catch {
    return {
      ok: false,
      mensaje: "Falta la configuración del servidor para crear usuarios.",
    };
  }

  const { data: creado, error: errorCreacion } = await admin.auth.admin.createUser({
    email: resultado.data.correo,
    password: resultado.data.password,
    email_confirm: true,
    user_metadata: { full_name: resultado.data.nombre ?? "" },
  });

  if (errorCreacion || !creado.user) {
    return {
      ok: false,
      mensaje:
        "No se pudo crear la cuenta. Revisa que el correo no esté registrado e intenta nuevamente.",
    };
  }

  if (resultado.data.id_productor !== undefined) {
    const supabase = await createClient();
    const { error: errorVinculo } = await supabase.rpc(
      "vincular_productor_usuario",
      {
        p_usuario: creado.user.id,
        p_id_productor: resultado.data.id_productor,
      }
    );

    if (errorVinculo) {
      await admin.auth.admin.deleteUser(creado.user.id);
      revalidatePath("/admin/administracion");
      return {
        ok: false,
        mensaje:
          "No se pudo vincular el productor. La cuenta creada se eliminó; revisa el productor seleccionado.",
      };
    }
  }

  revalidatePath("/admin/administracion");
  return { ok: true, mensaje: "Usuario creado correctamente." };
}

export async function vincularProductorUsuario(
  userId: string,
  idProductor: number
): Promise<EstadoAdmin> {
  const autorizacion = await requireRole("administrador");
  if (!autorizacion.autorizado) {
    return sinPermisos();
  }

  const usuario = esquemaIdUsuario.safeParse(userId);
  const productor = esquemaIdProductor.safeParse(idProductor);

  if (!usuario.success || !productor.success) {
    return {
      ok: false,
      mensaje: "Revisa el usuario y el productor seleccionados.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("vincular_productor_usuario", {
    p_usuario: usuario.data,
    p_id_productor: productor.data,
  });

  if (error) {
    return {
      ok: false,
      mensaje:
        "No se pudo vincular el productor. Verifica que esté activo y que no tenga otro usuario asignado.",
    };
  }

  revalidatePath("/admin/administracion");
  return { ok: true, mensaje: "Productor vinculado correctamente." };
}

export async function establecerActivoUsuario(
  userId: string,
  activo: boolean
): Promise<EstadoAdmin> {
  const autorizacion = await requireRole("administrador");
  if (!autorizacion.autorizado) {
    return sinPermisos();
  }

  const usuario = esquemaIdUsuario.safeParse(userId);
  const estado = esquemaActivo.safeParse(activo);

  if (!usuario.success || !estado.success) {
    return { ok: false, mensaje: "Solicitud inválida." };
  }

  if (!estado.data && autorizacion.perfil.id === usuario.data) {
    return { ok: false, mensaje: "No puedes desactivar tu propia cuenta." };
  }

  const supabase = await createClient();
  const { error: errorPerfil } = await supabase
    .from("perfiles")
    .update({ activo: estado.data })
    .eq("id", usuario.data);

  if (errorPerfil) {
    return {
      ok: false,
      mensaje: "No se pudo actualizar el estado del perfil.",
    };
  }

  let admin: ReturnType<typeof getAdminClient>;
  try {
    admin = getAdminClient();
  } catch {
    return {
      ok: false,
      mensaje: "Falta la configuración del servidor para gestionar usuarios.",
    };
  }

  const atributosAuth = {
    banned: !estado.data,
    ban_duration: !estado.data ? "876000h" : "none",
  } as unknown as Parameters<typeof admin.auth.admin.updateUserById>[1];

  const { error: errorAuth } = await admin.auth.admin.updateUserById(
    usuario.data,
    atributosAuth
  );

  if (errorAuth) {
    await admin
      .from("perfiles")
      .update({ activo: !estado.data })
      .eq("id", usuario.data);
    return {
      ok: false,
      mensaje: "No se pudo actualizar el acceso de la cuenta.",
    };
  }

  revalidatePath("/admin/administracion");
  return {
    ok: true,
    mensaje: estado.data
      ? "Usuario activado correctamente."
      : "Usuario desactivado correctamente.",
  };
}
