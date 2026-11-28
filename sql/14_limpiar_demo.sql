-- ============================================================================
-- 14_limpiar_demo.sql
-- Elimina EXCLUSIVAMENTE los registros marcados como DEMO por sql/13_seed_demo.sql.
-- Respeta todas las demás filas reales o de otros módulos.
-- ============================================================================

BEGIN;

-- 1. Liberar cargas asociadas a rutas DEMO y eliminar cargas DEMO
DELETE FROM public.carga
WHERE id_temporada IN (
    SELECT id_temporada FROM public.temporada WHERE nombre LIKE '[DEMO] %'
  )
  OR id_productor IN (
    SELECT id_productor FROM public.productor WHERE ci LIKE 'DEMO-%'
  );

-- 2. Eliminar rutas DEMO (visita y ruta_costo_detalle caen en cascada o explícito)
DELETE FROM public.ruta_costo_detalle
WHERE id_ruta IN (
  SELECT r.id_ruta
  FROM public.ruta r
  LEFT JOIN public.vehiculo v ON v.id_vehiculo = r.id_vehiculo
  LEFT JOIN public.centro_acopio ca ON ca.id_centro = r.id_centro
  WHERE v.placa LIKE 'DEMO-%' OR ca.nombre LIKE '[DEMO] %'
);

DELETE FROM public.ruta
WHERE id_vehiculo IN (SELECT id_vehiculo FROM public.vehiculo WHERE placa LIKE 'DEMO-%')
   OR id_centro IN (SELECT id_centro FROM public.centro_acopio WHERE nombre LIKE '[DEMO] %');

-- 3. Eliminar planes de optimización DEMO
DELETE FROM public.plan_optimizacion
WHERE id_temporada IN (SELECT id_temporada FROM public.temporada WHERE nombre LIKE '[DEMO] %')
   OR id_centro IN (SELECT id_centro FROM public.centro_acopio WHERE nombre LIKE '[DEMO] %');

-- 4. Eliminar productores DEMO
DELETE FROM public.productor
WHERE ci LIKE 'DEMO-%' OR nombre LIKE '[DEMO] %';

-- 5. Eliminar distancias asociadas a comunidades o centros DEMO
DELETE FROM public.distancia_centro
WHERE id_centro IN (SELECT id_centro FROM public.centro_acopio WHERE nombre LIKE '[DEMO] %')
   OR id_comunidad IN (SELECT id_comunidad FROM public.comunidad WHERE nombre LIKE '[DEMO] %');

DELETE FROM public.distancia
WHERE id_origen IN (SELECT id_comunidad FROM public.comunidad WHERE nombre LIKE '[DEMO] %')
   OR id_destino IN (SELECT id_comunidad FROM public.comunidad WHERE nombre LIKE '[DEMO] %');

-- 6. Eliminar centros de acopio DEMO
DELETE FROM public.centro_acopio
WHERE nombre LIKE '[DEMO] %';

-- 7. Eliminar vehículos y tarifas DEMO
DELETE FROM public.vehiculo_tarifa
WHERE id_vehiculo IN (SELECT id_vehiculo FROM public.vehiculo WHERE placa LIKE 'DEMO-%');

DELETE FROM public.vehiculo
WHERE placa LIKE 'DEMO-%';

-- 8. Eliminar temporada y configuración de costos DEMO
DELETE FROM public.temporada
WHERE nombre LIKE '[DEMO] %';

DELETE FROM public.configuracion_costos
WHERE nombre LIKE '[DEMO] %';

-- 9. Eliminar comunidades DEMO
DELETE FROM public.comunidad
WHERE nombre LIKE '[DEMO] %';

COMMIT;
