-- ============================================================================
-- 07_ampliacion_esquema_ownership_rls.sql
-- Migración idempotente y no destructiva:
--   1. Amplía public.vehiculo (tipo_combustible, consumo_litros_100km).
--   2. Crea tablas auxiliares configuracion_costos y distancia_centro.
--   3. Amplía public.plan_optimizacion (id_config + índices).
--   4. Agrega ownership coherente (owner_id) + triggers de validación cruzada.
--   5. Define RLS explícito por operación (SELECT, INSERT, UPDATE, DELETE)
--      en todas las tablas del dominio y auxiliares.
-- NO borra ninguna tabla existente.
-- Orden de ejecución: 7
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Ampliación no destructiva de public.vehiculo
-- ----------------------------------------------------------------------------
ALTER TABLE public.vehiculo
  ADD COLUMN IF NOT EXISTS tipo_combustible varchar(20) NOT NULL DEFAULT 'diesel';

ALTER TABLE public.vehiculo
  ADD COLUMN IF NOT EXISTS consumo_litros_100km numeric(6,2) NOT NULL DEFAULT 12.00;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_vehiculo_tipo_combustible'
  ) THEN
    ALTER TABLE public.vehiculo
      ADD CONSTRAINT chk_vehiculo_tipo_combustible
      CHECK (tipo_combustible IN ('diesel', 'gasolina', 'gnv', 'electrico'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_vehiculo_consumo_positivo'
  ) THEN
    ALTER TABLE public.vehiculo
      ADD CONSTRAINT chk_vehiculo_consumo_positivo
      CHECK (consumo_litros_100km > 0);
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 2. Tablas auxiliares: configuracion_costos y distancia_centro
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.configuracion_costos (
  id_config integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre varchar(80) NOT NULL UNIQUE,
  precio_diesel_litro numeric(8,2) NOT NULL DEFAULT 0 CHECK (precio_diesel_litro >= 0),
  precio_gasolina_litro numeric(8,2) NOT NULL DEFAULT 0 CHECK (precio_gasolina_litro >= 0),
  precio_gnv_m3 numeric(8,2) NOT NULL DEFAULT 0 CHECK (precio_gnv_m3 >= 0),
  mantenimiento_base_km numeric(8,2) NOT NULL DEFAULT 0 CHECK (mantenimiento_base_km >= 0),
  costo_chofer_recorrido numeric(10,2) NOT NULL DEFAULT 0 CHECK (costo_chofer_recorrido >= 0),
  costo_ayudante_recorrido numeric(10,2) NOT NULL DEFAULT 0 CHECK (costo_ayudante_recorrido >= 0),
  activa boolean NOT NULL DEFAULT true,
  actualizado_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.distancia_centro (
  id_distancia_centro integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_centro integer NOT NULL REFERENCES public.centro_acopio(id_centro)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  id_comunidad integer NOT NULL REFERENCES public.comunidad(id_comunidad)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  sentido varchar(20) NOT NULL
    CHECK (sentido IN ('centro_a_comunidad', 'comunidad_a_centro')),
  distancia_km numeric(8,2) NOT NULL CHECK (distancia_km >= 0),
  tiempo_min integer CHECK (tiempo_min IS NULL OR tiempo_min >= 0),
  CONSTRAINT uq_distancia_centro_sentido UNIQUE (id_centro, id_comunidad, sentido)
);

CREATE INDEX IF NOT EXISTS idx_distancia_centro_centro
  ON public.distancia_centro(id_centro);
CREATE INDEX IF NOT EXISTS idx_distancia_centro_comunidad
  ON public.distancia_centro(id_comunidad);

-- Ampliación no destructiva de public.plan_optimizacion
ALTER TABLE public.plan_optimizacion
  ADD COLUMN IF NOT EXISTS id_config integer REFERENCES public.configuracion_costos(id_config)
    ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX IF NOT EXISTS idx_plan_temporada_fecha
  ON public.plan_optimizacion(id_temporada, fecha_plan);

-- ----------------------------------------------------------------------------
-- 3. Ownership coherente en productor, carga y perfiles
-- ----------------------------------------------------------------------------
ALTER TABLE public.productor
  ADD COLUMN IF NOT EXISTS owner_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.carga
  ADD COLUMN IF NOT EXISTS owner_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_productor_owner_unico
  ON public.productor(owner_id)
  WHERE owner_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_productor_owner ON public.productor(owner_id);
CREATE INDEX IF NOT EXISTS idx_carga_owner ON public.carga(owner_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_productor_id_owner'
  ) THEN
    ALTER TABLE public.productor
      ADD CONSTRAINT uq_productor_id_owner UNIQUE (id_productor, owner_id);
  END IF;
END $$;

-- Trigger 1: Garantizar coherencia de ownership en public.carga (anti referencias cruzadas)
CREATE OR REPLACE FUNCTION public.validar_ownership_carga()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_productor_owner uuid;
  v_es_admin boolean;
BEGIN
  SELECT owner_id INTO v_productor_owner
  FROM public.productor
  WHERE id_productor = NEW.id_productor;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El productor % no existe.', NEW.id_productor;
  END IF;

  -- Detectar si el invocador actual es admin (auth.uid() NULL significa SQL manual/sistema)
  v_es_admin := (auth.uid() IS NULL) OR public.es_administrador();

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

DROP TRIGGER IF EXISTS trg_validar_ownership_carga ON public.carga;
CREATE TRIGGER trg_validar_ownership_carga
  BEFORE INSERT OR UPDATE ON public.carga
  FOR EACH ROW
  EXECUTE FUNCTION public.validar_ownership_carga();

-- Trigger 2: Proteger rol y vínculo id_productor en public.perfiles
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
  END IF;

  IF TG_OP = 'UPDATE' AND NOT v_es_admin THEN
    IF NEW.rol IS DISTINCT FROM OLD.rol THEN
      RAISE EXCEPTION 'No está permitido modificar el rol desde el cliente.'
        USING ERRCODE = '42501';
    END IF;
    IF NEW.id_productor IS DISTINCT FROM OLD.id_productor THEN
      RAISE EXCEPTION 'Solo el administrador puede vincular o cambiar id_productor.'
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

DROP TRIGGER IF EXISTS trg_validar_perfil_seguridad ON public.perfiles;
CREATE TRIGGER trg_validar_perfil_seguridad
  BEFORE INSERT OR UPDATE ON public.perfiles
  FOR EACH ROW
  EXECUTE FUNCTION public.validar_perfil_seguridad();

-- ----------------------------------------------------------------------------
-- 4. RLS habilitado en todas las tablas y privilegios mínimos
-- ----------------------------------------------------------------------------
REVOKE ALL ON TABLE public.configuracion_costos, public.distancia_centro FROM anon;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;

ALTER TABLE public.configuracion_costos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.distancia_centro ENABLE ROW LEVEL SECURITY;

-- Limpiar políticas anteriores para definir políticas explícitas por operación
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN (
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
  )
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
  END LOOP;
END $$;

-- == public.perfiles ==
CREATE POLICY "perfiles_select" ON public.perfiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.es_administrador());

CREATE POLICY "perfiles_insert" ON public.perfiles
  FOR INSERT TO authenticated
  WITH CHECK (public.es_administrador());

CREATE POLICY "perfiles_update" ON public.perfiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.es_administrador())
  WITH CHECK (id = auth.uid() OR public.es_administrador());

CREATE POLICY "perfiles_delete" ON public.perfiles
  FOR DELETE TO authenticated
  USING (public.es_administrador());

-- == public.comunidad ==
CREATE POLICY "comunidad_select" ON public.comunidad
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "comunidad_insert" ON public.comunidad
  FOR INSERT TO authenticated WITH CHECK (public.es_administrador());
CREATE POLICY "comunidad_update" ON public.comunidad
  FOR UPDATE TO authenticated USING (public.es_administrador()) WITH CHECK (public.es_administrador());
CREATE POLICY "comunidad_delete" ON public.comunidad
  FOR DELETE TO authenticated USING (public.es_administrador());

-- == public.centro_acopio ==
CREATE POLICY "centro_select" ON public.centro_acopio
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "centro_insert" ON public.centro_acopio
  FOR INSERT TO authenticated WITH CHECK (public.es_administrador());
CREATE POLICY "centro_update" ON public.centro_acopio
  FOR UPDATE TO authenticated USING (public.es_administrador()) WITH CHECK (public.es_administrador());
CREATE POLICY "centro_delete" ON public.centro_acopio
  FOR DELETE TO authenticated USING (public.es_administrador());

-- == public.temporada ==
CREATE POLICY "temporada_select" ON public.temporada
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "temporada_insert" ON public.temporada
  FOR INSERT TO authenticated WITH CHECK (public.es_administrador());
CREATE POLICY "temporada_update" ON public.temporada
  FOR UPDATE TO authenticated USING (public.es_administrador()) WITH CHECK (public.es_administrador());
CREATE POLICY "temporada_delete" ON public.temporada
  FOR DELETE TO authenticated USING (public.es_administrador());

-- == public.vehiculo ==
CREATE POLICY "vehiculo_select" ON public.vehiculo
  FOR SELECT TO authenticated USING (public.es_administrador());
CREATE POLICY "vehiculo_insert" ON public.vehiculo
  FOR INSERT TO authenticated WITH CHECK (public.es_administrador());
CREATE POLICY "vehiculo_update" ON public.vehiculo
  FOR UPDATE TO authenticated USING (public.es_administrador()) WITH CHECK (public.es_administrador());
CREATE POLICY "vehiculo_delete" ON public.vehiculo
  FOR DELETE TO authenticated USING (public.es_administrador());

-- == public.distancia ==
CREATE POLICY "distancia_select" ON public.distancia
  FOR SELECT TO authenticated USING (public.es_administrador());
CREATE POLICY "distancia_insert" ON public.distancia
  FOR INSERT TO authenticated WITH CHECK (public.es_administrador());
CREATE POLICY "distancia_update" ON public.distancia
  FOR UPDATE TO authenticated USING (public.es_administrador()) WITH CHECK (public.es_administrador());
CREATE POLICY "distancia_delete" ON public.distancia
  FOR DELETE TO authenticated USING (public.es_administrador());

-- == public.distancia_centro ==
CREATE POLICY "distancia_centro_select" ON public.distancia_centro
  FOR SELECT TO authenticated USING (public.es_administrador());
CREATE POLICY "distancia_centro_insert" ON public.distancia_centro
  FOR INSERT TO authenticated WITH CHECK (public.es_administrador());
CREATE POLICY "distancia_centro_update" ON public.distancia_centro
  FOR UPDATE TO authenticated USING (public.es_administrador()) WITH CHECK (public.es_administrador());
CREATE POLICY "distancia_centro_delete" ON public.distancia_centro
  FOR DELETE TO authenticated USING (public.es_administrador());

-- == public.productor ==
CREATE POLICY "productor_select" ON public.productor
  FOR SELECT TO authenticated
  USING (public.es_administrador() OR owner_id = auth.uid());

CREATE POLICY "productor_insert" ON public.productor
  FOR INSERT TO authenticated
  WITH CHECK (public.es_administrador() OR owner_id = auth.uid());

CREATE POLICY "productor_update" ON public.productor
  FOR UPDATE TO authenticated
  USING (public.es_administrador() OR owner_id = auth.uid())
  WITH CHECK (public.es_administrador() OR owner_id = auth.uid());

CREATE POLICY "productor_delete" ON public.productor
  FOR DELETE TO authenticated
  USING (public.es_administrador());

-- == public.carga ==
CREATE POLICY "carga_select" ON public.carga
  FOR SELECT TO authenticated
  USING (
    public.es_administrador()
    OR owner_id = auth.uid()
  );

CREATE POLICY "carga_insert" ON public.carga
  FOR INSERT TO authenticated
  WITH CHECK (
    public.es_administrador()
    OR (
      owner_id = auth.uid()
      AND estado = 'pendiente'
      AND id_ruta IS NULL
    )
  );

CREATE POLICY "carga_update" ON public.carga
  FOR UPDATE TO authenticated
  USING (
    public.es_administrador()
    OR (owner_id = auth.uid() AND estado = 'pendiente' AND id_ruta IS NULL)
  )
  WITH CHECK (
    public.es_administrador()
    OR (owner_id = auth.uid() AND estado = 'pendiente' AND id_ruta IS NULL)
  );

CREATE POLICY "carga_delete" ON public.carga
  FOR DELETE TO authenticated
  USING (
    public.es_administrador()
    OR (owner_id = auth.uid() AND estado = 'pendiente' AND id_ruta IS NULL)
  );

-- == public.ruta ==
CREATE POLICY "ruta_select" ON public.ruta
  FOR SELECT TO authenticated
  USING (
    public.es_administrador()
    OR EXISTS (
      SELECT 1 FROM public.carga c
      WHERE c.id_ruta = ruta.id_ruta AND c.owner_id = auth.uid()
    )
  );
CREATE POLICY "ruta_insert" ON public.ruta
  FOR INSERT TO authenticated WITH CHECK (public.es_administrador());
CREATE POLICY "ruta_update" ON public.ruta
  FOR UPDATE TO authenticated USING (public.es_administrador()) WITH CHECK (public.es_administrador());
CREATE POLICY "ruta_delete" ON public.ruta
  FOR DELETE TO authenticated USING (public.es_administrador());

-- == public.visita ==
CREATE POLICY "visita_select" ON public.visita
  FOR SELECT TO authenticated
  USING (
    public.es_administrador()
    OR EXISTS (
      SELECT 1 FROM public.carga c
      WHERE c.id_ruta = visita.id_ruta AND c.owner_id = auth.uid()
    )
  );
CREATE POLICY "visita_insert" ON public.visita
  FOR INSERT TO authenticated WITH CHECK (public.es_administrador());
CREATE POLICY "visita_update" ON public.visita
  FOR UPDATE TO authenticated USING (public.es_administrador()) WITH CHECK (public.es_administrador());
CREATE POLICY "visita_delete" ON public.visita
  FOR DELETE TO authenticated USING (public.es_administrador());

-- == public.configuracion_costos ==
CREATE POLICY "config_costos_select" ON public.configuracion_costos
  FOR SELECT TO authenticated USING (public.es_administrador());
CREATE POLICY "config_costos_insert" ON public.configuracion_costos
  FOR INSERT TO authenticated WITH CHECK (public.es_administrador());
CREATE POLICY "config_costos_update" ON public.configuracion_costos
  FOR UPDATE TO authenticated USING (public.es_administrador()) WITH CHECK (public.es_administrador());
CREATE POLICY "config_costos_delete" ON public.configuracion_costos
  FOR DELETE TO authenticated USING (public.es_administrador());

-- == public.vehiculo_tarifa ==
CREATE POLICY "tarifa_select" ON public.vehiculo_tarifa
  FOR SELECT TO authenticated USING (public.es_administrador());
CREATE POLICY "tarifa_insert" ON public.vehiculo_tarifa
  FOR INSERT TO authenticated WITH CHECK (public.es_administrador());
CREATE POLICY "tarifa_update" ON public.vehiculo_tarifa
  FOR UPDATE TO authenticated USING (public.es_administrador()) WITH CHECK (public.es_administrador());
CREATE POLICY "tarifa_delete" ON public.vehiculo_tarifa
  FOR DELETE TO authenticated USING (public.es_administrador());

-- == public.ruta_costo_detalle ==
CREATE POLICY "ruta_costo_select" ON public.ruta_costo_detalle
  FOR SELECT TO authenticated USING (public.es_administrador());
CREATE POLICY "ruta_costo_insert" ON public.ruta_costo_detalle
  FOR INSERT TO authenticated WITH CHECK (public.es_administrador());
CREATE POLICY "ruta_costo_update" ON public.ruta_costo_detalle
  FOR UPDATE TO authenticated USING (public.es_administrador()) WITH CHECK (public.es_administrador());
CREATE POLICY "ruta_costo_delete" ON public.ruta_costo_detalle
  FOR DELETE TO authenticated USING (public.es_administrador());

-- == public.plan_optimizacion ==
CREATE POLICY "plan_opt_select" ON public.plan_optimizacion
  FOR SELECT TO authenticated USING (public.es_administrador());
CREATE POLICY "plan_opt_insert" ON public.plan_optimizacion
  FOR INSERT TO authenticated WITH CHECK (public.es_administrador());
CREATE POLICY "plan_opt_update" ON public.plan_optimizacion
  FOR UPDATE TO authenticated USING (public.es_administrador()) WITH CHECK (public.es_administrador());
CREATE POLICY "plan_opt_delete" ON public.plan_optimizacion
  FOR DELETE TO authenticated USING (public.es_administrador());
