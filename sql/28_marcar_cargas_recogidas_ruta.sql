-- ============================================================================
-- 28_marcar_cargas_recogidas_ruta.sql
-- Permite al productor marcar como recogidas sus propias cargas dentro de una
-- ruta, sin cerrar la ruta ni afectar cargas de otros productores.
--
-- Uso: rutas compartidas o creadas por el administrador, donde el productor no
-- puede ejecutar el cierre completo de la ruta. La RPC actualiza únicamente
-- las cargas con owner_id = auth.uid() y estado = 'asignada'.
--
-- No se debilita RLS: la función es SECURITY DEFINER, valida auth.uid(),
-- limita el UPDATE por owner_id y reutiliza el GUC local app.operacion_sistema
-- para la transición controlada asignada -> recogida.
--
-- Orden de ejecución: 28 (después de 27)
-- ============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.rpc_marcar_cargas_recogidas_ruta_productor(
  p_id_ruta integer
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_ruta public.ruta%ROWTYPE;
  v_cargas_propias integer;
  v_actualizadas integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión para marcar tus cargas como recogidas.'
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

  SELECT COUNT(*)
  INTO v_cargas_propias
  FROM public.carga c
  WHERE c.id_ruta = p_id_ruta
    AND c.owner_id = v_uid;

  IF v_cargas_propias = 0 THEN
    RAISE EXCEPTION 'No tienes cargas en la ruta %.', p_id_ruta
      USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('app.operacion_sistema', 'on', true);

  UPDATE public.carga
  SET estado = 'recogida'
  WHERE id_ruta = p_id_ruta
    AND owner_id = v_uid
    AND estado = 'asignada';

  GET DIAGNOSTICS v_actualizadas = ROW_COUNT;

  PERFORM set_config('app.operacion_sistema', 'off', true);

  RETURN v_actualizadas;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_marcar_cargas_recogidas_ruta_productor(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_marcar_cargas_recogidas_ruta_productor(integer) TO authenticated;

COMMENT ON FUNCTION public.rpc_marcar_cargas_recogidas_ruta_productor(integer) IS
  'Marca como recogidas las cargas propias asignadas a una ruta, sin cerrar la ruta ni modificar cargas de otros productores.';

COMMIT;
