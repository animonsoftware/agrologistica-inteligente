-- ============================================================================
-- 31_solo_productor_planifica.sql
-- La planificación de rutas corresponde al productor, dueño de sus cargas.
--
-- El administrador deja de crear borradores de plan y de aprobarlos: su panel
-- queda en modo supervisión (solo lectura de rutas y planes históricos). Las
-- rutas se crean desde el panel del productor mediante las RPC de las
-- migraciones 24-25, que validan propiedad del vehículo y de las cargas.
--
-- Para cerrar la vía directa por API, se revoca la ejecución de las dos RPC de
-- planificación administrativa. Las funciones se conservan para mantener el
-- historial existente, pero ya no pueden invocarse desde sesiones autenticadas.
--
-- Orden de ejecución: 31 (después de 30)
-- ============================================================================

BEGIN;

REVOKE EXECUTE ON FUNCTION public.rpc_guardar_plan_borrador(
  date, integer, integer, varchar, boolean, jsonb, jsonb
) FROM PUBLIC, authenticated;

REVOKE EXECUTE ON FUNCTION public.rpc_aprobar_plan_rutas(
  integer, boolean
) FROM PUBLIC, authenticated;

COMMENT ON FUNCTION public.rpc_guardar_plan_borrador(
  date, integer, integer, varchar, boolean, jsonb, jsonb
) IS
  'Deshabilitada: el administrador ya no planifica. El productor crea sus rutas desde su panel.';

COMMENT ON FUNCTION public.rpc_aprobar_plan_rutas(integer, boolean) IS
  'Deshabilitada: el administrador ya no aprueba planes. El productor crea sus rutas directamente.';

COMMIT;
