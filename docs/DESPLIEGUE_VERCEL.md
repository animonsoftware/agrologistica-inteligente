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
| `NEXT_PUBLIC_APP_URL` | Pública / OAuth | `http://localhost:3000` | URL Preview (`https://...vercel.app`) | Dominio de producción (`https://...`) | Debe coincidir con Site URL y Redirect URLs en Supabase Auth. |
| `OPENROUTESERVICE_API_KEY` | **Solo servidor** | Clave ORS dev (opcional) | Clave ORS preview (opcional) | Clave ORS prod | **Sin prefijo `NEXT_PUBLIC_`**. Leída solo en `lib/geo/openrouteservice.ts`. |
| `SUPABASE_SERVICE_ROLE_KEY` | **Solo servidor** | Clave de servicio dev | Clave de servicio staging | Clave de servicio prod | **Sin prefijo `NEXT_PUBLIC_`**. La consume `lib/supabase/admin.ts` en Server Actions; nunca se pasa al navegador ni se registra en logs. |

`lib/supabase/admin.ts` crea el cliente con `createClient` de `@supabase/supabase-js` de forma diferida y lanza un error claro si falta `SUPABASE_SERVICE_ROLE_KEY`. El valor de ejemplo en `.env.example` es ficticio; los valores reales solo viven en `.env.local` (no versionado) y en la configuración del servidor de Vercel.

### Secretos que NO deben exponerse al cliente

- **`SUPABASE_SERVICE_ROLE_KEY`**: sí se configura en Vercel, pero únicamente como variable de servidor. Nunca con prefijo `NEXT_PUBLIC_`, nunca en props, logs ni bundles.
- **Google OAuth Client Secret**: se configura exclusivamente en el dashboard de **Supabase Auth (Providers → Google)**, nunca en variables de entorno de Next.js.

---

## 4. Callback de Google OAuth

1. Habilita Google en **Supabase Auth → Providers → Google** y carga Client ID / Client Secret de Google.
2. En **Supabase Auth → URL Configuration**, define:
   - Site URL = valor de `NEXT_PUBLIC_APP_URL`.
   - Redirect URLs = `<APP_URL>/auth/callback`, `<APP_URL>/restablecer` y las equivalentes de preview.
3. En Google Cloud, agrega como URI de redirección autorizada la URL de callback de Supabase (`https://<ref-proyecto>.supabase.co/auth/v1/callback`).
4. `app/auth/callback/route.ts` intercambia el código PKCE, copia las cookies refrescadas en la redirección y valida el perfil en `public.perfiles`. Los perfiles inactivos se envían a `/login?error=usuario_inactivo`.

---

## 5. Migraciones SQL y administrador

Ejecutar en el proyecto Supabase destino, en orden: `sql/01` → `sql/17`.

- `sql/13_seed_demo.sql` y `sql/14_limpiar_demo.sql`: solo entorno DEMO separado.
- `sql/15_reparar_perfiles_faltantes.sql`: repara perfiles ausentes y reaplica el trigger.
- `sql/16_asegurar_perfil_actual.sql`: RPC de auto-provisión segura.
- `sql/17_gestion_usuarios_administrador.sql`: columna `perfiles.activo`, RPC `vincular_productor_usuario` y revocación de `UPDATE (id_productor)` a `authenticated`. Sin esta migración, `/admin/administracion` no puede operar.

El primer administrador se promueve manualmente en SQL Editor; el trigger de registro siempre crea perfiles con rol `usuario`:

```sql
UPDATE public.perfiles
SET rol = 'administrador'
WHERE correo = 'administrador@ejemplo.com';
```

---

## 6. Checklist previo al despliegue

1. Ejecutar las migraciones `sql/01` a `sql/17` en el proyecto Supabase destino (excluyendo `13`/`14` fuera de DEMO).
2. Configurar las cinco variables de entorno listadas, con `SUPABASE_SERVICE_ROLE_KEY` solo en servidor.
3. Configurar Site URL, Redirect URLs y el proveedor Google según la sección 4.
4. Promover manualmente al menos una cuenta a `administrador` y comprobar que `/admin/administracion` muestra el estado `Activo`/`Inactivo`.
5. Verificar localmente `npm run lint`, `npm run typecheck`, `npm run test` y `npm run build`.
6. Confirmar que `highs.wasm` aparece en `.next/server/app/api/optimizar/route.js.nft.json` y que no hay secretos en `.next/static/`.
