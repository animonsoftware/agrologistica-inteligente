-- ============================================================================
-- 33_distancias_productor_rls.sql
-- Permite al usuario autenticado (productor) consultar, insertar y actualizar
-- distancias en public.distancia vinculadas a su comunidad, manteniendo
-- intactos los permisos completos del administrador.
--
-- Orden de ejecución: 33 (después de 32)
-- ============================================================================

BEGIN;

-- 1. Helper seguro para obtener el id_comunidad del productor autenticado
CREATE OR REPLACE FUNCTION public.mi_comunidad_id()
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT pr.id_comunidad
  FROM public.perfiles p
  JOIN public.productor pr ON pr.id_productor = p.id_productor
  WHERE p.id = auth.uid()
    AND pr.activo = true
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.mi_comunidad_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mi_comunidad_id() TO authenticated;

COMMENT ON FUNCTION public.mi_comunidad_id() IS
  'Devuelve el id_comunidad del productor activo vinculado al usuario autenticado.';

-- 2. Actualizar políticas RLS de public.distancia
DROP POLICY IF EXISTS "distancia_select" ON public.distancia;
CREATE POLICY "distancia_select" ON public.distancia
  FOR SELECT TO authenticated
  USING (
    public.es_administrador()
    OR (
      auth.uid() IS NOT NULL
      AND public.mi_comunidad_id() IS NOT NULL
      AND (
        id_origen = public.mi_comunidad_id()
        OR id_destino = public.mi_comunidad_id()
      )
    )
  );

DROP POLICY IF EXISTS "distancia_insert" ON public.distancia;
CREATE POLICY "distancia_insert" ON public.distancia
  FOR INSERT TO authenticated
  WITH CHECK (
    public.es_administrador()
    OR (
      auth.uid() IS NOT NULL
      AND public.mi_comunidad_id() IS NOT NULL
      AND id_origen <> id_destino
      AND (
        id_origen = public.mi_comunidad_id()
        OR id_destino = public.mi_comunidad_id()
      )
    )
  );

DROP POLICY IF EXISTS "distancia_update" ON public.distancia;
CREATE POLICY "distancia_update" ON public.distancia
  FOR UPDATE TO authenticated
  USING (
    public.es_administrador()
    OR (
      auth.uid() IS NOT NULL
      AND public.mi_comunidad_id() IS NOT NULL
      AND (
        id_origen = public.mi_comunidad_id()
        OR id_destino = public.mi_comunidad_id()
      )
    )
  )
  WITH CHECK (
    public.es_administrador()
    OR (
      auth.uid() IS NOT NULL
      AND public.mi_comunidad_id() IS NOT NULL
      AND id_origen <> id_destino
      AND (
        id_origen = public.mi_comunidad_id()
        OR id_destino = public.mi_comunidad_id()
      )
    )
  );

-- DELETE permanece reservado exclusivamente al administrador
DROP POLICY IF EXISTS "distancia_delete" ON public.distancia;
CREATE POLICY "distancia_delete" ON public.distancia
  FOR DELETE TO authenticated
  USING (public.es_administrador());

COMMIT;
