-- ============================================================================
-- 05_costos_y_auditoria.sql
-- Tablas auxiliares para desglose de costos (combustible + mantenimiento +
-- chofer/ayudantes) y registro JSON de planes de optimización (RF-12).
-- Orden de ejecución: 5
-- ============================================================================

-- 1. Tarifas detalladas por vehículo (1:1 con public.vehiculo)
CREATE TABLE IF NOT EXISTS public.vehiculo_tarifa (
  id_vehiculo integer PRIMARY KEY REFERENCES public.vehiculo(id_vehiculo)
    ON DELETE CASCADE ON UPDATE CASCADE,
  combustible_por_km numeric(8,2) NOT NULL DEFAULT 0 CHECK (combustible_por_km >= 0),
  mantenimiento_por_km numeric(8,2) NOT NULL DEFAULT 0 CHECK (mantenimiento_por_km >= 0),
  costo_chofer_recorrido numeric(10,2) NOT NULL DEFAULT 0 CHECK (costo_chofer_recorrido >= 0),
  costo_ayudantes_recorrido numeric(10,2) NOT NULL DEFAULT 0 CHECK (costo_ayudantes_recorrido >= 0),
  actualizado_en timestamptz NOT NULL DEFAULT now()
);

-- 2. Desglose histórico de costos por ruta (1:1 con public.ruta)
CREATE TABLE IF NOT EXISTS public.ruta_costo_detalle (
  id_ruta integer PRIMARY KEY REFERENCES public.ruta(id_ruta)
    ON DELETE CASCADE ON UPDATE CASCADE,
  costo_combustible numeric(12,2) NOT NULL CHECK (costo_combustible >= 0),
  costo_mantenimiento numeric(12,2) NOT NULL CHECK (costo_mantenimiento >= 0),
  costo_chofer numeric(10,2) NOT NULL CHECK (costo_chofer >= 0),
  costo_ayudantes numeric(10,2) NOT NULL CHECK (costo_ayudantes >= 0),
  costo_total numeric(12,2) NOT NULL CHECK (costo_total >= 0)
);

-- 3. Registro de ejecuciones del solver CVRP (intercambio JSON RF-12)
CREATE TABLE IF NOT EXISTS public.plan_optimizacion (
  id_plan integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_temporada integer NOT NULL REFERENCES public.temporada(id_temporada) ON DELETE RESTRICT,
  id_centro integer NOT NULL REFERENCES public.centro_acopio(id_centro) ON DELETE RESTRICT,
  fecha_plan date NOT NULL,
  algoritmo varchar(100) NOT NULL,
  es_optima boolean NOT NULL DEFAULT false,
  entrada_json jsonb NOT NULL,
  salida_json jsonb NOT NULL,
  creado_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  creado_en timestamptz NOT NULL DEFAULT now()
);

-- Seguridad RLS
REVOKE ALL ON TABLE public.vehiculo_tarifa, public.ruta_costo_detalle, public.plan_optimizacion FROM anon;

ALTER TABLE public.vehiculo_tarifa ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ruta_costo_detalle ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plan_optimizacion ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tarifa_admin_all" ON public.vehiculo_tarifa;
CREATE POLICY "tarifa_admin_all" ON public.vehiculo_tarifa
  FOR ALL TO authenticated USING (public.es_administrador()) WITH CHECK (public.es_administrador());

DROP POLICY IF EXISTS "ruta_costo_admin_all" ON public.ruta_costo_detalle;
CREATE POLICY "ruta_costo_admin_all" ON public.ruta_costo_detalle
  FOR ALL TO authenticated USING (public.es_administrador()) WITH CHECK (public.es_administrador());

DROP POLICY IF EXISTS "plan_admin_all" ON public.plan_optimizacion;
CREATE POLICY "plan_admin_all" ON public.plan_optimizacion
  FOR ALL TO authenticated USING (public.es_administrador()) WITH CHECK (public.es_administrador());
