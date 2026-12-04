-- ============================================================================
-- 03_pruebas.sql
-- Verificación de conteos esperados y pruebas negativas de integridad.
-- Orden de ejecución: 3 (ejecutar en SQL Editor de Supabase)
-- Las secciones 3 y 4 requieren haber aplicado sql/19_autogestion_productor_vehiculos.sql
-- y sql/20_autonomia_productor.sql.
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
    INSERT INTO public.temporada (nombre, fecha_inicio, fecha_fin, activo)
    VALUES ('Zafra Invalida', '2026-12-01', '2026-11-01', false);
    RAISE EXCEPTION 'FALLO Prueba D: aceptó fechas invertidas';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'OK Prueba D: rechazó fechas invertidas';
  END;

  -- Prueba E: precio de combustible negativo debe fallar (migración 19)
  DECLARE
    v_id_vehiculo integer;
  BEGIN
    SELECT id_vehiculo INTO v_id_vehiculo
    FROM public.vehiculo_tarifa
    ORDER BY id_vehiculo
    LIMIT 1;

    IF v_id_vehiculo IS NULL THEN
      RAISE NOTICE 'SKIP Prueba E: no hay tarifas para probar';
    ELSE
      BEGIN
        UPDATE public.vehiculo_tarifa
        SET precio_combustible_litro = -1
        WHERE id_vehiculo = v_id_vehiculo;
        RAISE EXCEPTION 'FALLO Prueba E: aceptó precio de combustible negativo';
      EXCEPTION WHEN check_violation THEN
        RAISE NOTICE 'OK Prueba E: rechazó precio de combustible negativo';
      END;
    END IF;
  END;
END $$;

-- 3. Verificación de estructura de la migración 19 (autoservicio) --------------
SELECT
  (SELECT is_nullable FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'productor'
     AND column_name = 'ci') AS productor_ci_nullable,
  (SELECT is_nullable FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'productor'
     AND column_name = 'id_comunidad') AS productor_comunidad_nullable,
  (SELECT COUNT(*) FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'vehiculo'
     AND column_name = 'owner_id') AS vehiculo_owner_id,
  (SELECT COUNT(*) FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'vehiculo_tarifa'
     AND column_name = 'precio_combustible_litro') AS tarifa_precio_combustible,
  (SELECT COUNT(*) FROM pg_proc p
   JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public'
     AND p.proname IN ('actualizar_mi_productor', 'es_dueno_vehiculo')) AS funciones_autoservicio,
  (SELECT COUNT(*) FROM pg_policies
   WHERE schemaname = 'public' AND tablename = 'vehiculo'
     AND policyname IN ('vehiculo_select', 'vehiculo_insert', 'vehiculo_update', 'vehiculo_delete')) AS politicas_vehiculo,
  (SELECT COUNT(*) FROM pg_policies
   WHERE schemaname = 'public' AND tablename = 'vehiculo_tarifa'
     AND policyname IN ('tarifa_select', 'tarifa_insert', 'tarifa_update', 'tarifa_delete')) AS politicas_tarifa;

-- 4. Verificación de estructura de la migración 20 (autonomía del productor) ----
-- Esperado: productor_sin_update = 1, productor_insert_sin_dueno = 1,
-- carga_insert_propia = 1, vehiculo_insert_dueno_o_base = 1,
-- funcion_tarifa = 1 y politicas_autonomia = 15.
SELECT
  (SELECT COUNT(*) FROM pg_policies
   WHERE schemaname = 'public' AND tablename = 'productor'
     AND policyname = 'productor_update'
     AND COALESCE(qual, '') LIKE '%false%'
     AND COALESCE(with_check, '') LIKE '%false%') AS productor_sin_update,
  (SELECT COUNT(*) FROM pg_policies
   WHERE schemaname = 'public' AND tablename = 'productor'
     AND policyname = 'productor_insert'
     AND COALESCE(with_check, '') LIKE '%owner_id IS NULL%') AS productor_insert_sin_dueno,
  (SELECT COUNT(*) FROM pg_policies
   WHERE schemaname = 'public' AND tablename = 'carga'
     AND policyname = 'carga_insert'
     AND COALESCE(with_check, '') LIKE '%owner_id = auth.uid()%') AS carga_insert_propia,
  (SELECT COUNT(*) FROM pg_policies
   WHERE schemaname = 'public' AND tablename = 'vehiculo'
     AND policyname = 'vehiculo_insert'
     AND COALESCE(with_check, '') LIKE '%owner_id IS NULL%') AS vehiculo_insert_dueno_o_base,
  (SELECT COUNT(*) FROM pg_proc p
   JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public'
     AND p.proname = 'puede_gestionar_vehiculo') AS funcion_tarifa,
  (SELECT COUNT(*) FROM pg_policies
   WHERE schemaname = 'public'
     AND (
       (tablename = 'productor' AND policyname IN ('productor_insert', 'productor_update', 'productor_delete'))
       OR (tablename = 'carga' AND policyname IN ('carga_select', 'carga_insert', 'carga_update', 'carga_delete'))
       OR (tablename = 'vehiculo' AND policyname IN ('vehiculo_select', 'vehiculo_insert', 'vehiculo_update', 'vehiculo_delete'))
       OR (tablename = 'vehiculo_tarifa' AND policyname IN ('tarifa_select', 'tarifa_insert', 'tarifa_update', 'tarifa_delete'))
     )
  ) AS politicas_autonomia;

-- 5. Verificación de estructura de la migración 38 (lugar de recogida) ---------
-- Esperado: carga_comunidad_recogida = 1, fk_carga_comunidad_recogida = 1,
-- trigger_carga_comunidad_recogida = 1 y funcion_ruta_productor = 1.
SELECT
  (SELECT COUNT(*) FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'carga'
     AND column_name = 'id_comunidad_recogida') AS carga_comunidad_recogida,
  (SELECT COUNT(*) FROM pg_constraint
   WHERE conname = 'fk_carga_comunidad_recogida') AS fk_carga_comunidad_recogida,
  (SELECT COUNT(*) FROM pg_trigger
   WHERE tgname = 'trg_carga_comunidad_recogida') AS trigger_carga_comunidad_recogida,
  (SELECT COUNT(*) FROM pg_proc p
   JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public'
     AND p.proname = 'rpc_crear_ruta_productor') AS funcion_ruta_productor;
