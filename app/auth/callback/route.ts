import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { validarRutaInterna } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = validarRutaInterna(searchParams.get("next"), "");

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error && data?.user) {
      // Flujo de recuperación de contraseña
      if (next === "/restablecer") {
        return NextResponse.redirect(`${origin}/restablecer`);
      }

      // Consultar rol real en servidor desde public.perfiles
      let { data: perfil } = await supabase
        .from("perfiles")
        .select("rol")
        .eq("id", data.user.id)
        .maybeSingle();

      // Si el perfil aún no existe (p. ej. trigger pendiente), intentar auto-provisión segura con rol 'usuario'
      if (!perfil && typeof supabase.rpc === "function") {
        const { data: asegurado } = await supabase.rpc("asegurar_perfil_actual");
        if (asegurado && typeof asegurado === "object" && "rol" in asegurado) {
          perfil = { rol: String((asegurado as { rol: unknown }).rol) };
        }
      }

      if (!perfil) {
        return NextResponse.redirect(`${origin}/login?error=perfil_no_encontrado`);
      }

      if (perfil.rol === "administrador") {
        const destinoAdmin =
          next && !next.startsWith("/usuario") && next !== "/"
            ? next
            : "/admin/dashboard";
        return NextResponse.redirect(`${origin}${destinoAdmin}`);
      }

      // Cualquier cuenta nueva (incluida Google OAuth) tiene rol='usuario'
      const destinoUsuario =
        next && !next.startsWith("/admin") && next !== "/"
          ? next
          : "/usuario/dashboard";
      return NextResponse.redirect(`${origin}${destinoUsuario}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=oauth_error`);
}
