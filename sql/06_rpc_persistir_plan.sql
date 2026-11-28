-- ============================================================================
-- 06_rpc_persistir_plan.sql
-- Funciones RPC transaccionales para persistir planes CVRP y cerrar rutas.
-- Orden de ejecución: 6
-- ============================================================================

-- 1. Persistir plan de rutas en una sola transacción atómica
CREATE OR REPLACE FUNCTION public.rpc_persistir_plan_rutas(
  p_fecha date,
  p_id_temporada integer,
  p_id_centro integer,
  p_algoritmo varchar,
  p_entrada_json jsonb,
  p_salida_json jsonb,
  p_rutas jsonb,
  p_reemplazar_planificadas boolean DEFAULT false
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id_plan integer;
  v_ruta jsonb;
  v_id_ruta integer;
  v_orden integer;
  v_id_comunidad integer;
  v_id_carga integer;
  v_rutas_activas integer;
BEGIN
  IF NOT public.es_administrador() THEN
    RAISE EXCEPTION 'Acceso denegado: solo el administrador puede persistir planes.';
  END IF;

  -- Proteger rutas en_curso o completadas en la misma fecha y centro
  SELECT COUNT(*) INTO v_rutas_activas
  FROM public.ruta
  WHERE fecha = p_fecha
    AND id_centro = p_id_centro
    AND estado IN ('en_curso', 'completada');

  IF v_rutas_activas > 0 AND p_reemplazar_planificadas THEN
    -- Nunca se sobrescriben rutas en_curso o completadas; solo se liberan planificadas
    NULL;
  END IF;

  IF p_reemplazar_planificadas THEN
    UPDATE public.carga
    SET estado = 'pendiente', id_ruta = NULL
    WHERE id_ruta IN (
      SELECT id_ruta FROM public.ruta
      WHERE fecha = p_fecha AND id_centro = p_id_centro AND estado = 'planificada'
    )
    AND estado = 'asignada';

    DELETE FROM public.ruta
    WHERE fecha = p_fecha AND id_centro = p_id_centro AND estado = 'planificada';
  END IF;

  -- Guardar auditoría JSON del plan
  INSERT INTO public.plan_optimizacion (
    id_temporada, id_centro, fecha_plan, algoritmo, es_optima,
    entrada_json, salida_json, creado_por
  )
  VALUES (
    p_id_temporada, p_id_centro, p_fecha, p_algoritmo, false,
    p_entrada_json, p_salida_json, auth.uid()
  )
  RETURNING id_plan INTO v_id_plan;

  -- Insertar cada ruta, sus visitas, su desglose de costos y asignar cargas
  FOR v_ruta IN SELECT * FROM jsonb_array_elements(p_rutas)
  LOOP
    INSERT INTO public.ruta (
      fecha, distancia_total_km, costo_total, estado, id_vehiculo, id_centro
    )
    VALUES (
      p_fecha,
      (v_ruta->>'distancia_total_km')::numeric(10,2),
      (v_ruta->'desglose_costo'->>'total')::numeric(12,2),
      'planificada',
      (v_ruta->>'id_vehiculo')::integer,
      p_id_centro
    )
    RETURNING id_ruta INTO v_id_ruta;

    INSERT INTO public.ruta_costo_detalle (
      id_ruta, costo_combustible, costo_mantenimiento,
      costo_chofer, costo_ayudantes, costo_total
    )
    VALUES (
      v_id_ruta,
      (v_ruta->'desglose_costo'->>'combustible')::numeric(12,2),
      (v_ruta->'desglose_costo'->>'mantenimiento')::numeric(12,2),
      (v_ruta->'desglose_costo'->>'chofer')::numeric(10,2),
      (v_ruta->'desglose_costo'->>'ayudantes')::numeric(10,2),
      (v_ruta->'desglose_costo'->>'total')::numeric(12,2)
    );

    v_orden := 1;
    FOR v_id_comunidad IN
      SELECT (val)::integer FROM jsonb_array_elements_text(v_ruta->'secuencia_comunidades') AS val
    LOOP
      INSERT INTO public.visita (id_ruta, id_comunidad, orden)
      VALUES (v_id_ruta, v_id_comunidad, v_orden);
      v_orden := v_orden + 1;
    END LOOP;

    FOR v_id_carga IN
      SELECT (val)::integer FROM jsonb_array_elements_text(v_ruta->'cargas_asignadas') AS val
    LOOP
      UPDATE public.carga
      SET estado = 'asignada', id_ruta = v_id_ruta
      WHERE id_carga = v_id_carga AND estado = 'pendiente';
    END LOOP;
  END LOOP;

  RETURN v_id_plan;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_persistir_plan_rutas(date, integer, integer, varchar, jsonb, jsonb, jsonb, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_persistir_plan_rutas(date, integer, integer, varchar, jsonb, jsonb, jsonb, boolean) TO authenticated;

-- 2. Cerrar una ruta completada y marcar sus cargas como 'recogida' (RF-14)
CREATE OR REPLACE FUNCTION public.rpc_cerrar_ruta(p_id_ruta integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.es_administrador() THEN
    RAISE EXCEPTION 'Acceso denegado: solo el administrador puede cerrar rutas.';
  END IF;

  UPDATE public.ruta
  SET estado = 'completada'
  WHERE id_ruta = p_id_ruta
    AND estado IN ('planificada', 'en_curso');

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La ruta % no existe o ya fue completada.', p_id_ruta;
  END IF;

  UPDATE public.carga
  SET estado = 'recogida'
  WHERE id_ruta = p_id_ruta
    AND estado = 'asignada';
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_cerrar_ruta(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_cerrar_ruta(integer) TO authenticated;
