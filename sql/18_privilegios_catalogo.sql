-- ============================================================================
-- 18_privilegios_catalogo.sql
-- Restaura los privilegios de tabla que necesita el rol authenticated.
--
-- Motivo: las migraciones 01/04/05/07 crean las tablas y habilitan RLS, pero
-- dependían de los privilegios por defecto de Supabase. Cuando esos privilegios
-- no se aplicaron (por ejemplo, si las tablas se crearon con un rol distinto),
-- TODAS las consultas de escritura/lectura del panel fallaban con:
--   "permission denied for table comunidad"
--   "permission denied for table carga"  (etc.)
-- El login y el rol seguían funcionando porque getCurrentProfile() cae al RPC
-- SECURITY DEFINER asegurar_perfil_actual(), que no depende de esos GRANT.
--
-- RLS sigue activo en todas las tablas, por lo que este GRANT no debilita el
-- control de acceso por fila; solo habilita el acceso a la tabla para que las
-- políticas puedan evaluarse.
--
-- Orden de ejecución: 18
-- ============================================================================

BEGIN;

-- 1. Privilegios de tabla para usuarios autenticados (todas las tablas del
--    esquema public: catálogo, dominio, costos, planes y perfiles).
GRANT SELECT, INSERT, UPDATE, DELETE
  ON ALL TABLES IN SCHEMA public
  TO authenticated;

-- 2. Secuencias de columnas GENERATED ALWAYS AS IDENTITY.
GRANT USAGE, SELECT
  ON ALL SEQUENCES IN SCHEMA public
  TO authenticated;

-- 3. Reforzar que el cliente no pueda cambiar rol ni el vínculo de productor
--    directamente. El trigger validar_perfil_seguridad() también lo impide.
REVOKE UPDATE (rol, id_productor) ON public.perfiles FROM authenticated;
REVOKE UPDATE (owner_id) ON public.productor FROM authenticated;

-- 4. Garantizar que RLS permanezca activo (idempotente).
ALTER TABLE public.perfiles            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comunidad           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.centro_acopio       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.productor           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.temporada           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehiculo            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.distancia           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ruta                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.carga               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visita              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.configuracion_costos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.distancia_centro    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehiculo_tarifa     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ruta_costo_detalle  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plan_optimizacion   ENABLE ROW LEVEL SECURITY;

COMMIT;
