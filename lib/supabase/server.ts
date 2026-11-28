import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabaseConfig } from "@/lib/supabase/config";

/**
 * Crea un cliente Supabase para Server Components, Server Actions y Route Handlers.
 * Gestiona las cookies de sesión mediante next/headers (Next.js 16 async cookies).
 */
export async function createClient() {
  const cookieStore = await cookies();
  const { url, anonKey } = getSupabaseConfig();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // En Server Components de solo lectura Next.js impide mutar cookies;
          // proxy.ts se encarga del refresco en la respuesta HTTP.
        }
      },
    },
  });
}
