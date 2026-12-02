-- ============================================================================
-- 22_caracteristica_vehiculo.sql
-- AgroLogística Inteligente - "Placa" pasa a ser "Característica o placa"
-- Permite texto libre (placa, color, tipo de vehículo) cuando el vehículo
-- no tiene placa. Se conserva la columna interna `placa` para no romper
-- vistas, reportes ni RPC existentes.
-- Orden de ejecución: 22 (requiere migraciones 01 a 21 aplicadas)
--
-- PostgreSQL no permite ALTER COLUMN TYPE si una vista depende de la columna,
-- por eso se elimina y recrea la vista v_costo_por_vehiculo_ruta.
-- ============================================================================

-- 1. Eliminar la vista dependiente de vehiculo.placa.
DROP VIEW IF EXISTS public.v_costo_por_vehiculo_ruta;

-- 2. Ampliar de varchar(10) a varchar(80) para admitir descripciones.
ALTER TABLE public.vehiculo
  ALTER COLUMN placa TYPE varchar(80);

COMMENT ON COLUMN public.vehiculo.placa IS
  'Característica o placa del vehículo (texto libre: placa, color, tipo).';

-- 3. Recrear la vista tal como estaba en la migración 09.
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

-- 4. Restaurar permisos y modo de seguridad (como en migraciones 09 y 17).
GRANT SELECT ON public.v_costo_por_vehiculo_ruta TO authenticated;
ALTER VIEW public.v_costo_por_vehiculo_ruta SET (security_invoker = true);
