-- ============================================================================
-- 32_inversion_cierre_rutas.sql
-- Invierte los permisos de cierre de rutas entre Administrador y Productor:
--   1. Revoca EXECUTE de rpc_cerrar_ruta(integer) para que el administrador
--      no pueda cerrar rutas desde RPC.
--   2. Actualiza la política RLS `ruta_update` en public.ruta para revocar el
--      UPDATE administrativo y permitir al productor cerrar sus rutas propias.
--   3. Refuerza rpc_cerrar_ruta_productor(integer) rechazando explícitamente
--      al rol administrador y marcando la ruta como 'completada' y sus cargas
--      como 'recogida'.
--
-- Orden de ejecución: 32 (después de 31)
-- ============================================================================

BEGIN;

-- 1. Deshabilitar cierre de rutas por el administrador
REVOKE EXECUTE ON FUNCTION public.rpc_cerrar_ruta(integer)
  FROM PUBLIC, authenticated;

COMMENT ON FUNCTION public.rpc_cerrar_ruta(integer) IS
  'Deshabilitada: el administrador solo supervisa rutas en lectura; el cierre corresponde al productor.';

-- 2. Política RLS de UPDATE en public.ruta: solo productor propietario de cargas
DROP POLICY IF EXISTS "ruta_update" ON public.ruta;
CREATE POLICY "ruta_update" ON public.ruta
  FOR UPDATE TO authenticated
  USING (
    NOT public.es_administrador()
    AND EXISTS (
      SELECT 1
      FROM public.carga c
      WHERE c.id_ruta = ruta.id_ruta
        AND c.owner_id = auth.uid()
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.carga c
      WHERE c.id_ruta = ruta.id_ruta
        AND c.owner_id <> auth.uid()
    )
  )
  WITH CHECK (
    NOT public.es_administrador()
    AND estado = 'completada'
  );

-- 3. Reforzar rpc_cerrar_ruta_productor: solo productor (nunca administrador)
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

  IF public.es_administrador() THEN
    RAISE EXCEPTION 'El administrador no puede cerrar rutas; solo el productor propietario.'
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
    RAISE EXCEPTION 'Solo el productor propietario de todas las cargas de la ruta puede cerrarla.'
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

COMMIT;
