import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { RolUsuario } from "@/lib/types/dominio";

export interface PerfilUsuario {
  id: string;
  correo: string;
  nombre: string | null;
  rol: RolUsuario;
  id_productor: number | null;
  activo: boolean;
}

/**
 * Valida que una ruta de redirección sea interna y relativa (previene open redirect).
 * Rechaza URLs absolutas, esquemas externos o rutas que inicien con "//".
 */
export function validarRutaInterna(
  ruta: string | null | undefined,
  respaldo = "/"
): string {
  if (!ruta || typeof ruta !== "string") {
    return respaldo;
  }
  const limpia = ruta.trim();
  if (
    !limpia.startsWith("/") ||
    limpia.startsWith("//") ||
    limpia.includes("://") ||
    limpia.includes("\\") ||
    /[\u0000-\u001F\u007F]/.test(limpia)
  ) {
    return respaldo;
  }
  return limpia;
}

/**
 * Traduce errores de autenticación de Supabase a mensajes seguros en español.
 */
export function authErrorMessage(error: unknown): string {
  const mensaje =
    error && typeof error === "object" && "message" in error
      ? String((error as { message: unknown }).message).toLowerCase()
      : "";

  if (mensaje.includes("invalid login credentials")) {
    return "Correo o contraseña incorrectos.";
  }
  if (mensaje.includes("email not confirmed")) {
    return "Debes confirmar tu correo electrónico antes de iniciar sesión.";
  }
  if (mensaje.includes("user already registered")) {
    return "Ya existe una cuenta registrada con ese correo electrónico.";
  }
  if (mensaje.includes("expired") || mensaje.includes("jwt")) {
    return "Tu sesión ha expirado. Vuelve a iniciar sesión.";
  }
  if (mensaje.includes("rate limit")) {
    return "Demasiados intentos. Espera unos minutos antes de volver a intentar.";
  }
  return "No se pudo completar la autenticación. Intenta nuevamente.";
}

/**
 * Obtiene el usuario autenticado en el servidor validando el token contra Supabase Auth.
 * Nunca confía en localStorage ni en getSession() sin verificación.
 */
export async function getCurrentUser(): Promise<User | null> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return null;
    }
    return user;
  } catch {
    return null;
  }
}

/**
 * Obtiene el perfil y rol del usuario autenticado desde public.perfiles en servidor.
 * Retorna null si no hay sesión válida, si la sesión expiró o si no existe perfil.
 */
export async function getCurrentProfile(): Promise<PerfilUsuario | null> {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return null;
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("perfiles")
      .select("id, correo, nombre, rol, id_productor, activo")
      .eq("id", user.id)
      .maybeSingle();

    let perfil = error ? null : data;

    if (!perfil) {
      const { data: asegurado, error: errorAsegurado } = await supabase.rpc(
        "asegurar_perfil_actual"
      );
      if (errorAsegurado || !asegurado) {
        return null;
      }
      perfil = asegurado;
    }

    if (!perfil) {
      return null;
    }

    // Una cuenta desactivada pierde acceso incluso si conserva un token válido.
    if (perfil.activo === false) {
      return null;
    }

    const rol: RolUsuario =
      perfil.rol === "administrador" ? "administrador" : "usuario";

    return {
      id: String(perfil.id),
      correo: String(perfil.correo ?? user.email ?? ""),
      nombre: perfil.nombre ? String(perfil.nombre) : null,
      rol,
      id_productor:
        typeof perfil.id_productor === "number" ? perfil.id_productor : null,
      activo: perfil.activo !== false,
    };
  } catch {
    return null;
  }
}

/**
 * Verifica en servidor que exista sesión válida, perfil y rol requerido.
 */
export async function requireRole(
  rolRequerido: RolUsuario
): Promise<
  | { autorizado: true; perfil: PerfilUsuario }
  | { autorizado: false; motivo: "no_autenticado" | "sin_perfil" | "rol_incorrecto" }
> {
  const user = await getCurrentUser();
  if (!user) {
    return { autorizado: false, motivo: "no_autenticado" };
  }

  const perfil = await getCurrentProfile();
  if (!perfil) {
    return { autorizado: false, motivo: "sin_perfil" };
  }

  if (perfil.rol !== rolRequerido) {
    return { autorizado: false, motivo: "rol_incorrecto" };
  }

  return { autorizado: true, perfil };
}
