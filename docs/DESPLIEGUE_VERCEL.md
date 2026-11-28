# Guía de preparación y despliegue en Vercel

> Este documento describe la configuración de runtime, WASM, límites de duración y variables de entorno por ambiente antes de desplegar AgroLogística Inteligente en Vercel.

---

## 1. Runtime de Next.js y compatibilidad HiGHS / WASM

- **Runtime utilizado:** **Node.js Server Runtime** (por defecto en Next.js 16 cuando `cacheComponents: true` está activo en `next.config.ts`).
- **Por qué NO Edge Runtime:** `highs` utiliza `highs.wasm` (~3.98 MB). Edge Runtime no soporta binarios WASM de este tamaño ni acceso estándar de Node.js al sistema de archivos.
- **Output File Tracing (`next.config.ts`):**
  - `serverExternalPackages: ["highs"]` evita que webpack/Turbopack empaquete el cargador JS de HiGHS rompiendo la ruta relativa a `highs.wasm`.
  - `outputFileTracingIncludes` fuerza la inclusión de `./node_modules/highs/build/**/*` dentro del trace serverless de `/api/optimizar`.

---

## 2. Límites de duración (`maxDuration`) según plan de Vercel

Bajo **Fluid Compute** (habilitado por defecto en Vercel):
- **Plan Hobby:** límite máximo vigente de **300 segundos** (5 minutos) y hasta **2 GB** de memoria por función.
- **Plan Pro:** límite máximo estándar de **800 segundos** y hasta **4 GB** de memoria.

Para operar de forma segura dentro del límite vigente incluso en plan Hobby (o configuraciones conservadoras de 60s), `vercel.json` fija:

| Route Handler | `maxDuration` | Justificación |
|---|---|---|
| `app/api/optimizar/route.ts` | `60 s` | El solver MILP acota `time_limit_seg` a un máximo de `55 s`, dejando `5 s` de margen para consultas Supabase, validación y fallback heurístico. |
| `app/api/planes/[id]/informe/route.ts` | `30 s` | Generación DOCX (`docx`) o TXT UTF-8 en memoria desde snapshot histórico. |
| `app/api/planes/aprobar/route.ts` | `30 s` | Ejecución de RPC transaccional `rpc_aprobar_plan_rutas` en Supabase. |
| `app/api/distancias/sincronizar/route.ts` | `30 s` | Consulta externa a OpenRouteService / importación CSV. |

> Si la aplicación escala a instancias CVRP grandes que requieran más tiempo, debe ejecutarse desde un worker dedicado fuera del request HTTP o aumentar `maxDuration` dentro del límite del plan activo.

---

## 3. Variables de entorno por entorno

Configurar en **Vercel → Project Settings → Environment Variables** diferenciando cada ambiente:

| Variable | Tipo | Local (`.env.local`) | Preview (Vercel) | Production (Vercel) | Notas de seguridad |
|---|---|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Pública | URL proyecto dev/demo | URL proyecto staging/demo | URL proyecto prod | Segura para cliente; protegida por Auth/RLS. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Pública | Anon key dev/demo | Anon key staging/demo | Anon key prod | Nunca usar `service_role` aquí. |
| `NEXT_PUBLIC_APP_URL` | Pública / OAuth | `http://localhost:3000` | URL Preview (`https://...vercel.app`) | Dominio de producción (`https://...`) | Debe coincidir con Redirect URLs en Supabase Auth. |
| `OPENROUTESERVICE_API_KEY` | **Solo servidor** | Clave ORS dev (opcional) | Clave ORS preview (opcional) | Clave ORS prod | **Sin prefijo `NEXT_PUBLIC_`**. Leída solo en `lib/geo/openrouteservice.ts`. |

### Secretos que NO deben agregarse al proyecto Next.js
- **`SUPABASE_SERVICE_ROLE_KEY`**: no se usa en esta aplicación ni debe exponerse en Vercel Frontend/Client.
- **Google OAuth Client Secret**: se configura exclusivamente en el dashboard de **Supabase Auth (Providers → Google)**, nunca en variables de entorno de Next.js.

---

## 4. Checklist previo al despliegue

1. Ejecutar las migraciones `sql/01` a `sql/12` en el proyecto Supabase destino (y `sql/13` solo en entorno DEMO separado).
2. Configurar en Supabase Auth → URL Configuration las URLs de redirección (`/auth/callback` y `/restablecer`) para el dominio de Vercel.
3. Verificar localmente `npm run lint`, `npm run typecheck`, `npm run test` y `npm run build`.
4. Confirmar que `highs.wasm` aparece en `.next/server/app/api/optimizar/route.js.nft.json` y que no hay secretos en `.next/static/`.
