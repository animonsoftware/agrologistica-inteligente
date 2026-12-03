# AgroLogística Inteligente

Sistema web para la planificación de rutas de recolección de almendra amazónica (*Bertholletia excelsa*). El productor, dueño de sus cargas, es quien planifica sus rutas desde su panel mediante asignación heurística por capacidad y costo; el administrador solo supervisa. Incluye módulo CVRP heterogéneo MILP con HiGHS (Clarke-Wright Savings + 2-opt como baseline) para análisis y pruebas, visualización vial con Leaflet / OpenRouteService y exportación de informes técnicos DOCX/TXT.

## Stack tecnológico

| Capa | Tecnología |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript `strict: true`, Tailwind CSS 4, `lucide-react` |
| Backend / BDD | Supabase (PostgreSQL + Auth + RLS) con `@supabase/ssr` |
| Optimización CVRP | HiGHS (`highs` WASM MILP en servidor Node.js) + heurística Clarke-Wright Savings + 2-opt |
| Mapas y rutas | Leaflet (cliente sin wrapper de React) + OpenRouteService (solo servidor) / fallback CSV |
| Informes | `docx` (Word OOXML en servidor) y texto plano UTF-8 |
| Validación | Zod (`^4.6.7`) en formularios, Server Actions y Route Handlers |
| Pruebas | Vitest 5 (`@vitest/coverage-v8`) |
| Linter | ESLint 10 con `eslint-config-next` |

## Requisitos previos

- **Node.js** ≥ 22
- **npm** ≥ 10
- Proyecto Supabase con las migraciones `sql/01` a `sql/35` ejecutadas en orden (`13`/`14` solo en un entorno DEMO separado)

## Instalación

```bash
git clone <URL_REPOSITORIO>
cd AgrologisticaInteligente
npm install
```

## Variables de entorno

Copia `.env.example` a `.env.local` y completa los valores de tu proyecto:

```bash
cp .env.example .env.local
```

| Variable | Uso | Descripción |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Cliente / Servidor | URL del proyecto Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Cliente / Servidor | Clave pública anónima (protegida por RLS) |
| `NEXT_PUBLIC_APP_URL` | Servidor / OAuth | URL base de la aplicación; debe coincidir con las Redirect URLs de Supabase Auth |
| `OPENROUTESERVICE_API_KEY` | Solo servidor | Clave de OpenRouteService para matriz vial y geometrías (opcional si se usa CSV/manual) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Solo servidor** | Usada por `lib/supabase/admin.ts` para `auth.admin.createUser` y `auth.admin.updateUserById` desde Server Actions |

> ⚠️ `SUPABASE_SERVICE_ROLE_KEY` **nunca** lleva prefijo `NEXT_PUBLIC_`, no se pasa como prop a componentes, no se registra en logs y `.env.local` nunca se versiona. En Vercel se configura como variable de entorno del servidor.

### Callback de Google OAuth

1. En Supabase: **Authentication → Providers → Google**, habilita el proveedor y carga el Client ID y el Client Secret de Google. El secreto OAuth se queda en Supabase; no se agrega a Next.js.
2. En Supabase: **Authentication → URL Configuration**, define el Site URL con `NEXT_PUBLIC_APP_URL` y agrega a Redirect URLs:
   - `http://localhost:3000/auth/callback` (desarrollo)
   - `https://<dominio>/auth/callback` (producción y previews)
   - `https://<dominio>/restablecer` (recuperación de contraseña)
3. En Google Cloud, registra como URI de redirección autorizada la URL de_callback de Supabase (por ejemplo `https://<ref-proyecto>.supabase.co/auth/v1/callback`).
4. El flujo PKCE termina en `app/auth/callback/route.ts`; allí se intercambia el código, se conservan las cookies de sesión en la redirección y se valida el rol real desde `public.perfiles`. Una cuenta inactiva se redirige a `/login?error=usuario_inactivo`.

## Orden de ejecución SQL en Supabase

Ejecutar manualmente en el SQL Editor de Supabase, en este orden:

1. `sql/01_crear_tablas.sql` — 9 tablas del dominio + índices
2. `sql/02_datos_ejemplo.sql` — datos ficticios de prueba
3. `sql/03_pruebas.sql` — pruebas negativas de restricciones CHECK
4. `sql/04_perfiles_autenticacion.sql` — `public.perfiles`, roles, RLS y trigger `crear_perfil_auth()`
5. `sql/05_costos_y_auditoria.sql` — `vehiculo_tarifa`, `ruta_costo_detalle`, `plan_optimizacion`
6. `sql/06_rpc_persistir_plan.sql` — RPCs `rpc_persistir_plan_rutas` y `rpc_cerrar_ruta`
7. `sql/07_ampliacion_esquema_ownership_rls.sql` — `configuracion_costos`, `distancia_centro`, ownership y RLS por operación
8. `sql/08_pruebas_rls_y_ownership.sql` — pruebas transaccionales RLS multiusuario (`ROLLBACK`)
9. `sql/09_vistas_reportes.sql` — vistas de reportes y `exportar_plan_json`
10. `sql/10_baja_logica_y_ayudantes.sql` — `cantidad_ayudantes` y baja lógica (`activo`)
11. `sql/11_distancias_fuente_y_geometria.sql` — fuente, fecha de actualización y geometría vial en distancias
12. `sql/12_aprobacion_plan_optimizacion.sql` — borrador (`rpc_guardar_plan_borrador`) y aprobación (`rpc_aprobar_plan_rutas`); revocadas por la `31`
13. `sql/13_seed_demo.sql` — **solo DEMO**: datos ficticios marcados `[DEMO]` / `DEMO-`
14. `sql/14_limpiar_demo.sql` — **solo DEMO**: elimina únicamente las filas marcadas como DEMO
15. `sql/15_reparar_perfiles_faltantes.sql` — re-aplica el trigger y crea perfiles ausentes de cuentas ya registradas
16. `sql/16_asegurar_perfil_actual.sql` — RPC `asegurar_perfil_actual()` para auto-provisión segura con rol `usuario`
17. `sql/17_gestion_usuarios_administrador.sql` — columna `public.perfiles.activo`, RPC `vincular_productor_usuario` (solo administradores) y `REVOKE UPDATE (id_productor)` a `authenticated`
18. `sql/18_privilegios_catalogo.sql` — `GRANT` de tablas de catálogo a `authenticated` y `REVOKE` de columnas sensibles
19. `sql/19_autogestion_productor_vehiculos.sql` — productor automático al registrarse, RPC `actualizar_mi_productor`, `vehiculo.owner_id`, `precio_combustible_litro` y RLS de vehículos/tarifas para el dueño
20. `sql/20_autonomia_productor.sql` — autonomía del productor: el administrador solo lee productores, cargas, vehículos y tarifas; solo el dueño escribe lo suyo. El admin puede crear/eliminar registros base sin dueño (sin cuenta).
21. `sql/21_comunidades_reales.sql` — actualiza el catálogo de comunidades de Amazonia Norte y Distrito 6.
22. `sql/22_caracteristica_vehiculo.sql` — permite registrar la característica o placa del vehículo como texto libre.
23. `sql/23_rutas_productor.sql` — rutas creadas y gestionadas por el productor.
24. `sql/24_permiso_ruta_productor.sql` — permite al productor asignar sus propias cargas a su ruta mediante el GUC local `app.operacion_sistema`.
25. `sql/25_rutas_optimizadas_productor.sql` — optimización CVRP desde el panel del productor con su propia flota.
26. `sql/26_cierre_ruta_productor.sql` — cierre de ruta por parte del productor.
27. `sql/27_estado_carga_productor.sql` — cambio de estado de las cargas propias.
28. `sql/28_marcar_cargas_recogidas_ruta.sql` — marcado de cargas propias como recogidas dentro de una ruta.
29. `sql/29_cierre_ruta_cargas_propias.sql` — cierre de rutas compuestas exclusivamente por cargas del productor.
30. `sql/30_recogida_sin_ruta.sql` — recogida de cargas propias sin ruta asignada (alterna `pendiente` ↔ `recogida`).
31. `sql/31_solo_productor_planifica.sql` — revoca la planificación administrativa: el productor crea sus rutas y el administrador queda en solo lectura.
32. `sql/32_inversion_cierre_rutas.sql` — el cierre de rutas corresponde al productor; el administrador queda sin cierre por RPC y se refuerza `rpc_cerrar_ruta_productor`.
33. `sql/33_distancias_productor_rls.sql` — el productor consulta, registra y edita distancias vinculadas a su comunidad.
34. `sql/34_cierre_rutas_mixtas_y_rls_distancias.sql` — completa automáticamente las rutas mixtas cuando todas sus cargas están recogidas y endurece el RLS de `distancia` (el otro extremo debe ser la comunidad de un centro de acopio activo).
35. `sql/35_proteger_fuente_distancia.sql` — impide que un productor sobrescriba distancias con fuente `csv` u `openrouteservice`; solo el administrador puede sincronizar esas fuentes.

> Las migraciones `13` y `14` no se ejecutan en producción. La `17` debe aplicarse antes de usar `/admin/administracion`; la `19` antes de `/usuario/perfil` y `/usuario/vehiculos`; la `20` antes de operar `/admin/productores`, `/admin/cargas` y `/admin/vehiculos` con el modelo de autonomía. Las migraciones `21` a `34` habilitan la autonomía de rutas y cargas del productor; en particular, la `30` es obligatoria para marcar como recogida una carga sin ruta, la `31` desactiva la planificación/aprobación administrativa, la `33` habilita la gestión de distancias por el productor, la `34` cierra rutas mixtas y restringe la escritura de distancias a comunidades de centros activos, y la `35` protege las distancias automáticas (`csv`/`openrouteservice`) de ser sobrescritas por productores. Hasta aplicar cada migración, las columnas, RPC y políticas correspondientes no existen.

## Promoción manual a administrador

El trigger `crear_perfil_auth()` asigna siempre `rol = 'usuario'`. No existe formulario público para cambiar roles. Para promover una cuenta, ejecuta manualmente en Supabase SQL Editor:

```sql
UPDATE public.perfiles
SET rol = 'administrador'
WHERE correo = 'administrador@ejemplo.com';
```

El cambio de `activo` y la vinculación con productores sí se gestionan desde `/admin/administracion`, siempre con verificación de rol en servidor.

## Autoservicio del productor

La migración `19` crea un registro `public.productor` vacío para cada cuenta nueva y lo vincula a su perfil. El usuario completa su CI, nombre, teléfono y comunidad en `/usuario/perfil` mediante la RPC `actualizar_mi_productor` (verifica `owner_id = auth.uid()`). En `/usuario/vehiculos` registra sus propios vehículos (`owner_id = auth.uid()`) con sus costos variables: precio del combustible por litro, consumo L/100 km, mantenimiento por km, pago de chofer y pago por ayudante (Bs/viaje). El sistema deriva `combustible_por_km` y `costo_por_km`, de modo que los vehículos del productor entran a la flota del optimizador sin cambios de esquema. Las RLS de `vehiculo` y `vehiculo_tarifa` permiten al dueño administrar solo sus filas.

La planificación de rutas también es del productor: desde `/usuario/optimizar` asigna sus propias cargas a sus vehículos (heurística por capacidad y costo) y desde `/usuario/rutas` revisa, cierra y marca recogidas sus rutas. La migración `31` revoca las RPC administrativas `rpc_guardar_plan_borrador` y `rpc_aprobar_plan_rutas`, por lo que el administrador ya no crea ni aprueba planes: supervisa el historial en `/admin/planes` y las rutas en `/admin/rutas` en modo lectura.

La migración `20` cierra el modelo de autonomía: el administrador conserva **solo lectura** sobre productores, cargas, vehículos y tarifas de los productores. Ningún panel administrativo modifica datos personales, cantidades, fechas ni costos del productor; esas acciones quedan en `/usuario/perfil`, `/usuario/cargas` y `/usuario/vehiculos`. La excepción acotada es la alta de registros base sin cuenta (`owner_id IS NULL`) para casos históricos: el admin puede crearlos, editarlos o eliminarlos mientras no tengan cargas ni cuenta vinculada. Al vincular una cuenta, el productor pasa a administrar su registro.

## Scripts disponibles

| Comando | Descripción |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Build de producción (`next build --webpack`) |
| `npm start` | Servidor de producción (requiere build previo) |
| `npm run lint` | ESLint sobre todo el proyecto |
| `npm run typecheck` | Verificación de tipos TypeScript (`tsc --noEmit`) |
| `npm run test` | Ejecutar todas las pruebas Vitest |
| `npm run test:watch` | Pruebas en modo watch |
| `npm run test:coverage` | Informe de cobertura en `coverage/` |

## Verificación local

```bash
npm run typecheck
npm run lint
npm run test
npm run build
```

## Gobernanza de agentes

El proyecto usa un sistema de agentes especializados documentados en `.agents/`. Ver [`AGENTS.md`](./AGENTS.md) para la guía completa. Los lineamientos de despliegue están en [`docs/DESPLIEGUE_VERCEL.md`](./docs/DESPLIEGUE_VERCEL.md).

## Licencia

Proyecto académico — Escuela Militar de Ingeniería, Unidad Académica Riberalta. Gestión 2026.
