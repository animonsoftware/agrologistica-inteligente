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
| **RF-10** Declaración de cargas | `/admin/cargas`, `/usuario/cargas` | `public.carga` (`owner_id` + RLS), `rpc_actualizar_estado_carga_productor` (`sql/27`, `30`) | Implementado (aislamiento multiusuario y recogida con o sin ruta) |
| **RF-11** Optimización CVRP (MILP + baseline + aprobación) | `/admin/optimizar`, `/usuario/optimizar`, `/admin/dashboard`, `POST /api/optimizar`, `POST /api/planes/aprobar` | `lib/optimizer/milp.ts`, `solver.ts`, `analisis_plan.ts`, `sql/12` (`rpc_guardar_plan_borrador`, `rpc_aprobar_plan_rutas`), `sql/25` | Implementado (`MILP-HiGHS` + `Clarke-Wright + 2-opt`, borrador sin tocar cargas hasta aprobar; panel de productor con su flota) |
| **RF-12** Visualización geográfica | `/admin/rutas`, `/admin/dashboard`, `VisorMapaBase.tsx`, `MapaLeafletCliente.tsx` | `public.ruta`, `public.visita`, `public.comunidad` | Implementado (Leaflet con marcadores numerados, popup kg/km/acumulado y atribución) |
| **RF-13** Cierre de ruta | `/admin/rutas`, `/usuario/rutas`, `BotonCerrarRuta.tsx` | `rpc_cerrar_ruta` (`sql/06`), `rpc_cerrar_ruta_productor` (`sql/26`, `29`) | Implementado (transaccional; el productor cierra rutas con cargas propias) |
| **RF-14** Exportación de plan (JSON, DOCX, TXT UTF-8) | `/admin/optimizar`, `/admin/dashboard`, `GET /api/planes/[id]/informe` | `public.plan_optimizacion`, `lib/optimizer/informes.ts`, `exportar_plan_json()` | Implementado (solo dueño o admin, desde snapshot histórico) |
| **RF-15** Reportes operativos, usuarios y entorno DEMO | `/admin/reportes`, `/admin/administracion`, `/usuario/dashboard` | `v_cargas_por_comunidad_temporada`, `v_costo_por_vehiculo_ruta`, `sql/13`, `sql/14` | Implementado |

## Pruebas automatizadas (`npm run test` — 22 archivos, 146 pruebas)

- `tests/seguridad/` (3 archivos): secretos expuestos, autenticación/guard de rutas y filtros de aislamiento.
- `tests/modulos/` (1 archivo): esquemas Zod vs SQL de los módulos, baja lógica y aislamiento multiusuario.
- `tests/optimizer/` (8 archivos): HiGHS WASM, MILP heterogéneo, heurística Clarke-Wright + 2-opt, análisis de plan, informes, modelo de costos y validación de entrada.
- `tests/geo/` (2 archivos): coordenadas/Haversine y routing (OpenRouteService mock y fallback CSV).
- `tests/database/` (8 archivos): verificaciones estáticas de las migraciones SQL (ownership, RLS, RPC, seed DEMO y recogida sin ruta).

> Las pruebas de `tests/database/` validan el texto de las migraciones; la ejecución real de RLS y RPC se comprueba manualmente con `sql/03_pruebas.sql` y `sql/08_pruebas_rls_y_ownership.sql` en Supabase.
