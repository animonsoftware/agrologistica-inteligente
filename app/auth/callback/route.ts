import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { validarRutaInterna } from "@/lib/auth";

interface PerfilCallback {
  rol: string;
  activo?: boolean | null;
}

async function leerCookies() {
  try {
    return (await cookies()).getAll();
  } catch {
    return [];
  }
}

function redirigir(
  origen: string,
  ruta: string,
  cookiesExchange: Awaited<ReturnType<typeof leerCookies>>
): NextResponse {
  const respuesta = NextResponse.redirect(`${origen}${ruta}`);
  cookiesExchange.forEach((cookie) => {
    respuesta.cookies.set(cookie);
  });
  return respuesta;
}

export async function GET(request: NextRequest) {
  const { searchParams, origin: origen } = new URL(request.url);
  const code = searchParams.get("code");
  const next = validarRutaInterna(searchParams.get("next"), "");

  const cookiesPrevias = await leerCookies();
  const valoresPrevios = new Map<string, string>(
    cookiesPrevias.map((cookie): [string, string] => [cookie.name, cookie.value])
  );
  let cookiesExchange: Awaited<ReturnType<typeof leerCookies>> = [];

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);

    cookiesExchange = (await leerCookies()).filter(
      (cookie) => valoresPrevios.get(cookie.name) !== cookie.value
    );

    if (!error && data?.user) {
      // Flujo de recuperación de contraseña
      if (next === "/restablecer") {
        return redirigir(origen, "/restablecer", cookiesExchange);
      }

      // Consultar rol real en servidor desde public.perfiles
      const { data: perfilInicial, error: errorPerfil } = await supabase
        .from("perfiles")
        .select("rol, activo")
        .eq("id", data.user.id)
        .maybeSingle();

      let perfil: PerfilCallback | null = null;

      if (
        !errorPerfil &&
        perfilInicial &&
        typeof perfilInicial === "object" &&
        "rol" in perfilInicial
      ) {
        const datos = perfilInicial as { rol: unknown; activo?: unknown };
        perfil = {
          rol: String(datos.rol),
          activo: typeof datos.activo === "boolean" ? datos.activo : true,
        };
      }

      // Si el perfil aún no existe (p. ej. trigger pendiente), intentar auto-provisión segura con rol 'usuario'
      let falloRpc = false;

      if (!perfil && typeof supabase.rpc === "function") {
        const { data: asegurado, error: errorRpc } = await supabase.rpc(
          "asegurar_perfil_actual"
        );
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
        return redirigir(origen, "/login?error=usuario_inactivo", cookiesExchange);
      }

      if (!perfil) {
        const errorPerfilUrl = falloRpc
          ? "/login?error=perfil_rpc_error"
          : "/login?error=perfil_no_encontrado";
        return redirigir(origen, errorPerfilUrl, cookiesExchange);
      }

      if (perfil.rol === "administrador") {
        const destinoAdmin =
          next && !next.startsWith("/usuario") && next !== "/"
            ? next
            : "/admin/dashboard";
        return redirigir(origen, destinoAdmin, cookiesExchange);
      }

      // Cualquier cuenta nueva (incluida Google OAuth) tiene rol='usuario'
      const destinoUsuario =
        next && !next.startsWith("/admin") && next !== "/"
          ? next
          : "/usuario/dashboard";
      return redirigir(origen, destinoUsuario, cookiesExchange);
    }
  }

  return redirigir(origen, "/login?error=oauth_error", cookiesExchange);
}
