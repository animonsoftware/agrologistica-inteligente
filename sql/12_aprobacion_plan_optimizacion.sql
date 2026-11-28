-- ============================================================================
-- 12_aprobacion_plan_optimizacion.sql
-- Permite guardar planes de optimización en estado 'borrador' sin modificar
-- las cargas hasta que el administrador apruebe explícitamente el plan.
-- Orden de ejecución: 12
-- ============================================================================

-- 1. Columnas de flujo de aprobación en public.plan_optimizacion
ALTER TABLE public.plan_optimizacion
  ADD COLUMN IF NOT EXISTS estado varchar(20) NOT NULL DEFAULT 'borrador'
    CHECK (estado IN ('borrador', 'aprobado', 'rechazado')),
  ADD COLUMN IF NOT EXISTS aprobado_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS aprobado_en timestamptz;

-- Los planes históricos ya persistidos con rutas se consideran aprobados
UPDATE public.plan_optimizacion
SET estado = 'aprobado'
WHERE estado = 'borrador'
  AND EXISTS (
    SELECT 1 FROM public.ruta r
    WHERE r.fecha = plan_optimizacion.fecha_plan
      AND r.id_centro = plan_optimizacion.id_centro
  );

-- 2. RPC para guardar un plan en estado 'borrador' SIN modificar cargas ni rutas
CREATE OR REPLACE FUNCTION public.rpc_guardar_plan_borrador(
  p_fecha date,
  p_id_temporada integer,
  p_id_centro integer,
  p_algoritmo varchar,
  p_es_optima boolean,
  p_entrada_json jsonb,
  p_salida_json jsonb
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id_plan integer;
BEGIN
  IF NOT public.es_administrador() THEN
    RAISE EXCEPTION 'Acceso denegado: solo el administrador puede guardar planes.';
  END IF;

  INSERT INTO public.plan_optimizacion (
    id_temporada,
    id_centro,
    fecha_plan,
    algoritmo,
    es_optima,
    estado,
    entrada_json,
    salida_json,
    creado_por
  )
  VALUES (
    p_id_temporada,
    p_id_centro,
    p_fecha,
    p_algoritmo,
    COALESCE(p_es_optima, false),
    'borrador',
    p_entrada_json,
    p_salida_json,
    auth.uid()
  )
  RETURNING id_plan INTO v_id_plan;

  RETURN v_id_plan;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_guardar_plan_borrador(date, integer, integer, varchar, boolean, jsonb, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_guardar_plan_borrador(date, integer, integer, varchar, boolean, jsonb, jsonb) TO authenticated;

-- 3. RPC transaccional para aprobar un plan borrador, crear rutas y asignar cargas
CREATE OR REPLACE FUNCTION public.rpc_aprobar_plan_rutas(
  p_id_plan integer,
  p_reemplazar_planificadas boolean DEFAULT false
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan public.plan_optimizacion%ROWTYPE;
  v_rutas jsonb;
  v_ruta jsonb;
  v_id_ruta integer;
  v_orden integer;
  v_id_comunidad integer;
  v_id_carga integer;
  v_rows integer;
BEGIN
  IF NOT public.es_administrador() THEN
    RAISE EXCEPTION 'Acceso denegado: solo el administrador puede aprobar planes.';
  END IF;

  SELECT * INTO v_plan
  FROM public.plan_optimizacion
  WHERE id_plan = p_id_plan
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El plan % no existe.', p_id_plan;
  END IF;

  IF v_plan.estado <> 'borrador' THEN
    RAISE EXCEPTION 'El plan % ya fue procesado (estado actual: %).', p_id_plan, v_plan.estado;
  END IF;

  v_rutas := v_plan.salida_json->'rutas';
  IF v_rutas IS NULL OR jsonb_array_length(v_rutas) = 0 THEN
    RAISE EXCEPTION 'El plan % no contiene rutas para aprobar.', p_id_plan;
  END IF;

  IF p_reemplazar_planificadas THEN
    UPDATE public.carga
    SET estado = 'pendiente', id_ruta = NULL
    WHERE id_ruta IN (
      SELECT id_ruta FROM public.ruta
      WHERE fecha = v_plan.fecha_plan AND id_centro = v_plan.id_centro AND estado = 'planificada'
    )
    AND estado = 'asignada';

    DELETE FROM public.ruta
    WHERE fecha = v_plan.fecha_plan AND id_centro = v_plan.id_centro AND estado = 'planificada';
  END IF;

  FOR v_ruta IN SELECT * FROM jsonb_array_elements(v_rutas)
  LOOP
    INSERT INTO public.ruta (
      fecha, distancia_total_km, costo_total, estado, id_vehiculo, id_centro
    )
    VALUES (
      v_plan.fecha_plan,
      (v_ruta->>'distancia_total_km')::numeric(10,2),
      (v_ruta->'desglose_costo'->>'total')::numeric(12,2),
      'planificada',
      (v_ruta->>'id_vehiculo')::integer,
      v_plan.id_centro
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

      GET DIAGNOSTICS v_rows = ROW_COUNT;
      IF v_rows = 0 THEN
        RAISE EXCEPTION 'La carga % ya no está pendiente y no puede asignarse.', v_id_carga;
      END IF;
    END LOOP;
  END LOOP;

  UPDATE public.plan_optimizacion
  SET estado = 'aprobado',
      aprobado_por = auth.uid(),
      aprobado_en = now()
  WHERE id_plan = p_id_plan;

  RETURN p_id_plan;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_aprobar_plan_rutas(integer, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_aprobar_plan_rutas(integer, boolean) TO authenticated;
