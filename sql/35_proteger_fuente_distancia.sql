-- ============================================================================
-- 35_proteger_fuente_distancia.sql
-- Evita que un productor sobrescriba distancias cuya fuente no es manual
-- (p. ej. openrouteservice o csv cargadas por el administrador). El admin
-- conserva la capacidad de sincronizar/sobrescribir cualquier fuente.
-- Orden de ejecución: 35 (después de 34)
-- ============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.proteger_fuente_distancia()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_es_admin boolean := public.es_administrador();
BEGIN
  -- Los administradores pueden sincronizar/importar cualquier fuente.
  IF v_es_admin THEN
    RETURN NEW;
  END IF;

  -- Productores y otros actores autenticados solo pueden escribir fuente manual.
  IF NEW.fuente IS DISTINCT FROM 'manual' THEN
    RAISE EXCEPTION 'Solo se permite registrar distancias con fuente manual.'
      USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.fuente IS DISTINCT FROM 'manual' THEN
    RAISE EXCEPTION 'No puedes modificar una distancia con fuente "%". Solicita al administrador una nueva sincronización.',
      OLD.fuente
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.proteger_fuente_distancia() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_proteger_fuente_distancia ON public.distancia;
CREATE TRIGGER trg_proteger_fuente_distancia
  BEFORE INSERT OR UPDATE ON public.distancia
  FOR EACH ROW
  EXECUTE FUNCTION public.proteger_fuente_distancia();

COMMENT ON FUNCTION public.proteger_fuente_distancia() IS
  'Impide que no administradores sobrescriban distancias con fuente distinta de manual.';

COMMIT;
