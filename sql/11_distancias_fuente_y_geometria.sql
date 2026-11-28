-- ============================================================================
-- 11_distancias_fuente_y_geometria.sql
-- Migración idempotente y no destructiva:
--   Registra fuente, fecha de actualización y geometría vial opcional en
--   public.distancia y public.distancia_centro.
-- Orden de ejecución: 11
-- ============================================================================

ALTER TABLE public.distancia
  ADD COLUMN IF NOT EXISTS fuente varchar(40) NOT NULL DEFAULT 'manual';

ALTER TABLE public.distancia
  ADD COLUMN IF NOT EXISTS actualizado_en timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.distancia
  ADD COLUMN IF NOT EXISTS geometria_geojson jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_distancia_fuente'
  ) THEN
    ALTER TABLE public.distancia
      ADD CONSTRAINT chk_distancia_fuente
      CHECK (fuente IN ('manual', 'csv', 'openrouteservice'));
  END IF;
END $$;

ALTER TABLE public.distancia_centro
  ADD COLUMN IF NOT EXISTS fuente varchar(40) NOT NULL DEFAULT 'manual';

ALTER TABLE public.distancia_centro
  ADD COLUMN IF NOT EXISTS actualizado_en timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.distancia_centro
  ADD COLUMN IF NOT EXISTS geometria_geojson jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_distancia_centro_fuente'
  ) THEN
    ALTER TABLE public.distancia_centro
      ADD CONSTRAINT chk_distancia_centro_fuente
      CHECK (fuente IN ('manual', 'csv', 'openrouteservice'));
  END IF;
END $$;
