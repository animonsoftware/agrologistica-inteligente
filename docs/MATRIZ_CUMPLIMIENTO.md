# Matriz de Cumplimiento — AgroLogística Inteligente

Estado técnico del proyecto respecto a arquitectura, seguridad, base de datos, optimización CVRP, mapas y exportación de informes.

## Cobertura funcional (RF-01 a RF-15)

| Requisito | Módulo / Ruta | Tablas / RPC | Estado |
|---|---|---|---|
| **RF-01** Autenticación, registro y recuperación | `/login`, `/recuperar`, `/restablecer`, `/auth/callback`, `/auth/logout` | `auth.users`, `public.perfiles`, `crear_perfil_auth()`, `asegurar_perfil_actual()` (`sql/04`, `15`, `16`) | Implementado (email/contraseña, Google OAuth, PKCE; prueba manual Google en vivo pendiente) |
| **RF-02** Control de acceso por rol | `proxy.ts`, `lib/auth.ts`, `app/admin/layout.tsx`, `app/usuario/layout.tsx` | `public.perfiles` (`administrador` / `usuario`), `REVOKE UPDATE (rol)` | Implementado (verificado en servidor) |
| **RF-03** Gestión de comunidades | `/admin/comunidades` | `public.comunidad` (`sql/01`, `10`) | Implementado (búsqueda, crear, editar, detalle, baja lógica) |
| **RF-04** Centros de acopio (DEPOT) | `/admin/centros` | `public.centro_acopio` | Implementado (separado de nodos COMMUNITY aun si comparten coordenadas) |
| **RF-05** Padrón de productores | `/admin/productores` | `public.productor` (`owner_id`, RLS) | Implementado (filtro por comunidad, CI único, baja lógica) |
| **RF-06** Temporadas de zafra | `/admin/temporadas` | `public.temporada` (`fecha_fin > fecha_inicio`) | Implementado (CRUD y baja lógica) |
| **RF-07** Flota vehicular | `/admin/vehiculos` | `public.vehiculo`, `public.vehiculo_tarifa` (`tipo_combustible`, `consumo_litros_100km`) | Implementado (combustible heterogéneo, capacidad y estado) |
| **RF-08** Matriz dirigida de distancias | `/admin/distancias`, `POST /api/distancias/sincronizar` | `public.distancia`, `public.distancia_centro` (`sql/11`) | Implementado (OpenRouteService servidor + fallback CSV, fuente y dirección) |
| **RF-09** Configuración de costos | `/admin/costos` | `public.configuracion_costos` (`sql/07`, `10`) | Implementado (`Bs/L`, `L/100km`, `Bs/km`, chofer, ayudante, `cantidad_ayudantes`) |
| **RF-10** Declaración de cargas | `/admin/cargas`, `/usuario/cargas` | `public.carga` (`owner_id` + RLS) | Implementado (aislamiento multiusuario) |
| **RF-11** Optimización CVRP (MILP + baseline + aprobación) | `/admin/optimizar`, `/admin/dashboard`, `POST /api/optimizar`, `POST /api/planes/aprobar` | `lib/optimizer/milp.ts`, `solver.ts`, `analisis_plan.ts`, `sql/12` (`rpc_guardar_plan_borrador`, `rpc_aprobar_plan_rutas`) | Implementado (`MILP-HiGHS` + `Clarke-Wright + 2-opt`, borrador sin tocar cargas hasta aprobar) |
| **RF-12** Visualización geográfica | `/admin/rutas`, `/admin/dashboard`, `VisorMapaBase.tsx`, `MapaLeafletCliente.tsx` | `public.ruta`, `public.visita`, `public.comunidad` | Implementado (Leaflet con marcadores numerados, popup kg/km/acumulado y atribución) |
| **RF-13** Cierre de ruta | `/admin/rutas`, `BotonCerrarRuta.tsx` | `rpc_cerrar_ruta` (`sql/06`) | Implementado (transaccional) |
| **RF-14** Exportación de plan (JSON, DOCX, TXT UTF-8) | `/admin/optimizar`, `/admin/dashboard`, `GET /api/planes/[id]/informe` | `public.plan_optimizacion`, `lib/optimizer/informes.ts`, `exportar_plan_json()` | Implementado (solo dueño o admin, desde snapshot histórico) |
| **RF-15** Reportes operativos, usuarios y entorno DEMO | `/admin/reportes`, `/admin/administracion`, `/usuario/dashboard` | `v_cargas_por_comunidad_temporada`, `v_costo_por_vehiculo_ruta`, `sql/13`, `sql/14` | Implementado |

## Pruebas automatizadas (`npm run test` — 11 archivos, 90 pruebas)

- `tests/seguridad/secretos.test.ts` (3): ausencia de claves/secretos expuestos.
- `tests/seguridad/auth.test.ts` (25): `getSupabaseConfig`, sesión expirada, anónimo, perfil inexistente, guard `proxy.ts`, bloqueo directo `/admin/*`, callback PKCE/Google OAuth mock, logout y política de contraseñas.
- `tests/modulos/crud_y_rls.test.ts` (13): esquemas Zod vs SQL de los 8 módulos, baja lógica, borrado físico y aislamiento multiusuario en cargas.
- `tests/optimizer/highs_spike.test.ts` (5): compatibilidad HiGHS WASM en Node.js / Vitest y `time_limit`.
- `tests/optimizer/milp.test.ts` (13): óptimos verificables, capacidad insuficiente (`INFEASIBLE`), arco faltante (`ERROR`), flota ocupada, 0 km, diésel vs gasolina, ahorro vs baseline.
- `tests/optimizer/solver.test.ts` (7): heurística Clarke-Wright + 2-opt de referencia.
- `tests/optimizer/analisis_plan.test.ts` (5): trazabilidad al snapshot, tabla de tramos, ahorro solo cuando es calculable, no afirmación falsa de optimalidad y consulta activa de `configuracion_costos`.
- `tests/optimizer/informes.test.ts` (6): TXT UTF-8 con acentos, DOCX ZIP/OOXML válido y control de acceso `401/403/200` (dueño/admin).
- `tests/geo/coordenadas.test.ts` (4): validación de coordenadas y cota inferior Haversine.
- `tests/geo/routing.test.ts` (6): OpenRouteService mock, geometría, fallback CSV y separación de nodos coincidentes.
- `tests/database/demo_seed.test.ts` (3): marcado `[DEMO]`/`DEMO-`, limpieza exclusiva y resolución MILP del escenario DEMO.
