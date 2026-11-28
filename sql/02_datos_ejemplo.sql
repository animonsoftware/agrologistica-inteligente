-- ============================================================================
-- 02_datos_ejemplo.sql
-- Datos FICTICIOS de prueba para desarrollo local/académico.
-- No contiene datos personales reales ni credenciales.
-- Orden de ejecución: 2
-- ============================================================================

INSERT INTO public.comunidad (nombre, latitud, longitud)
VALUES
  ('Localidad Central (Ejemplo)', -11.006500, -66.073100),
  ('Comunidad Norte A (Ejemplo)', -11.045000, -66.112000),
  ('Comunidad Sur B (Ejemplo)',   -11.082000, -66.048000),
  ('Comunidad Este C (Ejemplo)',  -11.021000, -65.995000)
ON CONFLICT DO NOTHING;

INSERT INTO public.centro_acopio (nombre, direccion, id_comunidad)
SELECT 'Centro Acopio Principal (Ejemplo)', 'Av. Principal s/n (Ejemplo)', c.id_comunidad
FROM public.comunidad c
WHERE c.nombre = 'Localidad Central (Ejemplo)'
  AND NOT EXISTS (
    SELECT 1 FROM public.centro_acopio ca WHERE ca.nombre = 'Centro Acopio Principal (Ejemplo)'
  );

INSERT INTO public.temporada (nombre, fecha_inicio, fecha_fin)
VALUES
  ('Zafra 2026-2027 (Ejemplo)', '2026-11-01', '2027-03-31')
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO public.vehiculo (placa, capacidad_kg, costo_por_km, estado)
VALUES
  ('0001-EJ', 3000.00, 6.00, 'disponible'),
  ('0002-EJ', 2000.00, 4.50, 'disponible')
ON CONFLICT (placa) DO NOTHING;

INSERT INTO public.productor (ci, nombre, telefono, id_comunidad)
SELECT '9000001-EJ', 'Productor Ejemplo 1', '70000001', c.id_comunidad
FROM public.comunidad c WHERE c.nombre = 'Comunidad Norte A (Ejemplo)'
ON CONFLICT (ci) DO NOTHING;

INSERT INTO public.productor (ci, nombre, telefono, id_comunidad)
SELECT '9000002-EJ', 'Productor Ejemplo 2', '70000002', c.id_comunidad
FROM public.comunidad c WHERE c.nombre = 'Comunidad Sur B (Ejemplo)'
ON CONFLICT (ci) DO NOTHING;

INSERT INTO public.productor (ci, nombre, telefono, id_comunidad)
SELECT '9000003-EJ', 'Productor Ejemplo 3', '70000003', c.id_comunidad
FROM public.comunidad c WHERE c.nombre = 'Localidad Central (Ejemplo)'
ON CONFLICT (ci) DO NOTHING;

-- Matriz dirigida de distancias ficticias entre las 4 comunidades
INSERT INTO public.distancia (id_origen, id_destino, distancia_km, tiempo_min)
SELECT o.id_comunidad, d.id_comunidad, v.km, v.min
FROM (
  VALUES
    ('Localidad Central (Ejemplo)', 'Comunidad Norte A (Ejemplo)', 12.50, 25),
    ('Comunidad Norte A (Ejemplo)', 'Localidad Central (Ejemplo)', 12.80, 26),
    ('Localidad Central (Ejemplo)', 'Comunidad Sur B (Ejemplo)',   15.20, 30),
    ('Comunidad Sur B (Ejemplo)',   'Localidad Central (Ejemplo)', 15.20, 30),
    ('Localidad Central (Ejemplo)', 'Comunidad Este C (Ejemplo)',  18.00, 35),
    ('Comunidad Este C (Ejemplo)',  'Localidad Central (Ejemplo)', 18.40, 36),
    ('Comunidad Norte A (Ejemplo)', 'Comunidad Sur B (Ejemplo)',   14.00, 28),
    ('Comunidad Sur B (Ejemplo)',   'Comunidad Norte A (Ejemplo)', 14.00, 28),
    ('Comunidad Norte A (Ejemplo)', 'Comunidad Este C (Ejemplo)',  21.00, 40),
    ('Comunidad Este C (Ejemplo)',  'Comunidad Norte A (Ejemplo)', 21.00, 40),
    ('Comunidad Sur B (Ejemplo)',   'Comunidad Este C (Ejemplo)',  11.50, 22),
    ('Comunidad Este C (Ejemplo)',  'Comunidad Sur B (Ejemplo)',   11.50, 22)
) AS v(orig, dest, km, min)
JOIN public.comunidad o ON o.nombre = v.orig
JOIN public.comunidad d ON d.nombre = v.dest
ON CONFLICT (id_origen, id_destino) DO NOTHING;

-- Cargas pendientes ficticias (incluye productor en la misma comunidad que el centro)
INSERT INTO public.carga (cantidad_kg, fecha_disponible, estado, id_productor, id_temporada)
SELECT 850.00, '2026-11-20', 'pendiente', p.id_productor, t.id_temporada
FROM public.productor p, public.temporada t
WHERE p.ci = '9000001-EJ' AND t.nombre = 'Zafra 2026-2027 (Ejemplo)'
  AND NOT EXISTS (SELECT 1 FROM public.carga c WHERE c.id_productor = p.id_productor);

INSERT INTO public.carga (cantidad_kg, fecha_disponible, estado, id_productor, id_temporada)
SELECT 600.00, '2026-11-20', 'pendiente', p.id_productor, t.id_temporada
FROM public.productor p, public.temporada t
WHERE p.ci = '9000002-EJ' AND t.nombre = 'Zafra 2026-2027 (Ejemplo)'
  AND NOT EXISTS (SELECT 1 FROM public.carga c WHERE c.id_productor = p.id_productor);

INSERT INTO public.carga (cantidad_kg, fecha_disponible, estado, id_productor, id_temporada)
SELECT 400.00, '2026-11-20', 'pendiente', p.id_productor, t.id_temporada
FROM public.productor p, public.temporada t
WHERE p.ci = '9000003-EJ' AND t.nombre = 'Zafra 2026-2027 (Ejemplo)'
  AND NOT EXISTS (SELECT 1 FROM public.carga c WHERE c.id_productor = p.id_productor);
