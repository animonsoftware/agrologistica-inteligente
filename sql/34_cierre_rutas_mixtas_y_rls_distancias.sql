-- ============================================================================
-- 34_cierre_rutas_mixtas_y_rls_distancias.sql
-- Corrige dos hallazgos de revisión:
--
--   1. Rutas con cargas de varios productores (rutas mixtas): al ser el
--      administrador solo lectura (migración 32) y exigir el cierre que todas
--      las cargas sean de un mismo dueño (migración 32), quedaban en curso para
--      siempre. Ahora la ruta se completa automáticamente cuando TODAS sus
--      cargas están recogidas, sin importar el dueño. Así cada productor marca
--      sus propias cargas (migración 28) y la coordinación cierra la ruta.
--
--   2. RLS de public.distancia (migración 33) permitía al productor insertar o
--      actualizar cualquier arco donde su comunidad fuera un extremo, aunque el
--      otro extremo no fuera la sede de un centro de acopio. Un cliente con la
--      anon key podía saltarse la Server Action y "envenenar" la matriz de
--      distancias de toda su comunidad. Ahora el otro extremo debe pertenecer a
--      un centro de acopio activo cuya comunidad también esté activa.
--
-- No se debilita RLS: el endurecimiento solo restringe escrituras; SELECT se
-- mantiene igual para no ocultar registros históricos.
-- Orden de ejecución: 34 (después de 33)
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Cierre automático de rutas cuyas cargas están todas recogidas
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.completar_ruta_si_recogida(p_id_ruta integer)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total integer;
  v_recogidas integer;
  v_filas integer := 0;
BEGIN
  IF p_id_ruta IS NULL OR p_id_ruta <= 0 THEN
    RETURN false;
  END IF;

  SELECT
    COUNT(*),
    COUNT(*) FILTER (WHERE c.estado = 'recogida')
  INTO v_total, v_recogidas
  FROM public.carga c
  WHERE c.id_ruta = p_id_ruta;

  IF v_total = 0 OR v_recogidas <> v_total THEN
    RETURN false;
  END IF;

  UPDATE public.ruta
  SET estado = 'completada'
  WHERE id_ruta = p_id_ruta
    AND estado <> 'completada';

  GET DIAGNOSTICS v_filas = ROW_COUNT;
  RETURN v_filas > 0;
END;
$$;

-- Función interna: la invocan las RPC SECURITY DEFINER (dueño de las tablas).
REVOKE ALL ON FUNCTION public.completar_ruta_si_recogida(integer) FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.completar_ruta_si_recogida(integer) IS
  'Cierra una ruta (estado completada) cuando todas sus cargas están recogidas. Uso interno de las RPC del productor.';

-- Backfill: completa rutas históricas que ya tienen todas sus cargas recogidas.
UPDATE public.ruta r
SET estado = 'completada'
WHERE r.estado <> 'completada'
  AND EXISTS (
    SELECT 1 FROM public.carga c WHERE c.id_ruta = r.id_ruta
  )
  AND NOT EXISTS (
    SELECT 1 FROM public.carga c
    WHERE c.id_ruta = r.id_ruta
      AND c.estado <> 'recogida'
  );

-- ----------------------------------------------------------------------------
-- 2. RPC de marcado: al marcar las cargas propias como recogidas, si ya no
--    queda ninguna pendiente en la ruta, se completa la ruta.
-- ----------------------------------------------------------------------------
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

  PERFORM public.completar_ruta_si_recogida(p_id_ruta);

  RETURN v_actualizadas;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_marcar_cargas_recogidas_ruta_productor(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_marcar_cargas_recogidas_ruta_productor(integer) TO authenticated;

COMMENT ON FUNCTION public.rpc_marcar_cargas_recogidas_ruta_productor(integer) IS
  'Marca como recogidas las cargas propias de una ruta y completa la ruta si ya no queda ninguna carga pendiente.';

-- ----------------------------------------------------------------------------
-- 3. RPC de cambio de estado de carga: al dejar la última carga en recogida,
--    también se completa la ruta asociada.
-- ----------------------------------------------------------------------------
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
    -- Sin ruta: solo se permite alternar entre pendiente y recogida.
    IF p_estado = 'asignada' THEN
      RAISE EXCEPTION 'Asigna la carga a una ruta antes de marcarla como asignada.'
        USING ERRCODE = '23514';
    END IF;
  ELSE
    -- Con ruta: no se puede volver a pendiente y la ruta manda.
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
  END IF;

  PERFORM set_config('app.operacion_sistema', 'on', true);

  UPDATE public.carga
  SET estado = p_estado
  WHERE id_carga = p_id_carga;

  PERFORM set_config('app.operacion_sistema', 'off', true);

  IF v_carga.id_ruta IS NOT NULL THEN
    PERFORM public.completar_ruta_si_recogida(v_carga.id_ruta);
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_actualizar_estado_carga_productor(integer, varchar) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_actualizar_estado_carga_productor(integer, varchar) TO authenticated;

COMMENT ON FUNCTION public.rpc_actualizar_estado_carga_productor(integer, varchar) IS
  'Cambia el estado de una carga propia y completa la ruta si con ello todas sus cargas quedan recogidas.';

-- ----------------------------------------------------------------------------
-- 4. Endurecer escritura en public.distancia: el otro extremo debe ser la
--    comunidad de un centro de acopio activo (y comunidad activa).
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.es_comunidad_de_centro_activo(p_id_comunidad integer)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.centro_acopio ca
    JOIN public.comunidad c ON c.id_comunidad = ca.id_comunidad
    WHERE ca.id_comunidad = p_id_comunidad
      AND ca.activo = true
      AND c.activo = true
  );
$$;

REVOKE ALL ON FUNCTION public.es_comunidad_de_centro_activo(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.es_comunidad_de_centro_activo(integer) TO authenticated;

COMMENT ON FUNCTION public.es_comunidad_de_centro_activo(integer) IS
  'Indica si la comunidad es sede de un centro de acopio activo con comunidad activa.';

DROP POLICY IF EXISTS "distancia_insert" ON public.distancia;
CREATE POLICY "distancia_insert" ON public.distancia
  FOR INSERT TO authenticated
  WITH CHECK (
    public.es_administrador()
    OR (
      auth.uid() IS NOT NULL
      AND public.mi_comunidad_id() IS NOT NULL
      AND id_origen <> id_destino
      AND (
        (
          id_origen = public.mi_comunidad_id()
          AND public.es_comunidad_de_centro_activo(id_destino)
        )
        OR (
          id_destino = public.mi_comunidad_id()
          AND public.es_comunidad_de_centro_activo(id_origen)
        )
      )
    )
  );

DROP POLICY IF EXISTS "distancia_update" ON public.distancia;
CREATE POLICY "distancia_update" ON public.distancia
  FOR UPDATE TO authenticated
  USING (
    public.es_administrador()
    OR (
      auth.uid() IS NOT NULL
      AND public.mi_comunidad_id() IS NOT NULL
      AND (
        (
          id_origen = public.mi_comunidad_id()
          AND public.es_comunidad_de_centro_activo(id_destino)
        )
        OR (
          id_destino = public.mi_comunidad_id()
          AND public.es_comunidad_de_centro_activo(id_origen)
        )
      )
    )
  )
  WITH CHECK (
    public.es_administrador()
    OR (
      auth.uid() IS NOT NULL
      AND public.mi_comunidad_id() IS NOT NULL
      AND id_origen <> id_destino
      AND (
        (
          id_origen = public.mi_comunidad_id()
          AND public.es_comunidad_de_centro_activo(id_destino)
        )
        OR (
          id_destino = public.mi_comunidad_id()
          AND public.es_comunidad_de_centro_activo(id_origen)
        )
      )
    )
  );

COMMIT;
