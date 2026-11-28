"use server";

import {
  getCurrentProfile,
  getCurrentUser,
  validarRutaInterna,
} from "@/lib/auth";
import type { RolUsuario } from "@/lib/types/dominio";

export interface ResultadoDestinoAuth {
  autenticado: boolean;
  rol: RolUsuario | null;
  destino: string;
  error?: string;
}

/**
 * Resuelve en servidor el destino tras un inicio de sesión exitoso.
 * Nunca confía en selectores visuales del cliente; siempre consulta public.perfiles.
 */
export async function resolverDestinoPostLogin(
  nextUrl?: string | null
): Promise<ResultadoDestinoAuth> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      autenticado: false,
      rol: null,
      destino: "/login?error=sesion_no_iniciada",
      error: "No se pudo iniciar la sesión. Vuelve a intentarlo.",
    };
  }

  const perfil = await getCurrentProfile();

  if (!perfil) {
    return {
      autenticado: false,
      rol: null,
      destino: "/login?error=perfil_no_encontrado",
      error: "Tu cuenta no tiene un perfil asignado en el sistema.",
    };
  }

  const nextLimpio = validarRutaInterna(nextUrl, "");

  if (perfil.rol === "administrador") {
    const destino =
      nextLimpio && !nextLimpio.startsWith("/usuario")
        ? nextLimpio
        : "/admin/dashboard";
    return {
      autenticado: true,
      rol: "administrador",
      destino,
    };
  }

  // Rol "usuario": nunca puede aterrizar en rutas /admin/* aunque nextUrl lo pida
  const destino =
    nextLimpio && !nextLimpio.startsWith("/admin")
      ? nextLimpio
      : "/usuario/dashboard";

  return {
    autenticado: true,
    rol: "usuario",
    destino,
  };
}
