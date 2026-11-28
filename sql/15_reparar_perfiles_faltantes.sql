-- ============================================================================
-- 15_reparar_perfiles_faltantes.sql
-- Crea los perfiles ausentes de cuentas ya registradas en auth.users y
-- reaplica el trigger de registro. No modifica perfiles existentes ni roles.
-- Orden de ejecución: 15
-- ============================================================================

BEGIN;

-- 1. Trigger de registro seguro (idempotente, siempre rol 'usuario')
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
    LEFT(COALESCE(NEW.email, ''), 255),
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

-- 2. Reparación de cuentas creadas antes de ejecutar sql/04
DO $$
DECLARE
  v_creados integer;
BEGIN
  INSERT INTO public.perfiles (id, correo, nombre, rol)
  SELECT
    u.id,
    LEFT(COALESCE(u.email, ''), 255),
    COALESCE(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name'),
    'usuario'
  FROM auth.users u
  LEFT JOIN public.perfiles p ON p.id = u.id
  WHERE p.id IS NULL
  ON CONFLICT (id) DO NOTHING;

  GET DIAGNOSTICS v_creados = ROW_COUNT;
  RAISE NOTICE 'Perfiles creados: %', v_creados;
END $$;

-- 3. Verificación del trigger y de sus privilegios
DO $$
DECLARE
  v_trigger_habilitado boolean;
  v_propietario_ok boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgrelid = 'auth.users'::regclass
      AND tgname = 'trg_crear_perfil_auth'
      AND tgenabled = 'O'
  ) INTO v_trigger_habilitado;

  IF NOT v_trigger_habilitado THEN
    RAISE EXCEPTION 'El trigger trg_crear_perfil_auth no está habilitado en auth.users.';
  END IF;

  SELECT p.proowner = c.relowner OR r.rolbypassrls
  INTO v_propietario_ok
  FROM pg_proc p
  JOIN pg_class c ON c.oid = 'public.perfiles'::regclass
  JOIN pg_roles r ON r.oid = p.proowner
  WHERE p.oid = 'public.crear_perfil_auth()'::regprocedure;

  IF NOT COALESCE(v_propietario_ok, false) THEN
    RAISE EXCEPTION 'crear_perfil_auth() no puede insertar en public.perfiles por RLS.';
  END IF;
END $$;

-- 4. Verificación: debe devolver 0 filas
SELECT u.id, u.email
FROM auth.users u
LEFT JOIN public.perfiles p ON p.id = u.id
WHERE p.id IS NULL;

COMMIT;
