# Reglas de seguridad

Aplica a autenticación, autorización, variables de entorno, Supabase y manejo de datos sensibles. **Toda regla es obligatoria; una violación es bloqueante.**

---

## Secretos y configuración

- `.env.local` es local y nunca se versiona; solo se documentan nombres en `.env.example`.
- En el cliente solo variables `NEXT_PUBLIC_*`: `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- **Nunca** usar `service_role`, contraseñas de BD ni claves privadas en componentes, props, logs, mensajes de error ni bundles del navegador.
- `getSupabaseConfig()` centraliza la configuración; no leer `process.env` directamente en cada archivo. Si falta una variable, fallar con mensaje claro sin exponer su valor.
- Verificar que el diff no contenga ninguna línea con `service_role`, `secret`, `password` u otras palabras clave de secreto antes de entregar.

---

## Autenticación

- Usar `@supabase/ssr` con cookies. Las cookies de sesión se gestionan únicamente mediante los helpers de Supabase; no manipularlas a mano.
- Para decisiones de sesión usar `supabase.auth.getUser()` (valida el token contra Supabase), **nunca** `getSession()` por sí solo (el token puede estar expirado o manipulado).
- Mantener el flujo OAuth en `app/auth/callback/route.ts` y el cierre de sesión en `app/auth/logout/route.ts`; invalidar la sesión tanto en Supabase como en las cookies locales.
- Los mensajes de error se traducen con `authErrorMessage()` en `lib/auth.ts`; no mostrar stack traces, mensajes crudos de Postgres ni detalles de infraestructura.
- Validar el parámetro `next` de `/login` antes de redirigir: solo rutas internas relativas (`/admin/...`, `/usuario/...`), nunca URLs absolutas externas (open redirect).
- No registrar correos, contraseñas, tokens ni códigos de recuperación en consola o analytics.

---

## Autorización

- `proxy.ts` protege `/admin/*` y `/usuario/*`: sin usuario → `/login?next=…`; sin perfil → página de error; rol incorrecto → dashboard correspondiente.
- El rol se lee **exclusivamente** de `public.perfiles.rol` (`administrador` | `usuario`). Nunca se acepta un rol enviado por el navegador ni calculado desde metadatos del cliente.
- Toda operación sensible (crear/editar rutas, cambiar roles, ver cargas de otros productores) repite la comprobación de sesión y rol en servidor, aunque `proxy.ts` ya cubra la ruta.
- Usar la función `public.es_administrador()` y políticas RLS como última línea de defensa; no depender solo del middleware.
- **El trigger `crear_perfil_auth()` asigna siempre el rol `usuario` por defecto.** El cambio a `administrador` es una acción manual en la base de datos, nunca desde un formulario público.
- Aplicar principio de menor privilegio: `REVOKE ALL ... FROM anon`, permisos mínimos para `authenticated`, `REVOKE UPDATE (rol) ON public.perfiles FROM authenticated`.

---

## Datos y entradas

- RLS activo en **todas** las tablas. Ninguna política usa `USING (true)` para operaciones sensibles sin condición de rol o propiedad.
- **Validar con Zod** toda entrada externa (formularios, query params, body de API route o Server Action) antes de usar los datos.
- Sanitizar cualquier texto antes de renderizarlo; React escapa por defecto, pero nunca usar `dangerouslySetInnerHTML` con datos de usuarios.
- Limitar exposición de datos personales (`ci`, `telefono`, `correo`, `nombre`) a lo estrictamente necesario para el rol.
- No inventar datos de personas reales en datos de ejemplo; usar nombres y coordenadas ficticias.

---

## Checklist obligatorio antes de terminar

- [ ] No hay secretos en el diff ni en logs (buscar `service_role`, `secret`, `password`).
- [ ] Las decisiones de sesión/rol se validan en servidor **y** en RLS.
- [ ] Los errores de autenticación muestran mensajes en español y sin detalles internos.
- [ ] El flujo login → callback → dashboard → logout funciona; también recuperación y restablecimiento.
- [ ] Las rutas `/admin/*` rechazan a `usuario` y las rutas `/usuario/*` rechazan a `administrador`.
- [ ] Toda entrada validada con Zod antes de llegar a Supabase.
