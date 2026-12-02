-- ============================================================================
-- 24_permiso_ruta_productor.sql
-- Corrige el bloqueo del trigger validar_ownership_carga al crear rutas del
-- productor.
--
-- Contexto: rpc_crear_ruta_productor (migración 23) es SECURITY DEFINER, pero
-- el trigger validar_ownership_carga() evalúa auth.uid() del llamador y rechaza
-- cualquier carga en estado distinto de 'pendiente' o con id_ruta asignado.
-- Por eso el productor recibía:
--   "Un usuario solo puede registrar cargas en estado pendiente sin ruta asignada."
--
-- Solución: la RPC marca la transacción con el GUC local app.operacion_sistema
-- antes de asignar las cargas. El trigger acepta esa marca como operación de
-- sistema. El cliente no puede fijar el GUC directamente: solo lo hace la RPC
-- SECURITY DEFINER, que ya validó propiedad, capacidad, fechas y distancias.
-- RLS sigue activo y no se debilita ninguna política.
--
-- Orden de ejecución: 24 (después de 23)
-- ============================================================================

BEGIN;

-- 1. Trigger de ownership de cargas: aceptar operación marcada por la RPC ------
CREATE OR REPLACE FUNCTION public.validar_ownership_carga()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_productor_owner uuid;
  v_es_admin boolean;
  v_operacion_sistema boolean;
BEGIN
  SELECT owner_id INTO v_productor_owner
  FROM public.productor
  WHERE id_productor = NEW.id_productor;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El productor % no existe.', NEW.id_productor;
  END IF;

  v_operacion_sistema :=
    COALESCE(current_setting('app.operacion_sistema', true), '') = 'on';

  -- Detectar si el invocador actual es admin (auth.uid() NULL significa SQL
  -- manual/sistema) o si la operación la inició una RPC de sistema autorizada.
  v_es_admin :=
    (auth.uid() IS NULL)
    OR v_operacion_sistema
    OR public.es_administrador();

  IF NOT v_es_admin THEN
    IF v_productor_owner IS NULL OR v_productor_owner <> auth.uid() THEN
      RAISE EXCEPTION 'Violación de ownership: no puedes registrar ni modificar cargas de otro productor.'
        USING ERRCODE = '42501';
    END IF;
    IF NEW.owner_id IS NULL THEN
      NEW.owner_id := auth.uid();
    ELSIF NEW.owner_id <> auth.uid() THEN
      RAISE EXCEPTION 'Violación de ownership: owner_id no coincide con el usuario autenticado.'
        USING ERRCODE = '42501';
    END IF;
    IF NEW.estado <> 'pendiente' OR NEW.id_ruta IS NOT NULL THEN
      RAISE EXCEPTION 'Un usuario solo puede registrar cargas en estado pendiente sin ruta asignada.'
        USING ERRCODE = '42501';
    END IF;
  ELSE
    -- Para admin/sistema: sincronizar owner_id con el dueño del productor si existe
    IF NEW.owner_id IS NULL THEN
      NEW.owner_id := v_productor_owner;
    ELSIF v_productor_owner IS NOT NULL AND NEW.owner_id <> v_productor_owner THEN
      RAISE EXCEPTION 'Inconsistencia de ownership: carga.owner_id debe coincidir con productor.owner_id.'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- 2. RPC de ruta del productor: marcar la asignación como operación de sistema -
CREATE OR REPLACE FUNCTION public.rpc_crear_ruta_productor(
  p_id_vehiculo integer,
  p_id_centro integer,
  p_fecha date,
  p_ids_carga integer[]
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_id_productor integer;
  v_id_comunidad integer;
  v_id_comunidad_centro integer;
  v_comunidad_activa boolean;
  v_vehiculo public.vehiculo%ROWTYPE;
  v_tarifa public.vehiculo_tarifa%ROWTYPE;
  v_tiene_tarifa boolean := false;
  v_cantidad_cargas integer;
  v_cargas_validas integer;
  v_cargas_asignadas integer;
  v_kg_total numeric(10,2);
  v_fecha_max date;
  v_dist_ida numeric(8,2) := 0;
  v_dist_vuelta numeric(8,2) := 0;
  v_dist_total numeric(10,2);
  v_combustible_por_km numeric(8,2);
  v_mantenimiento_por_km numeric(8,2);
  v_costo_combustible numeric(12,2);
  v_costo_mantenimiento numeric(12,2);
  v_costo_chofer numeric(10,2);
  v_costo_ayudantes numeric(10,2);
  v_costo_total numeric(12,2);
  v_id_ruta integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'No autenticado.' USING ERRCODE = '42501';
  END IF;

  -- 1. Productor vinculado a la cuenta -----------------------------------------
  SELECT p.id_productor INTO v_id_productor
  FROM public.perfiles p
  WHERE p.id = v_uid
    AND p.rol = 'usuario';

  IF v_id_productor IS NULL THEN
    RAISE EXCEPTION 'Tu cuenta no tiene un productor asignado.'
      USING ERRCODE = '42501';
  END IF;

  SELECT pr.id_comunidad INTO v_id_comunidad
  FROM public.productor pr
  WHERE pr.id_productor = v_id_productor
    AND pr.owner_id = v_uid
    AND pr.activo = true;

  IF v_id_comunidad IS NULL THEN
    RAISE EXCEPTION 'Completa tu comunidad en Mi perfil antes de crear una ruta.'
      USING ERRCODE = '23502';
  END IF;

  SELECT c.activo INTO v_comunidad_activa
  FROM public.comunidad c
  WHERE c.id_comunidad = v_id_comunidad;

  IF v_comunidad_activa IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Tu comunidad está inactiva; contacta al administrador.'
      USING ERRCODE = '23503';
  END IF;

  -- 2. Vehículo propio, activo y disponible ------------------------------------
  SELECT * INTO v_vehiculo
  FROM public.vehiculo v
  WHERE v.id_vehiculo = p_id_vehiculo
    AND v.owner_id = v_uid
    AND v.activo = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El vehículo no existe, no está activo o no te pertenece.'
      USING ERRCODE = '42501';
  END IF;

  IF v_vehiculo.estado <> 'disponible' THEN
    RAISE EXCEPTION 'El vehículo debe estar disponible para crear la ruta (estado actual: %).',
      v_vehiculo.estado USING ERRCODE = '23514';
  END IF;

  -- 3. Centro de acopio activo y su comunidad ----------------------------------
  SELECT ca.id_comunidad INTO v_id_comunidad_centro
  FROM public.centro_acopio ca
  JOIN public.comunidad cc ON cc.id_comunidad = ca.id_comunidad
  WHERE ca.id_centro = p_id_centro
    AND ca.activo = true
    AND cc.activo = true;

  IF v_id_comunidad_centro IS NULL THEN
    RAISE EXCEPTION 'El centro de acopio no existe, está inactivo o su comunidad está inactiva.'
      USING ERRCODE = '23503';
  END IF;

  -- 4. Fecha válida y sin duplicar ruta para el vehículo -----------------------
  IF p_fecha IS NULL THEN
    RAISE EXCEPTION 'Selecciona una fecha para la ruta.' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.ruta r
    WHERE r.id_vehiculo = p_id_vehiculo
      AND r.fecha = p_fecha
  ) THEN
    RAISE EXCEPTION 'Ya existe una ruta para este vehículo en la fecha indicada.'
      USING ERRCODE = '23505';
  END IF;

  -- 5. Cargas seleccionadas: propias, pendientes y sin ruta --------------------
  v_cantidad_cargas := COALESCE(array_length(p_ids_carga, 1), 0);

  IF v_cantidad_cargas = 0 THEN
    RAISE EXCEPTION 'Selecciona al menos una carga pendiente.'
      USING ERRCODE = '22023';
  END IF;

  SELECT
    COUNT(*),
    COALESCE(SUM(c.cantidad_kg), 0),
    MAX(c.fecha_disponible)
  INTO v_cargas_validas, v_kg_total, v_fecha_max
  FROM public.carga c
  WHERE c.id_carga = ANY(p_ids_carga)
    AND c.owner_id = v_uid
    AND c.id_productor = v_id_productor
    AND c.estado = 'pendiente'
    AND c.id_ruta IS NULL;

  IF v_cargas_validas <> v_cantidad_cargas THEN
    RAISE EXCEPTION 'Una o más cargas ya no están pendientes, no te pertenecen o están duplicadas.'
      USING ERRCODE = '23514';
  END IF;

  IF v_kg_total > v_vehiculo.capacidad_kg THEN
    RAISE EXCEPTION 'La carga total (% kg) supera la capacidad del vehículo (% kg).',
      v_kg_total, v_vehiculo.capacidad_kg USING ERRCODE = '23514';
  END IF;

  IF v_fecha_max IS NOT NULL AND p_fecha < v_fecha_max THEN
    RAISE EXCEPTION 'La fecha de la ruta no puede ser anterior a la fecha disponible de las cargas (%).',
      v_fecha_max USING ERRCODE = '22007';
  END IF;

  -- 6. Distancias manuales de ida y vuelta -------------------------------------
  IF v_id_comunidad <> v_id_comunidad_centro THEN
    SELECT d.distancia_km INTO v_dist_ida
    FROM public.distancia d
    WHERE d.id_origen = v_id_comunidad_centro
      AND d.id_destino = v_id_comunidad;

    IF v_dist_ida IS NULL THEN
      RAISE EXCEPTION 'Falta la distancia manual % -> %. Regístrala en el módulo de distancias.',
        v_id_comunidad_centro, v_id_comunidad USING ERRCODE = '23503';
    END IF;

    SELECT d.distancia_km INTO v_dist_vuelta
    FROM public.distancia d
    WHERE d.id_origen = v_id_comunidad
      AND d.id_destino = v_id_comunidad_centro;

    IF v_dist_vuelta IS NULL THEN
      RAISE EXCEPTION 'Falta la distancia manual % -> %. Regístrala en el módulo de distancias.',
        v_id_comunidad, v_id_comunidad_centro USING ERRCODE = '23503';
    END IF;
  END IF;

  v_dist_total := ROUND(v_dist_ida + v_dist_vuelta, 2);

  -- 7. Costos según tarifa del vehículo (respaldo: costo_por_km) ----------------
  SELECT * INTO v_tarifa
  FROM public.vehiculo_tarifa vt
  WHERE vt.id_vehiculo = p_id_vehiculo;
  v_tiene_tarifa := FOUND;

  IF v_tiene_tarifa THEN
    v_combustible_por_km := COALESCE(v_tarifa.combustible_por_km, 0);
    v_mantenimiento_por_km := COALESCE(v_tarifa.mantenimiento_por_km, 0);
    v_costo_chofer := ROUND(COALESCE(v_tarifa.costo_chofer_recorrido, 0), 2);
    v_costo_ayudantes := ROUND(
      COALESCE(v_tarifa.costo_ayudantes_recorrido, 0) *
      COALESCE(v_tarifa.cantidad_ayudantes, 0),
      2
    );
  ELSE
    v_combustible_por_km := COALESCE(v_vehiculo.costo_por_km, 0);
    v_mantenimiento_por_km := 0;
    v_costo_chofer := 0;
    v_costo_ayudantes := 0;
  END IF;

  v_costo_combustible := ROUND(v_combustible_por_km * v_dist_total, 2);
  v_costo_mantenimiento := ROUND(v_mantenimiento_por_km * v_dist_total, 2);
  v_costo_total := ROUND(
    v_costo_combustible + v_costo_mantenimiento + v_costo_chofer + v_costo_ayudantes,
    2
  );

  -- 8. Insertar ruta, visita, desglose y asignar cargas ------------------------
  INSERT INTO public.ruta (
    fecha, distancia_total_km, costo_total, estado, id_vehiculo, id_centro
  )
  VALUES (
    p_fecha, v_dist_total, v_costo_total, 'planificada', p_id_vehiculo, p_id_centro
  )
  RETURNING id_ruta INTO v_id_ruta;

  INSERT INTO public.visita (id_ruta, id_comunidad, orden)
  VALUES (v_id_ruta, v_id_comunidad, 1);

  INSERT INTO public.ruta_costo_detalle (
    id_ruta, costo_combustible, costo_mantenimiento,
    costo_chofer, costo_ayudantes, costo_total
  )
  VALUES (
    v_id_ruta, v_costo_combustible, v_costo_mantenimiento,
    v_costo_chofer, v_costo_ayudantes, v_costo_total
  );

  -- La RPC ya validó propiedad y estado; se marca la transacción para que el
  -- trigger de ownership permita la transición pendiente -> asignada.
  PERFORM set_config('app.operacion_sistema', 'on', true);

  UPDATE public.carga
  SET estado = 'asignada', id_ruta = v_id_ruta
  WHERE id_carga = ANY(p_ids_carga)
    AND owner_id = v_uid
    AND id_productor = v_id_productor
    AND estado = 'pendiente'
    AND id_ruta IS NULL;

  GET DIAGNOSTICS v_cargas_asignadas = ROW_COUNT;

  PERFORM set_config('app.operacion_sistema', 'off', true);

  IF v_cargas_asignadas <> v_cantidad_cargas THEN
    RAISE EXCEPTION 'No se pudieron asignar todas las cargas a la ruta.'
      USING ERRCODE = '23514';
  END IF;

  RETURN v_id_ruta;
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'Ya existe una ruta para este vehículo en la fecha indicada.'
      USING ERRCODE = '23505';
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_crear_ruta_productor(integer, integer, date, integer[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_crear_ruta_productor(integer, integer, date, integer[]) TO authenticated;

COMMIT;
