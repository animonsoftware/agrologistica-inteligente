-- ============================================================================
-- 29_cierre_ruta_cargas_propias.sql
-- Permite al productor cerrar una ruta cuando TODAS sus cargas le pertenecen,
-- aunque el vehículo de la ruta no sea de su propiedad (por ejemplo, una ruta
-- creada por el administrador con un vehículo administrativo).
--
-- Se mantiene la protección para rutas compartidas: si la ruta incluye cargas
-- de otros productores, solo el administrador puede cerrarla. El productor
-- puede marcar sus propias cargas como recogidas con la migración 28.
--
-- No se debilita RLS: ambas funciones son SECURITY DEFINER, validan auth.uid()
-- y limitan el cierre a rutas compuestas exclusivamente por cargas del usuario.
--
-- Orden de ejecución: 29 (después de 28)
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
  WHERE auth.uid() IS NOT NULL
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
  'Devuelve las rutas compuestas exclusivamente por cargas del productor autenticado, sin exigir que el vehículo sea suyo.';

-- 2. Cierre transaccional de una ruta con cargas propias -----------------------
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
  'Cierra una ruta cuyas cargas pertenecen todas al productor autenticado y las marca como recogidas.';

COMMIT;
