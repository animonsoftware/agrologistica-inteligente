-- ============================================================================
-- 03_pruebas.sql
-- Verificación de conteos esperados y pruebas negativas de integridad.
-- Orden de ejecución: 3 (ejecutar en SQL Editor de Supabase)
-- ============================================================================

-- 1. Conteos mínimos esperados tras 02_datos_ejemplo.sql
SELECT 'comunidad' AS tabla, COUNT(*) AS total FROM public.comunidad
UNION ALL
SELECT 'centro_acopio', COUNT(*) FROM public.centro_acopio
UNION ALL
SELECT 'productor', COUNT(*) FROM public.productor
UNION ALL
SELECT 'temporada', COUNT(*) FROM public.temporada
UNION ALL
SELECT 'vehiculo', COUNT(*) FROM public.vehiculo
UNION ALL
SELECT 'distancia', COUNT(*) FROM public.distancia
UNION ALL
SELECT 'carga', COUNT(*) FROM public.carga;

-- 2. Pruebas negativas (cada bloque debe lanzar excepción capturada = PASS)
DO $$
BEGIN
  -- Prueba A: latitud fuera de rango (> 90) debe fallar
  BEGIN
    INSERT INTO public.comunidad (nombre, latitud, longitud)
    VALUES ('Invalida', 95.000000, -66.000000);
    RAISE EXCEPTION 'FALLO Prueba A: aceptó latitud > 90';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'OK Prueba A: rechazó latitud fuera de rango';
  END;

  -- Prueba B: distancia con mismo origen y destino debe fallar
  BEGIN
    INSERT INTO public.distancia (id_origen, id_destino, distancia_km)
    SELECT id_comunidad, id_comunidad, 10.00 FROM public.comunidad LIMIT 1;
    RAISE EXCEPTION 'FALLO Prueba B: aceptó id_origen = id_destino';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'OK Prueba B: rechazó arco reflexivo';
  END;

  -- Prueba C: carga pendiente con id_ruta NO nulo debe fallar (o asignada con id_ruta NULL)
  BEGIN
    INSERT INTO public.carga (cantidad_kg, estado, id_productor, id_temporada, id_ruta)
    SELECT 100.00, 'asignada', id_productor, (SELECT id_temporada FROM public.temporada LIMIT 1), NULL
    FROM public.productor LIMIT 1;
    RAISE EXCEPTION 'FALLO Prueba C: aceptó estado asignada sin id_ruta';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'OK Prueba C: rechazó incoherencia estado/id_ruta';
  END;

  -- Prueba D: temporada con fecha_fin <= fecha_inicio debe fallar
  BEGIN
    INSERT INTO public.temporada (nombre, fecha_inicio, fecha_fin)
    VALUES ('Zafra Invalida', '2026-12-01', '2026-11-01');
    RAISE EXCEPTION 'FALLO Prueba D: aceptó fechas invertidas';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'OK Prueba D: rechazó fechas invertidas';
  END;
END $$;
