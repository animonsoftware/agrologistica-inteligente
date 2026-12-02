-- ============================================================================
-- 25_rutas_optimizadas_productor.sql
-- Persistencia atómica de varias rutas del productor.
--
-- El optimizador del productor reparte sus cargas pendientes entre sus propios
-- vehículos. Para no dejar rutas a medias si una asignación falla, esta RPC
-- recibe el arreglo de asignaciones y delega cada una a
-- rpc_crear_ruta_productor (migración 24) dentro de la misma transacción.
--
-- Formato de p_asignaciones:
--   [
--     { "id_vehiculo": 1, "ids_carga": [10, 11] },
--     { "id_vehiculo": 2, "ids_carga": [12] }
--   ]
--
-- Si cualquier vehículo, carga, capacidad, fecha o distancia es inválida, la
-- excepción revierte todas las rutas ya insertadas en la misma llamada.
--
-- Orden de ejecución: 25 (después de 24)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.rpc_crear_rutas_productor(
  p_id_centro integer,
  p_fecha date,
  p_asignaciones jsonb
)
RETURNS integer[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_elemento jsonb;
  v_id_vehiculo integer;
  v_ids_carga integer[];
  v_ids_ruta integer[] := ARRAY[]::integer[];
  v_id_ruta integer;
BEGIN
  IF p_asignaciones IS NULL OR jsonb_typeof(p_asignaciones) <> 'array' THEN
    RAISE EXCEPTION 'No se recibieron rutas para crear.' USING ERRCODE = '22023';
  END IF;

  IF jsonb_array_length(p_asignaciones) = 0 THEN
    RAISE EXCEPTION 'No se recibieron rutas para crear.' USING ERRCODE = '22023';
  END IF;

  FOR v_elemento IN SELECT * FROM jsonb_array_elements(p_asignaciones)
  LOOP
    v_id_vehiculo := NULLIF(v_elemento->>'id_vehiculo', '')::integer;

    IF v_id_vehiculo IS NULL THEN
      RAISE EXCEPTION 'Cada asignación debe incluir un vehículo válido.'
        USING ERRCODE = '22023';
    END IF;

    IF v_elemento->'ids_carga' IS NULL
       OR jsonb_typeof(v_elemento->'ids_carga') <> 'array' THEN
      RAISE EXCEPTION 'La asignación del vehículo % no incluye cargas.',
        v_id_vehiculo USING ERRCODE = '22023';
    END IF;

    SELECT ARRAY_AGG(value::integer ORDER BY value::integer)
      INTO v_ids_carga
    FROM jsonb_array_elements_text(v_elemento->'ids_carga') AS t(value);

    IF v_ids_carga IS NULL OR array_length(v_ids_carga, 1) = 0 THEN
      RAISE EXCEPTION 'La asignación del vehículo % no incluye cargas.',
        v_id_vehiculo USING ERRCODE = '22023';
    END IF;

    v_id_ruta := public.rpc_crear_ruta_productor(
      v_id_vehiculo,
      p_id_centro,
      p_fecha,
      v_ids_carga
    );

    v_ids_ruta := array_append(v_ids_ruta, v_id_ruta);
  END LOOP;

  RETURN v_ids_ruta;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_crear_rutas_productor(integer, date, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_crear_rutas_productor(integer, date, jsonb) TO authenticated;

COMMENT ON FUNCTION public.rpc_crear_rutas_productor(integer, date, jsonb) IS
  'Crea atómicamente las rutas planificadas del productor autenticado a partir de sus asignaciones de cargas por vehículo.';
