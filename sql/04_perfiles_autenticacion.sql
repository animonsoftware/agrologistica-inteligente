-- ============================================================================
-- 04_perfiles_autenticacion.sql
-- Tabla auxiliar public.perfiles, trigger de registro seguro y políticas RLS.
-- No modifica la estructura de las nueve tablas del dominio.
-- Orden de ejecución: 4
-- ============================================================================

-- 1. Tabla de perfiles vinculada a auth.users
CREATE TABLE IF NOT EXISTS public.perfiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  correo varchar(255) NOT NULL,
  nombre varchar(120),
  rol varchar(20) NOT NULL DEFAULT 'usuario'
    CHECK (rol IN ('administrador', 'usuario')),
  id_productor integer REFERENCES public.productor(id_productor)
    ON DELETE SET NULL ON UPDATE CASCADE,
  creado_en timestamptz NOT NULL DEFAULT now()
);

-- 2. Función auxiliar de rol (SECURITY DEFINER con search_path fijo)
CREATE OR REPLACE FUNCTION public.es_administrador()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.perfiles
    WHERE id = auth.uid()
      AND rol = 'administrador'
  );
$$;

REVOKE ALL ON FUNCTION public.es_administrador() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.es_administrador() TO authenticated;

-- 3. Trigger que crea perfil SIEMPRE con rol 'usuario' al registrarse en auth.users
CREATE OR REPLACE FUNCTION public.crear_perfil_auth()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.perfiles (id, correo, nombre, rol)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name'),
    'usuario'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_crear_perfil_auth ON auth.users;
CREATE TRIGGER trg_crear_perfil_auth
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.crear_perfil_auth();

-- 4. Principio de menor privilegio
REVOKE ALL ON TABLE public.perfiles FROM anon;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE UPDATE (rol) ON public.perfiles FROM authenticated;

-- 5. Habilitar RLS en perfiles y en las nueve tablas del dominio
ALTER TABLE public.perfiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comunidad ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.centro_acopio ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.productor ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.temporada ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehiculo ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.distancia ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ruta ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.carga ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visita ENABLE ROW LEVEL SECURITY;

-- 6. Políticas de public.perfiles
DROP POLICY IF EXISTS "perfiles_select_propio_o_admin" ON public.perfiles;
CREATE POLICY "perfiles_select_propio_o_admin" ON public.perfiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.es_administrador());

DROP POLICY IF EXISTS "perfiles_update_propio" ON public.perfiles;
CREATE POLICY "perfiles_update_propio" ON public.perfiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.es_administrador())
  WITH CHECK (id = auth.uid() OR public.es_administrador());

-- 7. Catálogos de solo lectura para usuarios autenticados, escritura solo admin
DROP POLICY IF EXISTS "comunidad_select_auth" ON public.comunidad;
CREATE POLICY "comunidad_select_auth" ON public.comunidad
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "comunidad_admin_all" ON public.comunidad;
CREATE POLICY "comunidad_admin_all" ON public.comunidad
  FOR ALL TO authenticated USING (public.es_administrador()) WITH CHECK (public.es_administrador());

DROP POLICY IF EXISTS "centro_select_auth" ON public.centro_acopio;
CREATE POLICY "centro_select_auth" ON public.centro_acopio
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "centro_admin_all" ON public.centro_acopio;
CREATE POLICY "centro_admin_all" ON public.centro_acopio
  FOR ALL TO authenticated USING (public.es_administrador()) WITH CHECK (public.es_administrador());

DROP POLICY IF EXISTS "temporada_select_auth" ON public.temporada;
CREATE POLICY "temporada_select_auth" ON public.temporada
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "temporada_admin_all" ON public.temporada;
CREATE POLICY "temporada_admin_all" ON public.temporada
  FOR ALL TO authenticated USING (public.es_administrador()) WITH CHECK (public.es_administrador());

-- 8. Tablas operativas restringidas por rol o propiedad
DROP POLICY IF EXISTS "vehiculo_admin_all" ON public.vehiculo;
CREATE POLICY "vehiculo_admin_all" ON public.vehiculo
  FOR ALL TO authenticated USING (public.es_administrador()) WITH CHECK (public.es_administrador());

DROP POLICY IF EXISTS "distancia_admin_all" ON public.distancia;
CREATE POLICY "distancia_admin_all" ON public.distancia
  FOR ALL TO authenticated USING (public.es_administrador()) WITH CHECK (public.es_administrador());

DROP POLICY IF EXISTS "productor_select_propio_o_admin" ON public.productor;
CREATE POLICY "productor_select_propio_o_admin" ON public.productor
  FOR SELECT TO authenticated
  USING (
    public.es_administrador()
    OR id_productor = (SELECT p.id_productor FROM public.perfiles p WHERE p.id = auth.uid())
  );
DROP POLICY IF EXISTS "productor_admin_write" ON public.productor;
CREATE POLICY "productor_admin_write" ON public.productor
  FOR ALL TO authenticated USING (public.es_administrador()) WITH CHECK (public.es_administrador());

DROP POLICY IF EXISTS "carga_select_propia_o_admin" ON public.carga;
CREATE POLICY "carga_select_propia_o_admin" ON public.carga
  FOR SELECT TO authenticated
  USING (
    public.es_administrador()
    OR id_productor = (SELECT p.id_productor FROM public.perfiles p WHERE p.id = auth.uid())
  );
DROP POLICY IF EXISTS "carga_insert_propia_o_admin" ON public.carga;
CREATE POLICY "carga_insert_propia_o_admin" ON public.carga
  FOR INSERT TO authenticated
  WITH CHECK (
    public.es_administrador()
    OR (
      estado = 'pendiente'
      AND id_ruta IS NULL
      AND id_productor = (SELECT p.id_productor FROM public.perfiles p WHERE p.id = auth.uid())
    )
  );
DROP POLICY IF EXISTS "carga_admin_update_delete" ON public.carga;
CREATE POLICY "carga_admin_update_delete" ON public.carga
  FOR ALL TO authenticated USING (public.es_administrador()) WITH CHECK (public.es_administrador());

DROP POLICY IF EXISTS "ruta_select_asignada_o_admin" ON public.ruta;
CREATE POLICY "ruta_select_asignada_o_admin" ON public.ruta
  FOR SELECT TO authenticated
  USING (
    public.es_administrador()
    OR EXISTS (
      SELECT 1 FROM public.carga c
      JOIN public.perfiles p ON p.id_productor = c.id_productor
      WHERE c.id_ruta = ruta.id_ruta AND p.id = auth.uid()
    )
  );
DROP POLICY IF EXISTS "ruta_admin_write" ON public.ruta;
CREATE POLICY "ruta_admin_write" ON public.ruta
  FOR ALL TO authenticated USING (public.es_administrador()) WITH CHECK (public.es_administrador());

DROP POLICY IF EXISTS "visita_select_asignada_o_admin" ON public.visita;
CREATE POLICY "visita_select_asignada_o_admin" ON public.visita
  FOR SELECT TO authenticated
  USING (
    public.es_administrador()
    OR EXISTS (
      SELECT 1 FROM public.carga c
      JOIN public.perfiles p ON p.id_productor = c.id_productor
      WHERE c.id_ruta = visita.id_ruta AND p.id = auth.uid()
    )
  );
DROP POLICY IF EXISTS "visita_admin_write" ON public.visita;
CREATE POLICY "visita_admin_write" ON public.visita
  FOR ALL TO authenticated USING (public.es_administrador()) WITH CHECK (public.es_administrador());
