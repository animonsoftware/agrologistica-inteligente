-- ============================================================================
-- 20_autonomia_productor.sql
-- Autonomía del productor: cada productor es dueño de su perfil, sus cargas y
-- sus vehículos. El administrador puede verlos para planificar rutas, pero no
-- editarlos ni borrarlos.
--
-- Excepción acotada: el administrador puede crear y administrar registros base
-- sin dueño (productor/vehículo histórico o de una persona sin cuenta). Esos
-- registros quedan con owner_id NULL hasta que se vinculen a una cuenta.
--
-- RLS se mantiene activo. Ninguna política usa USING (true) para escritura.
-- Orden de ejecución: 20 (después de 19)
-- ============================================================================

BEGIN;

-- 1. Productores ---------------------------------------------------------------
-- El admin solo puede crear productores sin cuenta. La edición de datos
-- personales queda reservada a la RPC actualizar_mi_productor() del dueño.
DROP POLICY IF EXISTS productor_insert ON public.productor;
CREATE POLICY productor_insert ON public.productor
  FOR INSERT TO authenticated
  WITH CHECK (public.es_administrador() AND owner_id IS NULL);

-- Sin política de UPDATE para authenticated: los cambios pasan por
-- actualizar_mi_productor() (SECURITY DEFINER) o por las RPC de vínculo.
DROP POLICY IF EXISTS productor_update ON public.productor;
CREATE POLICY productor_update ON public.productor
  FOR UPDATE TO authenticated
  USING (false)
  WITH CHECK (false);

-- El admin solo puede eliminar registros base que nadie reclame.
DROP POLICY IF EXISTS productor_delete ON public.productor;
CREATE POLICY productor_delete ON public.productor
  FOR DELETE TO authenticated
  USING (public.es_administrador() AND owner_id IS NULL);

-- 2. Cargas -------------------------------------------------------------------
-- El productor declara y edita solo sus propias cargas pendientes.
-- El admin conserva SELECT para planificar, pero no INSERT/UPDATE/DELETE.
DROP POLICY IF EXISTS "carga_select" ON public.carga;
CREATE POLICY "carga_select" ON public.carga
  FOR SELECT TO authenticated
  USING (public.es_administrador() OR owner_id = auth.uid());

DROP POLICY IF EXISTS "carga_insert" ON public.carga;
CREATE POLICY "carga_insert" ON public.carga
  FOR INSERT TO authenticated
  WITH CHECK (
    owner_id = auth.uid()
    AND estado = 'pendiente'
    AND id_ruta IS NULL
    AND id_productor = (
      SELECT p.id_productor
      FROM public.perfiles p
      WHERE p.id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "carga_update" ON public.carga;
CREATE POLICY "carga_update" ON public.carga
  FOR UPDATE TO authenticated
  USING (
    owner_id = auth.uid()
    AND estado = 'pendiente'
    AND id_ruta IS NULL
  )
  WITH CHECK (
    owner_id = auth.uid()
    AND estado = 'pendiente'
    AND id_ruta IS NULL
    AND id_productor = (
      SELECT p.id_productor
      FROM public.perfiles p
      WHERE p.id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "carga_delete" ON public.carga;
CREATE POLICY "carga_delete" ON public.carga
  FOR DELETE TO authenticated
  USING (
    owner_id = auth.uid()
    AND estado = 'pendiente'
    AND id_ruta IS NULL
  );

-- 3. Vehículos ----------------------------------------------------------------
-- El dueño administra su vehículo. El admin solo puede administrar vehículos
-- base sin dueño; los vehículos de productores quedan en solo lectura.
DROP POLICY IF EXISTS "vehiculo_select" ON public.vehiculo;
CREATE POLICY "vehiculo_select" ON public.vehiculo
  FOR SELECT TO authenticated
  USING (public.es_administrador() OR owner_id = auth.uid());

DROP POLICY IF EXISTS "vehiculo_insert" ON public.vehiculo;
CREATE POLICY "vehiculo_insert" ON public.vehiculo
  FOR INSERT TO authenticated
  WITH CHECK (
    (owner_id = auth.uid() AND NOT public.es_administrador())
    OR (public.es_administrador() AND owner_id IS NULL)
  );

DROP POLICY IF EXISTS "vehiculo_update" ON public.vehiculo;
CREATE POLICY "vehiculo_update" ON public.vehiculo
  FOR UPDATE TO authenticated
  USING (
    (owner_id = auth.uid() AND NOT public.es_administrador())
    OR (public.es_administrador() AND owner_id IS NULL)
  )
  WITH CHECK (
    (owner_id = auth.uid() AND NOT public.es_administrador())
    OR (public.es_administrador() AND owner_id IS NULL)
  );

DROP POLICY IF EXISTS "vehiculo_delete" ON public.vehiculo;
CREATE POLICY "vehiculo_delete" ON public.vehiculo
  FOR DELETE TO authenticated
  USING (
    (owner_id = auth.uid() AND NOT public.es_administrador())
    OR (public.es_administrador() AND owner_id IS NULL)
  );

-- 4. Tarifas de vehículo ------------------------------------------------------
-- Mismo criterio: el dueño gestiona su tarifa; el admin solo la de vehículos
-- base sin dueño. El admin conserva SELECT para el cálculo de costos.
CREATE OR REPLACE FUNCTION public.puede_gestionar_vehiculo(p_id_vehiculo integer)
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
      AND (
        v.owner_id = auth.uid()
        OR (v.owner_id IS NULL AND public.es_administrador())
      )
  );
$$;

REVOKE ALL ON FUNCTION public.puede_gestionar_vehiculo(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.puede_gestionar_vehiculo(integer) TO authenticated;

DROP POLICY IF EXISTS "tarifa_select" ON public.vehiculo_tarifa;
CREATE POLICY "tarifa_select" ON public.vehiculo_tarifa
  FOR SELECT TO authenticated
  USING (public.es_administrador() OR public.es_dueno_vehiculo(id_vehiculo));

DROP POLICY IF EXISTS "tarifa_insert" ON public.vehiculo_tarifa;
CREATE POLICY "tarifa_insert" ON public.vehiculo_tarifa
  FOR INSERT TO authenticated
  WITH CHECK (public.puede_gestionar_vehiculo(id_vehiculo));

DROP POLICY IF EXISTS "tarifa_update" ON public.vehiculo_tarifa;
CREATE POLICY "tarifa_update" ON public.vehiculo_tarifa
  FOR UPDATE TO authenticated
  USING (public.puede_gestionar_vehiculo(id_vehiculo))
  WITH CHECK (public.puede_gestionar_vehiculo(id_vehiculo));

DROP POLICY IF EXISTS "tarifa_delete" ON public.vehiculo_tarifa;
CREATE POLICY "tarifa_delete" ON public.vehiculo_tarifa
  FOR DELETE TO authenticated
  USING (public.puede_gestionar_vehiculo(id_vehiculo));

COMMIT;
