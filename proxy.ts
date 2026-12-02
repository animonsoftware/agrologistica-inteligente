import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { validarRutaInterna } from "@/lib/auth";

interface PerfilGuard {
  rol: string;
  activo?: boolean | null;
}

function copiarCookies(origen: NextResponse, destino: NextResponse): NextResponse {
  origen.cookies.getAll().forEach((cookie) => {
    destino.cookies.set(cookie);
  });
  return destino;
}

function redirigir(url: URL, response: NextResponse): NextResponse {
  return copiarCookies(response, NextResponse.redirect(url));
}

/**
 * Guard de rutas y refresco de sesión SSR para Next.js 16.
 * Protege /admin/* y /usuario/* validando el token con getUser() y el rol en public.perfiles.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const { url, anonKey } = getSupabaseConfig();

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  const { pathname } = request.nextUrl;
  const esRutaAdmin = pathname.startsWith("/admin");
  const esRutaUsuario = pathname.startsWith("/usuario");

  // Validar siempre con getUser() (refresca sesión si corresponde y verifica el token)
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (!esRutaAdmin && !esRutaUsuario) {
    return response;
  }

  if (authError || !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", validarRutaInterna(pathname, "/"));
    if (authError) {
      loginUrl.searchParams.set("error", "sesion_expirada");
    }
    return redirigir(loginUrl, response);
  }

  const { data: perfilInicial, error: errorPerfil } = await supabase
    .from("perfiles")
    .select("rol, activo")
    .eq("id", user.id)
    .maybeSingle();

  let perfil: PerfilGuard | null = null;

  if (!errorPerfil && perfilInicial && typeof perfilInicial === "object" && "rol" in perfilInicial) {
    const datos = perfilInicial as { rol: unknown; activo?: unknown };
    perfil = {
      rol: String(datos.rol),
      activo: typeof datos.activo === "boolean" ? datos.activo : true,
    };
  }

  let falloRpc = false;

  if (!perfil && typeof supabase.rpc === "function") {
    const { data: asegurado, error: errorRpc } = await supabase.rpc("asegurar_perfil_actual");
    if (errorRpc) {
      falloRpc = true;
    }
    if (asegurado && typeof asegurado === "object" && "rol" in asegurado) {
      const datos = asegurado as { rol: unknown; activo?: unknown };
      perfil = {
        rol: String(datos.rol),
        activo: typeof datos.activo === "boolean" ? datos.activo : true,
      };
    }
  }

  if (perfil?.activo === false) {
    const inactivoUrl = request.nextUrl.clone();
    inactivoUrl.pathname = "/login";
    inactivoUrl.search = "";
    inactivoUrl.searchParams.set("error", "usuario_inactivo");
    return redirigir(inactivoUrl, response);
  }

  if (!perfil) {
    const errorUrl = request.nextUrl.clone();
    errorUrl.pathname = "/login";
    errorUrl.search = "";
    errorUrl.searchParams.set(
      "error",
      falloRpc ? "perfil_rpc_error" : "perfil_no_encontrado"
    );
    return redirigir(errorUrl, response);
  }

  if (esRutaAdmin && perfil.rol !== "administrador") {
    const usuarioUrl = request.nextUrl.clone();
    usuarioUrl.pathname = "/usuario/dashboard";
    usuarioUrl.search = "";
    return redirigir(usuarioUrl, response);
  }

  // Optimización y costos se movieron al panel del productor. Se conservan las
  // páginas por compatibilidad, pero no se navegan desde el panel admin.
  if (esRutaAdmin && perfil.rol === "administrador") {
    const esRutaOculta =
      pathname === "/admin/optimizar" ||
      pathname.startsWith("/admin/optimizar/") ||
      pathname === "/admin/costos" ||
      pathname.startsWith("/admin/costos/");

    if (esRutaOculta) {
      const panelUrl = request.nextUrl.clone();
      panelUrl.pathname = "/admin/dashboard";
      panelUrl.search = "";
      return redirigir(panelUrl, response);
    }
  }

  if (esRutaUsuario && perfil.rol !== "usuario") {
    const adminUrl = request.nextUrl.clone();
    adminUrl.pathname = "/admin/dashboard";
    adminUrl.search = "";
    return redirigir(adminUrl, response);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
