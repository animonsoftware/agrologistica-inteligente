-- ============================================================================
-- 36_centros_acopio_usuario_rls.sql
-- Permite que usuarios autenticados (productores) puedan registrar centros de
-- acopio y gestionar (editar/eliminar o dar de baja) los centros propios,
-- manteniendo intactos los permisos completos del administrador.
--
-- Orden de ejecución: 36 (después de 35)
-- ============================================================================

BEGIN;

-- 1. Columna owner_id para trazabilidad y propiedad en public.centro_acopio
ALTER TABLE public.centro_acopio
  ADD COLUMN IF NOT EXISTS owner_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_centro_acopio_owner
  ON public.centro_acopio(owner_id);

-- Evitar que usuarios autenticados cambien owner_id por UPDATE directo
REVOKE UPDATE (owner_id) ON public.centro_acopio FROM authenticated;

-- 2. Políticas RLS de public.centro_acopio
DROP POLICY IF EXISTS "centro_select" ON public.centro_acopio;
CREATE POLICY "centro_select" ON public.centro_acopio
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "centro_insert" ON public.centro_acopio;
CREATE POLICY "centro_insert" ON public.centro_acopio
  FOR INSERT TO authenticated
  WITH CHECK (
    public.es_administrador()
    OR (auth.uid() IS NOT NULL AND owner_id = auth.uid())
  );

DROP POLICY IF EXISTS "centro_update" ON public.centro_acopio;
CREATE POLICY "centro_update" ON public.centro_acopio
  FOR UPDATE TO authenticated
  USING (
    public.es_administrador()
    OR (auth.uid() IS NOT NULL AND owner_id = auth.uid())
  )
  WITH CHECK (
    public.es_administrador()
    OR (auth.uid() IS NOT NULL AND owner_id = auth.uid())
  );

DROP POLICY IF EXISTS "centro_delete" ON public.centro_acopio;
CREATE POLICY "centro_delete" ON public.centro_acopio
  FOR DELETE TO authenticated
  USING (
    public.es_administrador()
    OR (auth.uid() IS NOT NULL AND owner_id = auth.uid())
  );

COMMIT;
