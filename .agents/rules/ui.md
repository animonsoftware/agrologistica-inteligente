# Reglas de interfaz y UX

Stack: Next.js 16 App Router, React 19, Tailwind CSS 4, `lucide-react`. Tokens de color en `app/globals.css`: `--forest`, `--forest-dark`, `--leaf`, `--cream`. Idioma de la interfaz: **español**. **Toda regla es obligatoria.**

---

## Estructura de archivos

- Páginas y layouts en `app/`; componentes interactivos en `components/`; formularios de autenticación en `components/auth/`.
- Server Components por defecto. Añadir `"use client"` solo en componentes con estado, eventos del DOM o hooks del navegador.
- Usar `createClient()` del cliente correcto (`lib/supabase/server.ts` en servidor, `lib/supabase/browser.ts` en cliente). Nunca mezclarlos.
- Los datos mostrados provienen de Supabase o del solver; **no dejar métricas hardcodeadas** (`7`, `9`, `3`) ni enlaces `#` en entregas funcionales.
- Los enlaces de navegación respetan el rol: `/admin/dashboard` para `administrador`, `/usuario/dashboard` para `usuario`.

---

## Validación de formularios

- Toda entrada de formulario pasa por un **schema Zod** (cliente: feedback inmediato; servidor: validación autoritativa).
- Mostrar errores campo por campo en español con mensajes accionables; nunca exponer stack traces ni mensajes de Postgres.
- Usar `authErrorMessage()` de `lib/auth.ts` para errores de autenticación.

---

## Estilo y diseño

- Reutilizar tokens CSS existentes antes de introducir colores nuevos.
- Preferir clases utilitarias de Tailwind; layout responsive mobile-first; probar en móvil, tablet y escritorio.
- Iconos de `lucide-react`; no añadir otras librerías de iconos sin revisar `package.json`.
- Mantener jerarquía visual clara: títulos, estados, tablas/cards legibles y coherencia entre pantallas.
- No crear CSS global nuevo si el mismo resultado se logra con utilidades o variables ya definidas.

---

## Accesibilidad

- Todos los campos tienen `<label>` asociado; botones tienen texto accesible o `aria-label`.
- Foco visible, contraste suficiente (WCAG AA) y navegación por teclado en todos los flujos.
- Las tablas y listados tienen encabezados semánticos (`<th scope>`), estados vacíos y mensaje de "sin datos".
- No usar `dangerouslySetInnerHTML` con datos de usuario.

---

## Estados de UI

Todo formulario (login, registro, recuperación, restablecimiento, creación de carga, generación de ruta) expone:

| Estado | Comportamiento |
|---|---|
| Carga | Botón deshabilitado + indicador visual; sin envío duplicado |
| Error | Mensaje en español accionable; sin detalles técnicos |
| Éxito | Confirmación visible; redirección si aplica |
| Vacío | Mensaje de "sin datos"; nunca tabla vacía sin aviso |

---

## Prohibiciones

- No dejar valores de ejemplo, métricas hardcodeadas ni placeholders de diseño en entregas funcionales.
- No usar colores ni fuentes fuera del sistema de diseño sin revisar `package.json` y `globals.css`.
- No añadir dependencias de mapas, gráficas o iconos sin revisar `package.json` y documentar la decisión.

---

## Verificación obligatoria

- `npm run lint` y `npm run build` sin errores de tipos ni warnings de ESLint.
- Recorrer el flujo completo: `/login` → dashboard según rol → `/auth/logout`; también recuperación y restablecimiento.
- Revisar consola del navegador: sin errores de hidratación, sin warnings de React, sin peticiones innecesarias.
- Probar en viewport móvil (375 px) y escritorio (1280 px).

---

## Checklist antes de entregar

- [ ] `npm run lint` y `npm run build` pasados.
- [ ] Sin métricas hardcodeadas ni enlaces `#`.
- [ ] Todos los formularios con estados completos (carga, error, éxito).
- [ ] Textos en español con mensajes accionables y sin información técnica.
- [ ] Accesibilidad: labels, foco, contraste, estados vacíos.
- [ ] Sin errores en consola del navegador.
