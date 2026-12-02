# AGENTS.md — AgroLogística Inteligente

Documento raíz de gobernanza. Aplica a **todo agente, contributor o sesión de IA** que trabaje en este repositorio. Léelo antes de cualquier acción.

---

## Propósito del proyecto

Aplicación web para planificar la recolección de almendra: productores declaran cargas, se registran comunidades, centros de acopio y vehículos, y cada productor planifica sus propias rutas (dueño de sus cargas); el administrador solo supervisa. Todo el producto y la documentación están en **español**.

---

## Stack y estructura

| Capa | Tecnología |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript `strict: true`, Tailwind CSS 4, `lucide-react` |
| Backend / BDD | Supabase (PostgreSQL + Auth) con `@supabase/ssr`; sesiones en cookies |
| Roles | `administrador` y `usuario` en `public.perfiles` |
| Validación | Zod para toda entrada del usuario (formularios, API routes, Server Actions) |

Alias de imports: `@/*`. Scripts disponibles: `npm run dev`, `npm run build`, `npm run lint` (`tsc --noEmit`).

```
app/           → páginas y route handlers (Server Components por defecto)
components/    → componentes interactivos (Client Components cuando sea necesario)
lib/           → clientes Supabase, helpers, optimizer/, validaciones Zod
sql/           → migraciones numeradas y ejecutables
docs/          → requerimientos y modelo de datos
proxy.ts       → guard de rutas /admin/* y /usuario/*
```

---

## Agente coordinador

El **agente coordinador (arquitecto)** es quien recibe la tarea completa y decide:

1. Qué subagentes intervienen y en qué orden.
2. Qué archivos puede tocar cada uno (ver sección de agentes).
3. Que el resultado final pase el checklist del agente QA antes de entregarse.

El coordinador no implementa código directamente cuando existe un subagente apropiado. Su entregable es el plan de trabajo, la integración entre capas y el informe final.

---

## Reglas globales (obligatorias sin excepción)

### Seguridad
- **No exponer secretos**: `.env.local` nunca se versiona; solo `.env.example` con nombres.
- **No usar `service_role` en el navegador**: ni en componentes, props, logs ni bundles.
- **No debilitar RLS**: toda tabla nueva tiene RLS activo; ninguna política usa `USING (true)` para operaciones sensibles sin condición de rol o propiedad.
- **No asignar rol `administrador` desde el registro**: el trigger `crear_perfil_auth()` asigna siempre `usuario`; el cambio es una acción manual en la base de datos.

### Datos y veracidad
- **No inventar datos reales**: coordenadas, distancias, nombres de lugares y cargas son ficticios en ejemplos; nunca presentarlos como reales.
- **No afirmar optimalidad sin prueba del solver**: toda afirmación de "ruta óptima" debe ir acompañada de la métrica calculada y el algoritmo usado. Se dice "solución heurística" o "aproximación" si no hay prueba de optimalidad global.
- **No llamar distancia euclidiana "distancia vial"**: la distancia euclídea/haversine es una cota inferior; la distancia vial real proviene de la tabla `distancia` o de un proveedor de enrutamiento explícitamente documentado.

### Código
- **TypeScript estricto**: `strict: true` sin `any` implícito; errores de tipo son bloqueantes.
- **Validar entradas con Zod**: todo dato externo (formularios, query params, body de API) pasa por un schema Zod antes de usarse.
- **Añadir pruebas**: toda función no trivial en `lib/` (especialmente el solver y helpers de Supabase) debe tener pruebas unitarias. Se usa Vitest cuando se configure; hasta entonces, scripts de verificación manual documentados.
- **Migraciones versionadas**: todo cambio de esquema es un script SQL numerado en `sql/`; nada se edita directamente en el panel sin registro.

### Estilo
- Responder y documentar en español. Textos de UI siempre en español; `lang="es"`.
- Seguir la estructura existente; `@/` para imports internos; comillas dobles; punto y coma; 2 espacios de indentación.
- No asumir dependencias: revisar `package.json` antes de importar cualquier librería.
- Server Components por defecto; `"use client"` solo con estado, eventos o hooks del navegador.

### Checklist antes de terminar
- [ ] `npm run lint` y `npm run build` sin errores.
- [ ] Si se tocó SQL: verificar con `sql/03_pruebas.sql`.
- [ ] Recorrer `/login`, `/recuperar`, `/restablecer`, `/admin/dashboard`, `/usuario/dashboard`.
- [ ] No hay secretos, datos reales ni métricas hardcodeadas en el diff.
- [ ] QA aprueba o las observaciones están documentadas.

---

## Reglas por área (leer el archivo completo antes de actuar)

| Área | Archivo |
|---|---|
| Seguridad | `.agents/rules/security.md` |
| Base de datos | `.agents/rules/database.md` |
| Optimización CVRP | `.agents/rules/optimization.md` |
| Interfaz y UX | `.agents/rules/ui.md` |

---

## Subagentes especializados

| Agente | Archivo | Responsabilidad acotada |
|---|---|---|
| Base de datos | `.agents/agents/database-supabase.md` | Esquema, migraciones SQL, RLS, consultas |
| Autenticación | `.agents/agents/auth-security.md` | Sesiones, guard de rutas, roles, secretos |
| Frontend / UX | `.agents/agents/frontend-ux.md` | Páginas, componentes, accesibilidad |
| Optimizador CVRP | `.agents/agents/cvrp-optimizer.md` | Solver, DTOs, persistencia de planes |
| Mapas y rutas | `.agents/agents/maps-routing.md` | Coordenadas, matriz de distancias, visualización |
| QA | `.agents/agents/qa-reviewer.md` | Revisión cruzada, checklists, informe final |
