# Matriz de Cumplimiento — AgroLogística Inteligente

Estado técnico del proyecto respecto a arquitectura, seguridad, base de datos, optimización CVRP y módulos funcionales.

## Cobertura funcional (RF-01 a RF-15)

| Requisito | Módulo / Ruta | Tablas / RPC | Estado |
|---|---|---|---|
| **RF-01** Autenticación, registro y recuperación | `/login`, `/recuperar`, `/restablecer`, `/auth/callback`, `/auth/logout` | `auth.users`, `public.perfiles`, `crear_perfil_auth()` | Implementado (email/contraseña, Google OAuth, PKCE) |
| **RF-02** Control de acceso por rol | `proxy.ts`, `lib/auth.ts`, `app/admin/layout.tsx`, `app/usuario/layout.tsx` | `public.perfiles` (`administrador` / `usuario`) | Implementado (verificado en servidor) |
| **RF-03** Gestión de comunidades | `/admin/comunidades` | `public.comunidad` | Implementado (búsqueda, crear, editar, detalle, baja lógica) |
| **RF-04** Centros de acopio (DEPOT) | `/admin/centros` | `public.centro_acopio` | Implementado (separado de nodos COMMUNITY) |
| **RF-05** Padrón de productores | `/admin/productores` | `public.productor` | Implementado (filtro por comunidad, CI único, baja lógica) |
| **RF-06** Temporadas de zafra | `/admin/temporadas` | `public.temporada` | Implementado (`fecha_fin > fecha_inicio`) |
| **RF-07** Flota vehicular | `/admin/vehiculos` | `public.vehiculo`, `public.vehiculo_tarifa` | Implementado (`tipo_combustible`, `consumo_litros_100km`, estado) |
| **RF-08** Matriz dirigida de distancias | `/admin/distancias` | `public.distancia`, `public.distancia_centro` | Implementado (arcos dirigidos, % completitud) |
| **RF-09** Configuración de costos | `/admin/costos` | `public.configuracion_costos` | Implementado (`Bs/L`, `L/100km`, `Bs/km`, chofer, ayudante, cantidad) |
| **RF-10** Declaración de cargas | `/admin/cargas`, `/usuario/cargas` | `public.carga` | Implementado (aislamiento `owner_id` + RLS) |
| **RF-11** Optimización CVRP heurística | `/admin/optimizar`, `POST /api/optimizar` | `lib/optimizer/solver.ts`, `rpc_persistir_plan_rutas` | Implementado (`Clarke-Wright + 2-opt`, `es_optima: false`) |
| **RF-12** Visualización geográfica | `/admin/rutas`, `components/mapa/VisorMapaBase.tsx` | `public.ruta`, `public.visita`, `public.comunidad` | Implementado (SVG proyectado DEPOT/COMMUNITY) |
| **RF-13** Cierre de ruta | `/admin/rutas`, `BotonCerrarRuta.tsx` | `rpc_cerrar_ruta` | Implementado (transaccional) |
| **RF-14** Exportación de plan en JSON | `/admin/optimizar`, `sql/09_vistas_reportes.sql` | `public.plan_optimizacion`, `exportar_plan_json()` | Implementado |
| **RF-15** Reportes operativos y usuarios | `/admin/reportes`, `/admin/administracion` | `v_cargas_por_comunidad_temporada`, `v_costo_por_vehiculo_ruta`, `public.perfiles` | Implementado |

## Pruebas automatizadas (`npm run test`)

- `tests/seguridad/secretos.test.ts` (3 pruebas): ausencia de claves/secretos expuestos.
- `tests/seguridad/auth.test.ts` (24 pruebas): `getSupabaseConfig`, sesión expirada, anónimo, perfil inexistente, guard en `proxy.ts`, bloqueo directo de `/admin/*` por URL, `resolverDestinoPostLogin`, callback PKCE/Google OAuth, logout y política de contraseñas.
- `tests/modulos/crud_y_rls.test.ts` (13 pruebas): esquemas Zod vs SQL de los 8 módulos, baja lógica obligatoria ante historial, borrado físico sin relaciones y aislamiento multiusuario en cargas.
- `tests/optimizer/solver.test.ts` (7 pruebas): flota vacía, sin cargas, arco faltante, capacidad, separación DEPOT/COMMUNITY, fórmula de costos y determinismo.
- `tests/geo/coordenadas.test.ts` (4 pruebas): validación de coordenadas y cota inferior Haversine.
