-- ============================================================================
-- 37_eliminar_carga_productor.sql
-- Permite al productor eliminar cualquier carga propia (pendiente, asignada o
-- recogida). Si la carga era la última de su ruta, elimina también la ruta
-- vacía; su desglose de costos y visitas cae por cascada.
--
-- No se debilita RLS: la función es SECURITY DEFINER, valida auth.uid() y la
-- propiedad de la carga antes de borrar.
--
-- Orden de ejecución: 37 (después de 36)
-- ============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.rpc_eliminar_carga_productor(p_id_carga integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_carga public.carga%ROWTYPE;
  v_restantes integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión para eliminar cargas.'
      USING ERRCODE = '42501';
  END IF;

  IF p_id_carga IS NULL OR p_id_carga <= 0 THEN
    RAISE EXCEPTION 'ID de carga inválido.' USING ERRCODE = '22023';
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
    RAISE EXCEPTION 'No puedes eliminar cargas de otro productor.'
      USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.carga WHERE id_carga = p_id_carga;

  IF v_carga.id_ruta IS NOT NULL THEN
    SELECT COUNT(*) INTO v_restantes
    FROM public.carga c
    WHERE c.id_ruta = v_carga.id_ruta;

    IF v_restantes = 0 THEN
      DELETE FROM public.ruta WHERE id_ruta = v_carga.id_ruta;
    END IF;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_eliminar_carga_productor(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_eliminar_carga_productor(integer) TO authenticated;

COMMENT ON FUNCTION public.rpc_eliminar_carga_productor(integer) IS
  'Elimina una carga del productor autenticado y borra la ruta si queda vacía.';

COMMIT;
