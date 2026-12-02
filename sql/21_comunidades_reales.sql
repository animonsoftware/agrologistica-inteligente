-- ============================================================================
-- 21_comunidades_reales.sql
-- AgroLogística Inteligente - Alta de comunidades reales
-- Región: Amazonía Norte · Zona: Distrito 6
-- Fuente: datos proporcionados por el usuario (coordenadas WGS84)
-- Orden de ejecución: 21 (requiere migraciones 01 a 20 aplicadas)
-- Idempotente: no duplica comunidades que ya existan por nombre.
-- ============================================================================

INSERT INTO public.comunidad (nombre, latitud, longitud, region, zona, activo)
SELECT v.nombre, v.latitud, v.longitud, v.region, v.zona, true
FROM (
  VALUES
    ('Tumichucua',             -11.143470::numeric(9,6), -66.165020::numeric(9,6), 'Amazonía Norte', 'Distrito 6'),
    ('Alto Ivón',              -11.873030::numeric(9,6), -66.036390::numeric(9,6), 'Amazonía Norte', 'Distrito 6'),
    ('El Recreo',              -11.863490::numeric(9,6), -66.102720::numeric(9,6), 'Amazonía Norte', 'Distrito 6'),
    ('26 de Octubre',          -11.195240::numeric(9,6), -66.012940::numeric(9,6), 'Amazonía Norte', 'Distrito 6'),
    ('San Vicente',            -11.042770::numeric(9,6), -66.093970::numeric(9,6), 'Amazonía Norte', 'Distrito 6'),
    ('Santa Fe',               -11.154740::numeric(9,6), -65.854780::numeric(9,6), 'Amazonía Norte', 'Distrito 6'),
    ('Palmira de Ivón',        -11.293080::numeric(9,6), -66.158040::numeric(9,6), 'Amazonía Norte', 'Distrito 6'),
    ('Bella Flor',             -11.329840::numeric(9,6), -66.211320::numeric(9,6), 'Amazonía Norte', 'Distrito 6'),
    ('Hamburgo',               -11.291300::numeric(9,6), -66.188920::numeric(9,6), 'Amazonía Norte', 'Distrito 6'),
    ('San Juan (zona de Ivón)',-11.306730::numeric(9,6), -66.197930::numeric(9,6), 'Amazonía Norte', 'Distrito 6')
) AS v(nombre, latitud, longitud, region, zona)
WHERE NOT EXISTS (
  SELECT 1 FROM public.comunidad c WHERE c.nombre = v.nombre
);

-- Verificación rápida: lista las comunidades cargadas por esta migración.
SELECT id_comunidad, nombre, latitud, longitud, region, zona, activo
FROM public.comunidad
WHERE region = 'Amazonía Norte' AND zona = 'Distrito 6'
ORDER BY nombre;
