import "server-only";

import {
  createClient as createSupabaseClient,
  type SupabaseClient,
} from "@supabase/supabase-js";
import { getSupabaseConfig } from "@/lib/supabase/config";

let clienteAdmin: SupabaseClient | null = null;

export function getAdminClient(): SupabaseClient {
  if (clienteAdmin) {
    return clienteAdmin;
  }

  const claveServicio = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!claveServicio) {
    throw new Error(
      "Falta la variable SUPABASE_SERVICE_ROLE_KEY en el entorno del servidor. Configúrala sin el prefijo NEXT_PUBLIC."
    );
  }

  const { url } = getSupabaseConfig();

  clienteAdmin = createSupabaseClient(url, claveServicio, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  return clienteAdmin;
}
