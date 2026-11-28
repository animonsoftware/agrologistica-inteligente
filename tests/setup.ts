/**
 * Setup global de Vitest para AgroLogística Inteligente.
 *
 * - Importar aquí cualquier mock global (ej. variables de entorno ficticias).
 * - No importar Supabase real ni secretos; los tests de lib/optimizer son puros.
 */

// Variables de entorno ficticias para pruebas (nunca valores reales)
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://ejemplo.supabase.co";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "clave-de-prueba-ficticia";
