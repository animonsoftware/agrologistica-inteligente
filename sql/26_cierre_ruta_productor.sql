-- ============================================================================
-- 26_cierre_ruta_productor.sql
-- Permite al productor cerrar y descargar sus propias rutas de recolección.
--
-- Regla de negocio: una ruta es gestionable por el productor cuando:
--   1. El vehículo de la ruta le pertenece (owner_id = auth.uid()).
--   2. La ruta tiene al menos una carga.
--   3. Todas las cargas de la ruta le pertenecen.
--
-- No se debilita RLS: las funciones son SECURITY DEFINER, validan auth.uid()
-- y solo exponen/actualizan rutas que cumplen la regla anterior. El GUC local
-- app.operacion_sistema reutiliza la excepción controlada de la migración 24
-- para que el trigger validar_ownership_carga permita la transición
-- asignada -> recogida dentro de la misma transacción.
--
-- Orden de ejecución: 26 (después de 25)
-- ============================================================================

BEGIN;

-- 1. Rutas que el productor autenticado puede cerrar y descargar ---------------
CREATE OR REPLACE FUNCTION public.rpc_mis_rutas_gestionables()
RETURNS TABLE (id_ruta integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT r.id_ruta
  FROM public.ruta r
  JOIN public.vehiculo v ON v.id_vehiculo = r.id_vehiculo
  WHERE auth.uid() IS NOT NULL
    AND v.owner_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.carga c
      WHERE c.id_ruta = r.id_ruta
        AND c.owner_id = auth.uid()
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.carga c
      WHERE c.id_ruta = r.id_ruta
        AND c.owner_id <> auth.uid()
    );
$$;

REVOKE ALL ON FUNCTION public.rpc_mis_rutas_gestionables() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_mis_rutas_gestionables() TO authenticated;

COMMENT ON FUNCTION public.rpc_mis_rutas_gestionables() IS
  'Devuelve las rutas compuestas exclusivamente por el vehículo y las cargas del productor autenticado.';

-- 2. Cierre transaccional de una ruta propia ----------------------------------
CREATE OR REPLACE FUNCTION public.rpc_cerrar_ruta_productor(p_id_ruta integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_ruta public.ruta%ROWTYPE;
  v_cargas integer;
  v_cargas_propias integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión para cerrar rutas.'
      USING ERRCODE = '42501';
  END IF;

  IF p_id_ruta IS NULL OR p_id_ruta <= 0 THEN
    RAISE EXCEPTION 'ID de ruta inválido.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_ruta
  FROM public.ruta r
  WHERE r.id_ruta = p_id_ruta
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La ruta % no existe.', p_id_ruta
      USING ERRCODE = 'P0002';
  END IF;

  IF v_ruta.estado = 'completada' THEN
    RAISE EXCEPTION 'La ruta % ya fue completada.', p_id_ruta
      USING ERRCODE = '23514';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.vehiculo v
    WHERE v.id_vehiculo = v_ruta.id_vehiculo
      AND v.owner_id = v_uid
  ) THEN
    RAISE EXCEPTION 'Solo puedes cerrar rutas de tus propios vehículos.'
      USING ERRCODE = '42501';
  END IF;

  SELECT
    COUNT(*),
    COUNT(*) FILTER (WHERE c.owner_id = v_uid)
  INTO v_cargas, v_cargas_propias
  FROM public.carga c
  WHERE c.id_ruta = p_id_ruta;

  IF v_cargas = 0 OR v_cargas_propias <> v_cargas THEN
    RAISE EXCEPTION 'La ruta contiene cargas de otros productores; solo el administrador puede cerrarla.'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.ruta
  SET estado = 'completada'
  WHERE id_ruta = p_id_ruta;

  PERFORM set_config('app.operacion_sistema', 'on', true);

  UPDATE public.carga
  SET estado = 'recogida'
  WHERE id_ruta = p_id_ruta
    AND estado = 'asignada';

  PERFORM set_config('app.operacion_sistema', 'off', true);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_cerrar_ruta_productor(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_cerrar_ruta_productor(integer) TO authenticated;

COMMENT ON FUNCTION public.rpc_cerrar_ruta_productor(integer) IS
  'Cierra una ruta del productor autenticado y marca sus cargas como recogidas.';

COMMIT;
