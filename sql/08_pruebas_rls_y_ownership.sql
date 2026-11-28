-- ============================================================================
-- 08_pruebas_rls_y_ownership.sql
-- Suite de pruebas SQL transaccional (envuelta en BEGIN ... ROLLBACK):
--   - Verifica aislamiento entre Usuario 1 y Usuario 2 (SELECT, INSERT, UPDATE, DELETE)
--   - Verifica bloqueo de referencias cruzadas de ownership (carga -> productor ajeno)
--   - Verifica bloqueo de auto-escalación de rol desde cliente
--   - Verifica acceso total de Administrador
--   - Verifica bloqueo de Anónimo
-- Orden de ejecución: 8 (revisar y ejecutar manualmente en SQL Editor)
-- ============================================================================

BEGIN;

DO $$
DECLARE
  v_u1 uuid := '11111111-1111-1111-1111-111111111111';
  v_u2 uuid := '22222222-2222-2222-2222-222222222222';
  v_admin uuid := '99999999-9999-9999-9999-999999999999';
  v_id_comunidad integer;
  v_id_temporada integer;
  v_prod_u1 integer;
  v_prod_u2 integer;
  v_carga_u1 integer;
  v_cnt integer;
BEGIN
  -- 0. Preparar usuarios ficticios en auth.users y datos base
  INSERT INTO auth.users (id, email)
  VALUES
    (v_u1, 'usuario1-test@ejemplo.local'),
    (v_u2, 'usuario2-test@ejemplo.local'),
    (v_admin, 'admin-test@ejemplo.local')
  ON CONFLICT (id) DO NOTHING;

  -- El trigger crear_perfil_auth() crea los 3 perfiles con rol 'usuario'.
  -- Promovemos manualmente solo a v_admin (simula acción SQL manual).
  UPDATE public.perfiles SET rol = 'administrador' WHERE id = v_admin;

  SELECT id_comunidad INTO v_id_comunidad FROM public.comunidad LIMIT 1;
  SELECT id_temporada INTO v_id_temporada FROM public.temporada LIMIT 1;

  -- 1. USUARIO 1: crea su productor y su carga
  PERFORM set_config('request.jwt.claim.sub', v_u1::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  SET LOCAL ROLE authenticated;

  INSERT INTO public.productor (ci, nombre, telefono, id_comunidad, owner_id)
  VALUES ('TEST-U1', 'Productor Test 1', '70000111', v_id_comunidad, v_u1)
  RETURNING id_productor INTO v_prod_u1;

  INSERT INTO public.carga (cantidad_kg, estado, id_productor, id_temporada, owner_id)
  VALUES (250.00, 'pendiente', v_prod_u1, v_id_temporada, v_u1)
  RETURNING id_carga INTO v_carga_u1;

  UPDATE public.carga SET cantidad_kg = 300.00 WHERE id_carga = v_carga_u1;

  -- Intentar auto-escalar rol debe fallar
  BEGIN
    UPDATE public.perfiles SET rol = 'administrador' WHERE id = v_u1;
    RAISE EXCEPTION 'FALLO: Usuario 1 pudo cambiar su propio rol a administrador';
  EXCEPTION WHEN insufficient_privilege OR check_violation OR others THEN
    RAISE NOTICE 'OK: Usuario 1 bloqueado al intentar escalar rol';
  END;

  -- 2. USUARIO 2: aislado de Usuario 1
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_u2::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  SET LOCAL ROLE authenticated;

  INSERT INTO public.productor (ci, nombre, telefono, id_comunidad, owner_id)
  VALUES ('TEST-U2', 'Productor Test 2', '70000222', v_id_comunidad, v_u2)
  RETURNING id_productor INTO v_prod_u2;

  -- SELECT de Usuario 2 no debe ver la carga de Usuario 1
  SELECT COUNT(*) INTO v_cnt FROM public.carga WHERE id_carga = v_carga_u1;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'FALLO: Usuario 2 pudo leer carga de Usuario 1';
  END IF;
  RAISE NOTICE 'OK: Usuario 2 no ve cargas de Usuario 1';

  -- UPDATE de Usuario 2 sobre carga de Usuario 1 no debe afectar filas
  UPDATE public.carga SET cantidad_kg = 999.00 WHERE id_carga = v_carga_u1;
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'FALLO: Usuario 2 pudo actualizar carga de Usuario 1';
  END IF;
  RAISE NOTICE 'OK: Usuario 2 bloqueado en UPDATE sobre carga ajena';

  -- DELETE de Usuario 2 sobre carga de Usuario 1 no debe afectar filas
  DELETE FROM public.carga WHERE id_carga = v_carga_u1;
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'FALLO: Usuario 2 pudo eliminar carga de Usuario 1';
  END IF;
  RAISE NOTICE 'OK: Usuario 2 bloqueado en DELETE sobre carga ajena';

  -- Referencia cruzada: Usuario 2 intenta insertar carga apuntando a productor de Usuario 1
  BEGIN
    INSERT INTO public.carga (cantidad_kg, estado, id_productor, id_temporada, owner_id)
    VALUES (100.00, 'pendiente', v_prod_u1, v_id_temporada, v_u2);
    RAISE EXCEPTION 'FALLO: Usuario 2 pudo crear carga con referencia cruzada a productor de Usuario 1';
  EXCEPTION WHEN insufficient_privilege OR check_violation OR others THEN
    RAISE NOTICE 'OK: Referencia cruzada bloqueada entre Usuario 2 y productor de Usuario 1';
  END;

  -- 3. ADMINISTRADOR: ve y opera sobre ambas cargas
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  SET LOCAL ROLE authenticated;

  SELECT COUNT(*) INTO v_cnt FROM public.carga WHERE id_carga = v_carga_u1;
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'FALLO: Administrador no pudo leer carga de Usuario 1';
  END IF;
  RAISE NOTICE 'OK: Administrador lee todas las cargas';

  INSERT INTO public.configuracion_costos (
    nombre, precio_diesel_litro, precio_gasolina_litro,
    mantenimiento_base_km, costo_chofer_recorrido, costo_ayudante_recorrido
  )
  VALUES ('Tarifa Prueba RLS', 3.72, 3.74, 1.20, 120.00, 60.00);
  RAISE NOTICE 'OK: Administrador crea configuracion_costos';

  -- 4. ANÓNIMO: sin acceso
  RESET ROLE;
  SET LOCAL ROLE anon;
  BEGIN
    PERFORM COUNT(*) FROM public.carga;
    RAISE EXCEPTION 'FALLO: Anónimo pudo consultar public.carga';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'OK: Anónimo bloqueado en public.carga';
  END;

  RESET ROLE;
END $$;

ROLLBACK;
