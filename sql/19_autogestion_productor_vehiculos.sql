-- ============================================================================
-- 19_autogestion_productor_vehiculos.sql
-- Autoservicio del productor:
--   1. Al registrarse, cada usuario recibe automáticamente un productor propio
--      vacío (CI y comunidad NULL) que completa desde /usuario/perfil.
--   2. El usuario puede actualizar su CI, nombre, teléfono y comunidad mediante
--      una RPC SECURITY DEFINER acotada a su propio registro.
--   3. El usuario puede registrar y administrar sus propios vehículos
--      (owner_id = auth.uid()) con sus costos variables por vehículo.
--   4. Los vehículos del productor entran a la flota que consume el optimizador.
--
-- RLS se mantiene activo. Ninguna política usa USING (true) para escritura.
-- Orden de ejecución: 19
-- ============================================================================

BEGIN;

-- 1. Productor incompleto ------------------------------------------------------
-- El usuario completa CI y comunidad desde su panel; no se inventan datos.
ALTER TABLE public.productor ALTER COLUMN ci DROP NOT NULL;
ALTER TABLE public.productor ALTER COLUMN id_comunidad DROP NOT NULL;

-- 2. Ownership de vehículos ----------------------------------------------------
ALTER TABLE public.vehiculo
  ADD COLUMN IF NOT EXISTS owner_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_vehiculo_owner_id ON public.vehiculo(owner_id);

-- 3. Costos variables por vehículo ---------------------------------------------
-- precio_combustible_litro permite al productor declarar su tarifa real.
-- combustible_por_km se sigue guardando derivado (precio * consumo / 100) para
-- que el optimizador no requiera cambios de esquema.
ALTER TABLE public.vehiculo_tarifa
  ADD COLUMN IF NOT EXISTS precio_combustible_litro numeric(8,2);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_tarifa_precio_combustible'
  ) THEN
    ALTER TABLE public.vehiculo_tarifa
      ADD CONSTRAINT chk_tarifa_precio_combustible
      CHECK (
        precio_combustible_litro IS NULL
        OR precio_combustible_litro >= 0
      );
  END IF;
END $$;

-- 4. RPC: el usuario actualiza solo su propio productor ------------------------
CREATE OR REPLACE FUNCTION public.actualizar_mi_productor(
  p_ci varchar,
  p_nombre varchar,
  p_telefono varchar,
  p_id_comunidad integer
)
RETURNS public.productor
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_id_productor integer;
  v_productor public.productor;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'No autenticado.' USING ERRCODE = '42501';
  END IF;

  SELECT id_productor INTO v_id_productor
  FROM public.perfiles
  WHERE id = v_uid
    AND rol = 'usuario';

  IF v_id_productor IS NULL THEN
    RAISE EXCEPTION 'Tu cuenta no tiene un productor asignado.'
      USING ERRCODE = '42501';
  END IF;

  IF p_ci IS NULL OR length(trim(p_ci)) < 5 OR length(trim(p_ci)) > 15 THEN
    RAISE EXCEPTION 'El CI debe tener entre 5 y 15 caracteres.'
      USING ERRCODE = '22023';
  END IF;

  IF p_nombre IS NULL OR length(trim(p_nombre)) < 2 OR length(trim(p_nombre)) > 80 THEN
    RAISE EXCEPTION 'El nombre debe tener entre 2 y 80 caracteres.'
      USING ERRCODE = '22023';
  END IF;

  IF p_telefono IS NOT NULL AND length(trim(p_telefono)) > 15 THEN
    RAISE EXCEPTION 'El teléfono no puede superar 15 caracteres.'
      USING ERRCODE = '22023';
  END IF;

  IF p_id_comunidad IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.comunidad c
    WHERE c.id_comunidad = p_id_comunidad
      AND c.activo = true
  ) THEN
    RAISE EXCEPTION 'La comunidad seleccionada no existe o está inactiva.'
      USING ERRCODE = '23503';
  END IF;

  UPDATE public.productor
  SET ci = trim(p_ci),
      nombre = trim(p_nombre),
      telefono = NULLIF(trim(COALESCE(p_telefono, '')), ''),
      id_comunidad = p_id_comunidad
  WHERE id_productor = v_id_productor
    AND owner_id = v_uid
  RETURNING * INTO v_productor;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No se encontró tu registro de productor.'
      USING ERRCODE = '42501';
  END IF;

  RETURN v_productor;
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'Ese CI ya está registrado por otro productor.'
      USING ERRCODE = '23505';
END;
$$;

REVOKE ALL ON FUNCTION public.actualizar_mi_productor(varchar, varchar, varchar, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.actualizar_mi_productor(varchar, varchar, varchar, integer) TO authenticated;

-- 5. Trigger de registro: crea perfil y productor propio vacío -----------------
CREATE OR REPLACE FUNCTION public.crear_perfil_auth()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_nombre varchar(120);
  v_id_productor integer;
BEGIN
  v_nombre := COALESCE(
    NULLIF(NEW.raw_user_meta_data->>'full_name', ''),
    NULLIF(NEW.raw_user_meta_data->>'name', ''),
    NEW.email,
    'Productor'
  );

  INSERT INTO public.perfiles (id, correo, nombre, rol)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    LEFT(v_nombre, 120),
    'usuario'
  )
  ON CONFLICT (id) DO NOTHING;

  -- Si el usuario aún no tiene productor, se crea uno vacío y se vincula.
  IF NOT EXISTS (
    SELECT 1 FROM public.perfiles p
    WHERE p.id = NEW.id AND p.id_productor IS NOT NULL
  ) AND NOT EXISTS (
    SELECT 1 FROM public.productor pr WHERE pr.owner_id = NEW.id
  ) THEN
    INSERT INTO public.productor (nombre, ci, telefono, id_comunidad, owner_id, activo)
    VALUES (LEFT(v_nombre, 80), NULL, NULL, NULL, NULL, true)
    RETURNING id_productor INTO v_id_productor;

    -- El trigger sincronizar_owner_productor() vincula el perfil al asignar
    -- owner_id. Se hace en un UPDATE posterior para que la fila ya exista y la
    -- clave foránea de perfiles.id_productor sea válida.
    UPDATE public.productor
    SET owner_id = NEW.id
    WHERE id_productor = v_id_productor;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_crear_perfil_auth ON auth.users;
CREATE TRIGGER trg_crear_perfil_auth
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.crear_perfil_auth();

-- 6. Backfill: usuarios existentes sin productor -------------------------------
-- Se ejecuta como administrador de la base (auth.uid() NULL), por lo que la
-- validación de perfiles permite el vínculo.
DO $$
DECLARE
  r RECORD;
  v_id_productor integer;
BEGIN
  FOR r IN
    SELECT
      p.id,
      LEFT(COALESCE(NULLIF(p.nombre, ''), NULLIF(p.correo, ''), 'Productor'), 80) AS nombre
    FROM public.perfiles p
    WHERE p.rol = 'usuario'
      AND p.id_productor IS NULL
      AND NOT EXISTS (
        SELECT 1 FROM public.productor pr WHERE pr.owner_id = p.id
      )
  LOOP
    INSERT INTO public.productor (nombre, owner_id, activo)
    VALUES (r.nombre, NULL, true)
    RETURNING id_productor INTO v_id_productor;

    -- Insertar primero y asignar owner_id después evita violar la FK de
    -- perfiles.id_productor dentro del trigger BEFORE INSERT.
    UPDATE public.productor
    SET owner_id = r.id
    WHERE id_productor = v_id_productor;
  END LOOP;
END $$;

-- 7. RLS de vehículos: el dueño puede ver y administrar su propia flota --------
DROP POLICY IF EXISTS "vehiculo_select" ON public.vehiculo;
CREATE POLICY "vehiculo_select" ON public.vehiculo
  FOR SELECT TO authenticated
  USING (public.es_administrador() OR owner_id = auth.uid());

DROP POLICY IF EXISTS "vehiculo_insert" ON public.vehiculo;
CREATE POLICY "vehiculo_insert" ON public.vehiculo
  FOR INSERT TO authenticated
  WITH CHECK (public.es_administrador() OR owner_id = auth.uid());

DROP POLICY IF EXISTS "vehiculo_update" ON public.vehiculo;
CREATE POLICY "vehiculo_update" ON public.vehiculo
  FOR UPDATE TO authenticated
  USING (public.es_administrador() OR owner_id = auth.uid())
  WITH CHECK (public.es_administrador() OR owner_id = auth.uid());

DROP POLICY IF EXISTS "vehiculo_delete" ON public.vehiculo;
CREATE POLICY "vehiculo_delete" ON public.vehiculo
  FOR DELETE TO authenticated
  USING (public.es_administrador() OR owner_id = auth.uid());

-- 8. RLS de tarifas: el dueño administra la tarifa de su vehículo --------------
CREATE OR REPLACE FUNCTION public.es_dueno_vehiculo(p_id_vehiculo integer)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.vehiculo v
    WHERE v.id_vehiculo = p_id_vehiculo
      AND v.owner_id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.es_dueno_vehiculo(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.es_dueno_vehiculo(integer) TO authenticated;

DROP POLICY IF EXISTS "tarifa_select" ON public.vehiculo_tarifa;
CREATE POLICY "tarifa_select" ON public.vehiculo_tarifa
  FOR SELECT TO authenticated
  USING (public.es_administrador() OR public.es_dueno_vehiculo(id_vehiculo));

DROP POLICY IF EXISTS "tarifa_insert" ON public.vehiculo_tarifa;
CREATE POLICY "tarifa_insert" ON public.vehiculo_tarifa
  FOR INSERT TO authenticated
  WITH CHECK (public.es_administrador() OR public.es_dueno_vehiculo(id_vehiculo));

DROP POLICY IF EXISTS "tarifa_update" ON public.vehiculo_tarifa;
CREATE POLICY "tarifa_update" ON public.vehiculo_tarifa
  FOR UPDATE TO authenticated
  USING (public.es_administrador() OR public.es_dueno_vehiculo(id_vehiculo))
  WITH CHECK (public.es_administrador() OR public.es_dueno_vehiculo(id_vehiculo));

DROP POLICY IF EXISTS "tarifa_delete" ON public.vehiculo_tarifa;
CREATE POLICY "tarifa_delete" ON public.vehiculo_tarifa
  FOR DELETE TO authenticated
  USING (public.es_administrador() OR public.es_dueno_vehiculo(id_vehiculo));

-- 9. Limpieza de productores vacíos huérfanos -----------------------------------
-- Al vincular una cuenta a un productor histórico, el productor automático vacío
-- queda sin dueño. Se elimina solo si no tiene CI ni cargas ni cuenta asociada.
DELETE FROM public.productor pr
WHERE pr.ci IS NULL
  AND pr.owner_id IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.carga c WHERE c.id_productor = pr.id_productor
  )
  AND NOT EXISTS (
    SELECT 1 FROM public.perfiles p WHERE p.id_productor = pr.id_productor
  );

-- 10. Vincular productor conserva la limpieza del productor automático ---------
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

  DELETE FROM public.productor pr
  WHERE pr.ci IS NULL
    AND pr.owner_id IS NULL
    AND pr.id_productor <> p_id_productor
    AND NOT EXISTS (
      SELECT 1 FROM public.carga c WHERE c.id_productor = pr.id_productor
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.perfiles p WHERE p.id_productor = pr.id_productor
    );
END;
$$;

REVOKE ALL ON FUNCTION public.vincular_productor_usuario(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vincular_productor_usuario(uuid, integer) TO authenticated;

COMMIT;
