-- ============================================================================
-- 27_estado_carga_productor.sql
-- Permite al productor cambiar manualmente el estado de sus cargas cuando
-- ya están asociadas a una ruta.
--
-- Reglas:
--   1. Solo el dueño de la carga puede modificarla.
--   2. Una carga sin ruta permanece en 'pendiente'; primero debe asignarse.
--   3. Una carga con ruta puede alternar entre 'asignada' y 'recogida'.
--   4. No se puede volver a 'pendiente' mientras conserve id_ruta.
--   5. Si la ruta ya está 'completada', sus cargas solo pueden quedar en
--      'recogida'.
--
-- La función es SECURITY DEFINER, valida auth.uid() y usa el GUC local
-- app.operacion_sistema para permitir la actualización controlada sin
-- debilitar RLS ni el trigger de ownership.
--
-- Orden de ejecución: 27 (después de 26)
-- ============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.rpc_actualizar_estado_carga_productor(
  p_id_carga integer,
  p_estado varchar
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_carga public.carga%ROWTYPE;
  v_ruta_estado varchar(15);
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión para cambiar el estado de una carga.'
      USING ERRCODE = '42501';
  END IF;

  IF p_id_carga IS NULL OR p_id_carga <= 0 THEN
    RAISE EXCEPTION 'ID de carga inválido.' USING ERRCODE = '22023';
  END IF;

  IF p_estado NOT IN ('pendiente', 'asignada', 'recogida') THEN
    RAISE EXCEPTION 'Estado de carga inválido.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_carga
  FROM public.carga c
  WHERE c.id_carga = p_id_carga
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La carga % no existe.', p_id_carga
      USING ERRCODE = 'P0002';
  END IF;

  IF v_carga.owner_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'No puedes modificar cargas de otro productor.'
      USING ERRCODE = '42501';
  END IF;

  IF v_carga.estado = p_estado THEN
    RETURN;
  END IF;

  IF v_carga.id_ruta IS NULL THEN
    RAISE EXCEPTION 'Asigna la carga a una ruta antes de cambiar su estado.'
      USING ERRCODE = '23514';
  END IF;

  IF p_estado = 'pendiente' THEN
    RAISE EXCEPTION 'No puedes devolver a pendiente una carga asociada a una ruta.'
      USING ERRCODE = '23514';
  END IF;

  SELECT r.estado INTO v_ruta_estado
  FROM public.ruta r
  WHERE r.id_ruta = v_carga.id_ruta;

  IF v_ruta_estado IS NULL THEN
    RAISE EXCEPTION 'La ruta asociada a la carga no existe.'
      USING ERRCODE = '23503';
  END IF;

  IF v_ruta_estado = 'completada' AND p_estado <> 'recogida' THEN
    RAISE EXCEPTION 'La ruta ya está completada; sus cargas deben permanecer recogidas.'
      USING ERRCODE = '23514';
  END IF;

  PERFORM set_config('app.operacion_sistema', 'on', true);

  UPDATE public.carga
  SET estado = p_estado
  WHERE id_carga = p_id_carga;

  PERFORM set_config('app.operacion_sistema', 'off', true);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_actualizar_estado_carga_productor(integer, varchar) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_actualizar_estado_carga_productor(integer, varchar) TO authenticated;

COMMENT ON FUNCTION public.rpc_actualizar_estado_carga_productor(integer, varchar) IS
  'Cambia el estado de una carga propia asignada a una ruta, respetando la coherencia estado/id_ruta.';

COMMIT;
