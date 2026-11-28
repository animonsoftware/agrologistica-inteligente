import { z } from "zod";

const esquemaConfigSupabase = z.object({
  url: z
    .string({ error: "Falta la variable NEXT_PUBLIC_SUPABASE_URL." })
    .trim()
    .min(1, "La variable NEXT_PUBLIC_SUPABASE_URL no puede estar vacía.")
    .url("NEXT_PUBLIC_SUPABASE_URL debe ser una URL válida."),
  anonKey: z
    .string({ error: "Falta la variable NEXT_PUBLIC_SUPABASE_ANON_KEY." })
    .trim()
    .min(1, "La variable NEXT_PUBLIC_SUPABASE_ANON_KEY no puede estar vacía."),
});

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

/**
 * Lee y valida las variables públicas de Supabase desde process.env.
 * Lanza un error descriptivo en español sin exponer valores secretos.
 */
export function getSupabaseConfig(): SupabaseConfig {
  const resultado = esquemaConfigSupabase.safeParse({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });

  if (!resultado.success) {
    const detalle = resultado.error.issues
      .map((issue) => issue.message)
      .join(" ");
    throw new Error(
      `Configuración de Supabase inválida o incompleta. ${detalle}`
    );
  }

  return resultado.data;
}
