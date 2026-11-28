import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { validarRutaInterna } from "@/lib/auth";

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
    return NextResponse.redirect(loginUrl);
  }

  const { data: perfilInicial, error: perfilError } = await supabase
    .from("perfiles")
    .select("rol")
    .eq("id", user.id)
    .maybeSingle();

  let perfil = perfilError ? null : perfilInicial;

  if (!perfil && typeof supabase.rpc === "function") {
    const { data: asegurado } = await supabase.rpc("asegurar_perfil_actual");
    if (asegurado && typeof asegurado === "object" && "rol" in asegurado) {
      perfil = { rol: String((asegurado as { rol: unknown }).rol) };
    }
  }

  if (!perfil) {
    const errorUrl = request.nextUrl.clone();
    errorUrl.pathname = "/login";
    errorUrl.searchParams.set("error", "perfil_no_encontrado");
    return NextResponse.redirect(errorUrl);
  }

  if (esRutaAdmin && perfil.rol !== "administrador") {
    const usuarioUrl = request.nextUrl.clone();
    usuarioUrl.pathname = "/usuario/dashboard";
    usuarioUrl.search = "";
    return NextResponse.redirect(usuarioUrl);
  }

  if (esRutaUsuario && perfil.rol !== "usuario") {
    const adminUrl = request.nextUrl.clone();
    adminUrl.pathname = "/admin/dashboard";
    adminUrl.search = "";
    return NextResponse.redirect(adminUrl);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
