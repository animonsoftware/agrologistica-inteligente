-- ============================================================================
-- 10_baja_logica_y_ayudantes.sql
-- Migración idempotente y no destructiva:
--   1. Agrega cantidad_ayudantes a public.configuracion_costos.
--   2. Agrega columna activo (baja lógica) a catálogos para preservar historial
--      cuando existan cargas, rutas o planes asociados.
-- Orden de ejecución: 10
-- ============================================================================

ALTER TABLE public.configuracion_costos
  ADD COLUMN IF NOT EXISTS cantidad_ayudantes integer NOT NULL DEFAULT 1;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_config_cantidad_ayudantes'
  ) THEN
    ALTER TABLE public.configuracion_costos
      ADD CONSTRAINT chk_config_cantidad_ayudantes
      CHECK (cantidad_ayudantes >= 0);
  END IF;
END $$;

ALTER TABLE public.comunidad
  ADD COLUMN IF NOT EXISTS activo boolean NOT NULL DEFAULT true;

ALTER TABLE public.centro_acopio
  ADD COLUMN IF NOT EXISTS activo boolean NOT NULL DEFAULT true;

ALTER TABLE public.productor
  ADD COLUMN IF NOT EXISTS activo boolean NOT NULL DEFAULT true;

ALTER TABLE public.temporada
  ADD COLUMN IF NOT EXISTS activo boolean NOT NULL DEFAULT true;

ALTER TABLE public.vehiculo
  ADD COLUMN IF NOT EXISTS activo boolean NOT NULL DEFAULT true;
