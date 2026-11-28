-- =============================================================================
-- Migración 09: Vistas de reportes y exportación JSON
-- Proyecto: AgroLogística Inteligente — EMI Riberalta
-- Ejecutar en Supabase SQL Editor. No destructiva / idempotente.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Vista: Cargas por comunidad y temporada (RF-15)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.v_cargas_por_comunidad_temporada AS
SELECT
  com.nombre                              AS comunidad,
  t.nombre                                AS temporada,
  COUNT(cg.id_carga)                      AS cantidad_cargas,
  SUM(cg.cantidad_kg)                     AS total_kg,
  AVG(cg.cantidad_kg)                     AS promedio_kg,
  MIN(cg.fecha_disponible)                AS primera_disponibilidad,
  MAX(cg.fecha_disponible)                AS ultima_disponibilidad
FROM public.carga cg
JOIN public.productor p  ON p.id_productor  = cg.id_productor
JOIN public.comunidad com ON com.id_comunidad = p.id_comunidad
JOIN public.temporada t  ON t.id_temporada  = cg.id_temporada
GROUP BY com.nombre, t.nombre
ORDER BY t.nombre DESC, total_kg DESC;

COMMENT ON VIEW public.v_cargas_por_comunidad_temporada IS
  'Reporte RF-15: cargas declaradas agrupadas por comunidad y temporada. Solo lectura.';

-- ---------------------------------------------------------------------------
-- Vista: Costo por vehículo y ruta (RF-15)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.v_costo_por_vehiculo_ruta AS
SELECT
  v.placa                                 AS vehiculo,
  ca.nombre                               AS centro_acopio,
  r.fecha,
  r.distancia_total_km,
  r.costo_total,
  r.estado,
  COUNT(vi.id_comunidad)                  AS paradas,
  SUM(cg.cantidad_kg)                     AS kg_transportados
FROM public.ruta r
JOIN public.vehiculo     v  ON v.id_vehiculo = r.id_vehiculo
JOIN public.centro_acopio ca ON ca.id_centro  = r.id_centro
LEFT JOIN public.visita  vi ON vi.id_ruta     = r.id_ruta
LEFT JOIN public.carga   cg ON cg.id_ruta     = r.id_ruta
GROUP BY v.placa, ca.nombre, r.id_ruta, r.fecha, r.distancia_total_km, r.costo_total, r.estado
ORDER BY r.fecha DESC;

COMMENT ON VIEW public.v_costo_por_vehiculo_ruta IS
  'Reporte RF-15: costos operativos por vehículo y ruta. Solo lectura.';

-- ---------------------------------------------------------------------------
-- RLS en vistas: solo autenticados pueden leer
-- (Las vistas heredan la seguridad de las tablas subyacentes via RLS.)
-- Para que sean accesibles con anon_key en contextos de reporte, otorgar:
-- ---------------------------------------------------------------------------
GRANT SELECT ON public.v_cargas_por_comunidad_temporada TO authenticated;
GRANT SELECT ON public.v_costo_por_vehiculo_ruta         TO authenticated;
-- NO otorgar a anon (las tablas base ya tienen RLS que bloquea anon).

-- ---------------------------------------------------------------------------
-- Función: Exportar plan como JSON (RF-14 / RF-15)
-- Devuelve la SalidaSolver en formato JSON para descarga.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.exportar_plan_json(p_id_plan INTEGER)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan public.plan_optimizacion;
  v_rutas JSONB;
BEGIN
  -- Verificar que el plan existe
  SELECT * INTO v_plan FROM public.plan_optimizacion WHERE id_plan = p_id_plan;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Plan % no encontrado', p_id_plan;
  END IF;

  -- Construir rutas con visitas y cargas
  SELECT jsonb_agg(
    jsonb_build_object(
      'id_ruta',           r.id_ruta,
      'fecha',             r.fecha,
      'vehiculo',          v.placa,
      'centro_acopio',     ca.nombre,
      'distancia_total_km', r.distancia_total_km,
      'costo_total',       r.costo_total,
      'estado',            r.estado,
      'visitas',           (
        SELECT jsonb_agg(jsonb_build_object(
          'orden',      vi.orden,
          'comunidad',  com.nombre
        ) ORDER BY vi.orden)
        FROM public.visita vi
        JOIN public.comunidad com ON com.id_comunidad = vi.id_comunidad
        WHERE vi.id_ruta = r.id_ruta
      ),
      'cargas', (
        SELECT jsonb_agg(jsonb_build_object(
          'id_carga',    cg.id_carga,
          'cantidad_kg', cg.cantidad_kg,
          'productor',   pr.nombre
        ))
        FROM public.carga cg
        JOIN public.productor pr ON pr.id_productor = cg.id_productor
        WHERE cg.id_ruta = r.id_ruta
      )
    )
  )
  INTO v_rutas
  FROM public.ruta r
  JOIN public.vehiculo     v  ON v.id_vehiculo = r.id_vehiculo
  JOIN public.centro_acopio ca ON ca.id_centro  = r.id_centro
  WHERE r.id_ruta = ANY(v_plan.rutas_ids);

  RETURN jsonb_build_object(
    'id_plan',           v_plan.id_plan,
    'fecha_generacion',  v_plan.fecha_generacion,
    'algoritmo',         v_plan.algoritmo,
    'es_optima',         v_plan.es_optima,
    'distancia_total_km', v_plan.distancia_total_km,
    'costo_total',       v_plan.costo_total,
    'rutas',             COALESCE(v_rutas, '[]'::jsonb)
  );
END;
$$;

COMMENT ON FUNCTION public.exportar_plan_json IS
  'RF-14: Exporta un plan de optimización completo como JSONB para descarga. SECURITY DEFINER con search_path fijo.';

GRANT EXECUTE ON FUNCTION public.exportar_plan_json TO authenticated;
-- NO otorgar a anon.
