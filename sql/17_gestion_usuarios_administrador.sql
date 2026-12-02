-- ============================================================================
-- 17_gestion_usuarios_administrador.sql
-- Migración idempotente y no destructiva:
--   1. Amplía catálogos con campos operativos usados por la aplicación.
--   2. Agrega baja lógica de acceso en public.perfiles.
--   3. Fuerza una sola temporada y una sola configuración de costos activas.
--   4. Endurece ownership de productores y cargas.
--   5. Crea RPC de vinculación administrativa y resumen seguro del productor.
--   6. Corrige exportación JSON y vistas de reportes.
-- Orden de ejecución: 17
-- ============================================================================

BEGIN;

-- 1. Columnas operativas -------------------------------------------------------
ALTER TABLE public.perfiles
  ADD COLUMN IF NOT EXISTS activo boolean NOT NULL DEFAULT true;

ALTER TABLE public.comunidad
  ADD COLUMN IF NOT EXISTS region varchar(80),
  ADD COLUMN IF NOT EXISTS zona varchar(80);

ALTER TABLE public.carga
  ADD COLUMN IF NOT EXISTS observaciones varchar(500);

ALTER TABLE public.vehiculo
  ADD COLUMN IF NOT EXISTS tipo_vehiculo varchar(30) NOT NULL DEFAULT 'camion';

ALTER TABLE public.vehiculo_tarifa
  ADD COLUMN IF NOT EXISTS cantidad_ayudantes integer NOT NULL DEFAULT 1;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_vehiculo_tipo_vehiculo'
  ) THEN
    ALTER TABLE public.vehiculo
      ADD CONSTRAINT chk_vehiculo_tipo_vehiculo
      CHECK (tipo_vehiculo IN ('camion', 'camioneta', 'volquete', 'motocicleta', 'otro'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_tarifa_cantidad_ayudantes'
  ) THEN
    ALTER TABLE public.vehiculo_tarifa
      ADD CONSTRAINT chk_tarifa_cantidad_ayudantes
      CHECK (cantidad_ayudantes >= 0);
  END IF;
END $$;

UPDATE public.perfiles SET activo = true WHERE activo IS NULL;
ALTER TABLE public.perfiles ALTER COLUMN activo SET NOT NULL;
UPDATE public.vehiculo_tarifa SET cantidad_ayudantes = 1 WHERE cantidad_ayudantes IS NULL;
ALTER TABLE public.vehiculo_tarifa ALTER COLUMN cantidad_ayudantes SET NOT NULL;
UPDATE public.comunidad SET region = NULL WHERE region = '';
UPDATE public.comunidad SET zona = NULL WHERE zona = '';
UPDATE public.carga SET observaciones = NULL WHERE observaciones = '';

-- 2. Una sola temporada y configuración activa --------------------------------
UPDATE public.temporada
SET activo = false
WHERE activo = true
  AND id_temporada <> (
    SELECT id_temporada
    FROM public.temporada
    WHERE activo = true
    ORDER BY fecha_inicio DESC, id_temporada DESC
    LIMIT 1
  );

UPDATE public.configuracion_costos
SET activa = false
WHERE activa = true
  AND id_config <> (
    SELECT id_config
    FROM public.configuracion_costos
    WHERE activa = true
    ORDER BY actualizado_en DESC, id_config DESC
    LIMIT 1
  );

CREATE UNIQUE INDEX IF NOT EXISTS uq_temporada_una_activa
  ON public.temporada (activo) WHERE activo = true;

CREATE UNIQUE INDEX IF NOT EXISTS uq_config_costos_una_activa
  ON public.configuracion_costos (activa) WHERE activa = true;

-- 3. Coherencia de ownership ---------------------------------------------------
UPDATE public.perfiles p
SET id_productor = pr.id_productor
FROM public.productor pr
WHERE p.id_productor IS NULL
  AND pr.owner_id = p.id;

-- Compatibilidad con vínculos antiguos: si el perfil ya apuntaba al productor
-- pero el productor aún no tenía owner_id, se completa el dueño.
UPDATE public.productor pr
SET owner_id = v.id
FROM (
  SELECT DISTINCT ON (id_productor) id_productor, id
  FROM public.perfiles
  WHERE id_productor IS NOT NULL
  ORDER BY id_productor, id
) v
WHERE pr.id_productor = v.id_productor
  AND pr.owner_id IS NULL;

UPDATE public.carga c
SET owner_id = pr.owner_id
FROM public.productor pr
WHERE c.owner_id IS NULL
  AND c.id_productor = pr.id_productor
  AND pr.owner_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.sincronizar_owner_productor()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_usuario_productor integer;
BEGIN
  IF NEW.owner_id IS NOT NULL THEN
    SELECT id_productor INTO v_usuario_productor
    FROM public.perfiles
    WHERE id = NEW.owner_id;

    IF v_usuario_productor IS NOT NULL AND v_usuario_productor <> NEW.id_productor THEN
      RAISE EXCEPTION 'El usuario ya está vinculado al productor %.', v_usuario_productor
        USING ERRCODE = '23514';
    END IF;

    UPDATE public.perfiles
    SET id_productor = NEW.id_productor
    WHERE id = NEW.owner_id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sincronizar_owner_productor ON public.productor;
CREATE TRIGGER trg_sincronizar_owner_productor
  BEFORE INSERT OR UPDATE OF owner_id ON public.productor
  FOR EACH ROW
  EXECUTE FUNCTION public.sincronizar_owner_productor();

REVOKE UPDATE (owner_id) ON public.productor FROM authenticated;

DROP POLICY IF EXISTS productor_insert ON public.productor;
CREATE POLICY productor_insert ON public.productor
  FOR INSERT TO authenticated
  WITH CHECK (public.es_administrador());

DROP POLICY IF EXISTS productor_update ON public.productor;
CREATE POLICY productor_update ON public.productor
  FOR UPDATE TO authenticated
  USING (public.es_administrador())
  WITH CHECK (public.es_administrador());

REVOKE UPDATE (rol, id_productor) ON public.perfiles FROM authenticated;

-- Un usuario no puede reactivarse a si mismo ni cambiar su acceso desde el cliente.
CREATE OR REPLACE FUNCTION public.validar_perfil_seguridad()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_productor_owner uuid;
  v_es_admin boolean;
BEGIN
  v_es_admin := (auth.uid() IS NULL) OR public.es_administrador();

  IF TG_OP = 'INSERT' AND NOT v_es_admin THEN
    NEW.rol := 'usuario';
    NEW.activo := true;
  END IF;

  IF TG_OP = 'UPDATE' AND NOT v_es_admin THEN
    IF NEW.rol IS DISTINCT FROM OLD.rol THEN
      RAISE EXCEPTION 'No esta permitido modificar el rol desde el cliente.'
        USING ERRCODE = '42501';
    END IF;
    IF NEW.id_productor IS DISTINCT FROM OLD.id_productor THEN
      RAISE EXCEPTION 'Solo el administrador puede vincular o cambiar id_productor.'
        USING ERRCODE = '42501';
    END IF;
    IF NEW.activo IS DISTINCT FROM OLD.activo THEN
      RAISE EXCEPTION 'Solo el administrador puede activar o desactivar cuentas.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF NEW.id_productor IS NOT NULL THEN
    SELECT owner_id INTO v_productor_owner
    FROM public.productor
    WHERE id_productor = NEW.id_productor;

    IF v_productor_owner IS NOT NULL AND v_productor_owner <> NEW.id THEN
      RAISE EXCEPTION 'Inconsistencia de ownership: el productor pertenece a otro usuario.'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- 4. RPC de vinculación administrativa ----------------------------------------
CREATE OR REPLACE FUNCTION public.vincular_productor_usuario(
  p_usuario uuid,
  p_id_productor integer
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rol varchar(20);
  v_owner_actual uuid;
  v_id_productor_actual integer;
BEGIN
  IF NOT public.es_administrador() THEN
    RAISE EXCEPTION 'Solo el administrador puede vincular productores.'
      USING ERRCODE = '42501';
  END IF;

  SELECT rol, id_productor INTO v_rol, v_id_productor_actual
  FROM public.perfiles
  WHERE id = p_usuario;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El usuario indicado no tiene perfil.'
      USING ERRCODE = '42501';
  END IF;

  IF v_rol <> 'usuario' THEN
    RAISE EXCEPTION 'Solo se pueden vincular cuentas con rol usuario.'
      USING ERRCODE = '42501';
  END IF;

  SELECT owner_id INTO v_owner_actual
  FROM public.productor
  WHERE id_productor = p_id_productor
    AND activo = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El productor indicado no existe o está inactivo.'
      USING ERRCODE = '42501';
  END IF;

  IF v_owner_actual IS NOT NULL AND v_owner_actual <> p_usuario THEN
    RAISE EXCEPTION 'El productor ya está vinculado a otro usuario.'
      USING ERRCODE = '23514';
  END IF;

  UPDATE public.productor
  SET owner_id = NULL
  WHERE owner_id = p_usuario
    AND id_productor <> p_id_productor;

  -- Las cargas del vínculo anterior dejan de pertenecer al usuario.
  UPDATE public.carga
  SET owner_id = NULL
  WHERE owner_id = p_usuario
    AND id_productor <> p_id_productor;

  UPDATE public.perfiles
  SET id_productor = p_id_productor,
      activo = true
  WHERE id = p_usuario;

  UPDATE public.productor
  SET owner_id = p_usuario
  WHERE id_productor = p_id_productor;

  UPDATE public.carga
  SET owner_id = p_usuario
  WHERE id_productor = p_id_productor
    AND owner_id IS NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.vincular_productor_usuario(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vincular_productor_usuario(uuid, integer) TO authenticated;

-- 5. Resumen seguro del productor ---------------------------------------------
CREATE OR REPLACE FUNCTION public.resumen_productor()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_perfil public.perfiles%ROWTYPE;
  v_productor public.productor%ROWTYPE;
  v_temporada public.temporada%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'No autenticado.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_perfil FROM public.perfiles WHERE id = v_uid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Perfil no encontrado.' USING ERRCODE = '42501';
  END IF;

  IF v_perfil.activo = false THEN
    RAISE EXCEPTION 'La cuenta está inactiva.' USING ERRCODE = '42501';
  END IF;

  IF v_perfil.id_productor IS NOT NULL THEN
    SELECT * INTO v_productor
    FROM public.productor
    WHERE id_productor = v_perfil.id_productor;
  END IF;

  SELECT * INTO v_temporada
  FROM public.temporada
  WHERE activo = true
  ORDER BY fecha_inicio DESC, id_temporada DESC
  LIMIT 1;

  RETURN jsonb_build_object(
    'perfil', jsonb_build_object(
      'id', v_perfil.id,
      'correo', v_perfil.correo,
      'nombre', v_perfil.nombre,
      'rol', v_perfil.rol,
      'id_productor', v_perfil.id_productor,
      'activo', v_perfil.activo
    ),
    'productor', CASE
      WHEN v_productor.id_productor IS NULL THEN NULL
      ELSE jsonb_build_object(
        'id_productor', v_productor.id_productor,
        'nombre', v_productor.nombre,
        'ci', v_productor.ci,
        'telefono', v_productor.telefono,
        'id_comunidad', v_productor.id_comunidad,
        'activo', v_productor.activo,
        'comunidad', (
          SELECT com.nombre
          FROM public.comunidad com
          WHERE com.id_comunidad = v_productor.id_comunidad
        ),
        'region', (
          SELECT com.region
          FROM public.comunidad com
          WHERE com.id_comunidad = v_productor.id_comunidad
        ),
        'zona', (
          SELECT com.zona
          FROM public.comunidad com
          WHERE com.id_comunidad = v_productor.id_comunidad
        )
      )
    END,
    'temporada_activa', CASE
      WHEN v_temporada.id_temporada IS NULL THEN NULL
      ELSE jsonb_build_object(
        'id_temporada', v_temporada.id_temporada,
        'nombre', v_temporada.nombre,
        'fecha_inicio', v_temporada.fecha_inicio,
        'fecha_fin', v_temporada.fecha_fin
      )
    END,
    'cargas', (
      SELECT jsonb_build_object(
        'pendientes', COUNT(*) FILTER (WHERE estado = 'pendiente'),
        'asignadas', COUNT(*) FILTER (WHERE estado = 'asignada'),
        'recogidas', COUNT(*) FILTER (WHERE estado = 'recogida'),
        'kg_pendientes', COALESCE(SUM(cantidad_kg) FILTER (WHERE estado = 'pendiente'), 0),
        'kg_asignadas', COALESCE(SUM(cantidad_kg) FILTER (WHERE estado = 'asignada'), 0),
        'kg_recogidas', COALESCE(SUM(cantidad_kg) FILTER (WHERE estado = 'recogida'), 0),
        'kg_totales', COALESCE(SUM(cantidad_kg), 0),
        'totales', COUNT(*)
      )
      FROM public.carga c
      WHERE c.owner_id = v_uid
        OR (v_perfil.id_productor IS NOT NULL AND c.id_productor = v_perfil.id_productor)
    ),
    'rutas', (
      SELECT jsonb_build_object(
        'asignadas', COUNT(*),
        'ultima', (
          SELECT jsonb_build_object(
            'id_ruta', r.id_ruta,
            'fecha', r.fecha,
            'estado', r.estado,
            'distancia_total_km', r.distancia_total_km,
            'costo_total', r.costo_total
          )
          FROM public.ruta r
          WHERE EXISTS (
            SELECT 1 FROM public.carga c
            WHERE c.id_ruta = r.id_ruta
              AND (c.owner_id = v_uid OR (v_perfil.id_productor IS NOT NULL AND c.id_productor = v_perfil.id_productor))
          )
          ORDER BY r.fecha DESC, r.id_ruta DESC
          LIMIT 1
        )
      )
      FROM public.ruta r
      WHERE EXISTS (
        SELECT 1 FROM public.carga c
        WHERE c.id_ruta = r.id_ruta
          AND (c.owner_id = v_uid OR (v_perfil.id_productor IS NOT NULL AND c.id_productor = v_perfil.id_productor))
      )
    ),
    'flota', (
      SELECT jsonb_build_object(
        'disponibles', COUNT(*)
      )
      FROM public.vehiculo
      WHERE activo = true AND estado = 'disponible'
    ),
    'matriz', (
      SELECT jsonb_build_object('distancias', COUNT(*))
      FROM public.distancia
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.resumen_productor() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resumen_productor() TO authenticated;

-- 6. Exportación JSON y vistas -------------------------------------------------
CREATE OR REPLACE FUNCTION public.exportar_plan_json(p_id_plan integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan public.plan_optimizacion%ROWTYPE;
  v_rutas jsonb;
BEGIN
  IF NOT public.es_administrador() THEN
    RAISE EXCEPTION 'Solo el administrador puede exportar planes.'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_plan FROM public.plan_optimizacion WHERE id_plan = p_id_plan;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Plan % no encontrado.', p_id_plan;
  END IF;

  SELECT jsonb_agg(
    jsonb_build_object(
      'id_ruta', r.id_ruta,
      'fecha', r.fecha,
      'vehiculo', v.placa,
      'centro_acopio', ca.nombre,
      'distancia_total_km', r.distancia_total_km,
      'costo_total', r.costo_total,
      'estado', r.estado,
      'visitas', (
        SELECT jsonb_agg(jsonb_build_object(
          'orden', vi.orden,
          'comunidad', com.nombre
        ) ORDER BY vi.orden)
        FROM public.visita vi
        JOIN public.comunidad com ON com.id_comunidad = vi.id_comunidad
        WHERE vi.id_ruta = r.id_ruta
      ),
      'cargas', (
        SELECT jsonb_agg(jsonb_build_object(
          'id_carga', cg.id_carga,
          'cantidad_kg', cg.cantidad_kg,
          'productor', pr.nombre
        ))
        FROM public.carga cg
        JOIN public.productor pr ON pr.id_productor = cg.id_productor
        WHERE cg.id_ruta = r.id_ruta
      )
    ) ORDER BY r.id_ruta
  )
  INTO v_rutas
  FROM public.ruta r
  JOIN public.vehiculo v ON v.id_vehiculo = r.id_vehiculo
  JOIN public.centro_acopio ca ON ca.id_centro = r.id_centro
  WHERE r.fecha = v_plan.fecha_plan
    AND r.id_centro = v_plan.id_centro;

  RETURN jsonb_build_object(
    'id_plan', v_plan.id_plan,
    'fecha_plan', v_plan.fecha_plan,
    'algoritmo', v_plan.algoritmo,
    'es_optima', v_plan.es_optima,
    'estado', v_plan.estado,
    'entrada_json', v_plan.entrada_json,
    'salida_json', v_plan.salida_json,
    'rutas', COALESCE(v_rutas, '[]'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.exportar_plan_json(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.exportar_plan_json(integer) TO authenticated;

ALTER VIEW public.v_cargas_por_comunidad_temporada SET (security_invoker = true);
ALTER VIEW public.v_costo_por_vehiculo_ruta SET (security_invoker = true);

COMMIT;

-- Verificación manual sugerida:
-- SELECT COUNT(*) FILTER (WHERE activo) AS temporadas_activas FROM public.temporada;
-- SELECT COUNT(*) FILTER (WHERE activa) AS configuraciones_activas FROM public.configuracion_costos;
-- SELECT id, correo, activo, id_productor FROM public.perfiles ORDER BY creado_en DESC;
