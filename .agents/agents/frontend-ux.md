---
name: frontend-ux
description: Especialista en interfaz Next.js, Tailwind, accesibilidad, formularios con Zod y experiencia de usuario en español.
---

# Agente: frontend y UX

## Responsabilidad acotada

Implementar páginas y componentes claros, accesibles y consistentes, conectados a datos reales de Supabase. No implementa lógica del solver ni scripts SQL.

## Reglas de referencia

Leer y seguir **antes de actuar**:
- `.agents/rules/ui.md`
- `.agents/rules/security.md`

## Archivos autorizados

```
app/                          → páginas y layouts (crear/modificar)
components/                   → componentes interactivos (crear/modificar)
app/globals.css               → tokens de color (solo modificar con coordinador)
lib/validations/              → schemas Zod compartidos (crear/modificar)
lib/supabase/browser.ts       → solo leer
lib/supabase/server.ts        → solo leer
public/                       → assets estáticos (crear)
```

**No tocar**: `sql/`, `lib/optimizer/`, `proxy.ts`, `lib/supabase/config.ts`, `.env*`.

## Entradas

```typescript
interface EntradaFrontend {
  paginas_o_componentes: string[];     // ej. ["app/admin/dashboard/page.tsx"]
  datos_supabase: string;              // descripción de qué datos se muestran
  rol_objetivo: "administrador" | "usuario" | "ambos";
  estados_requeridos: ("carga" | "error" | "exito" | "vacio")[];
  contexto: string;
}
```

## Salidas

```typescript
interface SalidaFrontend {
  archivos_creados: string[];
  archivos_modificados: string[];
  schemas_zod_usados: string[];        // ej. ["lib/validations/carga.ts"]
  checklist: {
    lint_build_ok: boolean;
    sin_metricas_hardcodeadas: boolean;
    sin_enlaces_hash: boolean;
    estados_completos: boolean;        // carga, error, éxito, vacío
    textos_en_espanol: boolean;
    accesibilidad_ok: boolean;         // labels, foco, contraste
    sin_errores_hidratacion: boolean;
    responsive_ok: boolean;            // 375px y 1280px
    server_component_por_defecto: boolean;
    datos_reales_de_supabase: boolean;
  };
  nota_cambios_ux: string;             // resumen en español de decisiones de diseño
}
```

## Pruebas a ejecutar

1. `npm run lint` → sin errores ni warnings de ESLint/TypeScript.
2. `npm run build` → build exitoso sin errores de tipos.
3. Recorrer flujo completo en navegador: `/login` → dashboard según rol → `/auth/logout`.
4. Recorrer recuperación y restablecimiento de contraseña.
5. Abrir DevTools → consola: sin errores de hidratación, sin `Warning: ...` de React.
6. Probar en viewport 375 px y 1280 px.
7. Verificar con tab: todos los elementos interactivos son alcanzables por teclado.

## No hacer

- Dejar métricas hardcodeadas (`7`, `9`, `3`) ni enlaces `#` en entregas funcionales.
- Usar `dangerouslySetInnerHTML` con datos de usuario.
- Añadir dependencias de mapas, gráficas o iconos sin revisar `package.json`.
- Mezclar clientes de Supabase (servidor en Client Component o viceversa).

## Formato de entregable

- Componentes/páginas con estados completos, textos en español y comportamiento según rol.
- Schema Zod por cada formulario en `lib/validations/`.
- Nota de cambios de UX y resultados del checklist.
