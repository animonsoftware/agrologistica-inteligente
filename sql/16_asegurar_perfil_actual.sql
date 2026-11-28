-- ============================================================================
-- 16_asegurar_perfil_actual.sql
-- RPC acotada que garantiza el perfil del usuario autenticado.
-- Solo inserta su propia fila con rol 'usuario'; nunca modifica roles existentes.
-- Orden de ejecución: 16
-- ============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.asegurar_perfil_actual()
RETURNS public.perfiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_perfil public.perfiles;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'No autenticado.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_perfil
  FROM public.perfiles
  WHERE id = v_uid;

  IF FOUND THEN
    RETURN v_perfil;
  END IF;

  INSERT INTO public.perfiles (id, correo, nombre, rol)
  SELECT
    v_uid,
    LEFT(COALESCE(u.email, ''), 255),
    COALESCE(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name'),
    'usuario'
  FROM auth.users u
  WHERE u.id = v_uid
  ON CONFLICT (id) DO NOTHING;

  SELECT * INTO v_perfil
  FROM public.perfiles
  WHERE id = v_uid;

  RETURN v_perfil;
END;
$$;

REVOKE ALL ON FUNCTION public.asegurar_perfil_actual() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.asegurar_perfil_actual() TO authenticated;

COMMIT;
