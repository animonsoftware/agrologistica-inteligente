import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseConfig } from "@/lib/supabase/config";

/**
 * Crea un cliente Supabase para componentes del navegador ("use client").
 * Utiliza exclusivamente la clave pública anónima (protegida por RLS).
 * Nunca usar service_role en el navegador.
 */
export function createClient() {
  const { url, anonKey } = getSupabaseConfig();
  return createBrowserClient(url, anonKey);
}
