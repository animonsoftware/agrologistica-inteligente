-- ============================================================================
-- 13_seed_demo.sql
-- DATOS SEMILLA EXCLUSIVOS PARA ENTORNO DEMO SEPARADO (REVERSIBLE).
--
-- ADVERTENCIA DE VERACIDAD:
--   Todos los nombres, coordenadas geográficas, cantidades de carga, salarios
--   de chofer/ayudantes, precios de combustible, consumos y distancias en este
--   archivo son FICTICIOS e ilustrativos para pruebas y demostración.
--   NO representan datos reales de Riberalta ni de ninguna operación comercial.
--
-- Identificador DEMO visible y reversible:
--   - Nombres prefijados con '[DEMO] '
--   - Placas vehiculares prefijadas con 'DEMO-'
--   - Cédulas de identidad prefijadas con 'DEMO-'
-- Para eliminar exclusivamente estos registros ejecute: sql/14_limpiar_demo.sql
-- ============================================================================

BEGIN;

-- 1. Configuración de costos DEMO (con cantidad_ayudantes configurable)
INSERT INTO public.configuracion_costos (
  nombre,
  precio_diesel_litro,
  precio_gasolina_litro,
  precio_gnv_m3,
  mantenimiento_base_km,
  costo_chofer_recorrido,
  costo_ayudante_recorrido,
  cantidad_ayudantes,
  activa
)
VALUES (
  '[DEMO] Tarifa Referencial (Ficticia)',
  3.72,
  3.74,
  1.66,
  0.60,
  120.00,
  55.00,
  2,
  true
)
ON CONFLICT (nombre) DO UPDATE SET
  precio_diesel_litro = EXCLUDED.precio_diesel_litro,
  precio_gasolina_litro = EXCLUDED.precio_gasolina_litro,
  precio_gnv_m3 = EXCLUDED.precio_gnv_m3,
  mantenimiento_base_km = EXCLUDED.mantenimiento_base_km,
  costo_chofer_recorrido = EXCLUDED.costo_chofer_recorrido,
  costo_ayudante_recorrido = EXCLUDED.costo_ayudante_recorrido,
  cantidad_ayudantes = EXCLUDED.cantidad_ayudantes,
  activa = true;

-- 2. Comunidades DEMO (4 nodos: incluye caso especial de coordenadas compartidas)
--    '[DEMO] Sede Acopio Alfa' y '[DEMO] Comunidad Productora Alfa' comparten
--    exactamente latitud -11.010000 y longitud -66.070000, pero tienen IDs lógicos distintos.
INSERT INTO public.comunidad (nombre, latitud, longitud, activo)
SELECT v.nombre, v.latitud, v.longitud, true
FROM (
  VALUES
    ('[DEMO] Sede Acopio Alfa',          -11.010000::numeric(9,6), -66.070000::numeric(9,6)),
    ('[DEMO] Comunidad Productora Alfa', -11.010000::numeric(9,6), -66.070000::numeric(9,6)),
    ('[DEMO] Comunidad Beta',            -11.050000::numeric(9,6), -66.100000::numeric(9,6)),
    ('[DEMO] Comunidad Gamma',           -11.080000::numeric(9,6), -66.040000::numeric(9,6))
) AS v(nombre, latitud, longitud)
WHERE NOT EXISTS (
  SELECT 1 FROM public.comunidad c WHERE c.nombre = v.nombre
);

-- 3. Centro de acopio DEMO ubicado en '[DEMO] Sede Acopio Alfa'
INSERT INTO public.centro_acopio (nombre, direccion, id_comunidad, activo)
SELECT
  '[DEMO] Centro Acopio Central',
  'Dirección ilustrativa DEMO #100',
  c.id_comunidad,
  true
FROM public.comunidad c
WHERE c.nombre = '[DEMO] Sede Acopio Alfa'
  AND NOT EXISTS (
    SELECT 1 FROM public.centro_acopio ca WHERE ca.nombre = '[DEMO] Centro Acopio Central'
  );

-- 4. Temporada DEMO
INSERT INTO public.temporada (nombre, fecha_inicio, fecha_fin, activo)
VALUES (
  '[DEMO] Temporada Prueba 2026',
  '2026-11-01',
  '2027-03-31',
  true
)
ON CONFLICT (nombre) DO NOTHING;

-- 5. Tres vehículos DEMO heterogéneos (diésel, gasolina y gnv)
INSERT INTO public.vehiculo (
  placa, capacidad_kg, costo_por_km, estado,
  tipo_combustible, consumo_litros_100km, activo
)
VALUES
  ('DEMO-D01', 2500.00, 1.47, 'disponible', 'diesel',   18.00, true),
  ('DEMO-G02', 1500.00, 1.05, 'disponible', 'gasolina', 12.00, true),
  ('DEMO-N03', 1000.00, 0.73, 'disponible', 'gnv',      14.00, true)
ON CONFLICT (placa) DO UPDATE SET
  capacidad_kg = EXCLUDED.capacidad_kg,
  costo_por_km = EXCLUDED.costo_por_km,
  estado = 'disponible',
  tipo_combustible = EXCLUDED.tipo_combustible,
  consumo_litros_100km = EXCLUDED.consumo_litros_100km,
  activo = true;

-- Tarifas individuales por vehículo DEMO
INSERT INTO public.vehiculo_tarifa (
  id_vehiculo, combustible_por_km, mantenimiento_por_km,
  costo_chofer_recorrido, costo_ayudantes_recorrido
)
SELECT v.id_vehiculo, t.comb, t.mant, t.chofer, t.ayud
FROM (
  VALUES
    ('DEMO-D01', 0.67::numeric(8,2), 0.80::numeric(8,2), 150.00::numeric(10,2), 60.00::numeric(10,2)),
    ('DEMO-G02', 0.45::numeric(8,2), 0.60::numeric(8,2), 120.00::numeric(10,2), 55.00::numeric(10,2)),
    ('DEMO-N03', 0.23::numeric(8,2), 0.50::numeric(8,2), 100.00::numeric(10,2), 50.00::numeric(10,2))
) AS t(placa, comb, mant, chofer, ayud)
JOIN public.vehiculo v ON v.placa = t.placa
ON CONFLICT (id_vehiculo) DO UPDATE SET
  combustible_por_km = EXCLUDED.combustible_por_km,
  mantenimiento_por_km = EXCLUDED.mantenimiento_por_km,
  costo_chofer_recorrido = EXCLUDED.costo_chofer_recorrido,
  costo_ayudantes_recorrido = EXCLUDED.costo_ayudantes_recorrido;

-- 6. Productores DEMO (uno en la comunidad que comparte coordenadas con el depósito)
INSERT INTO public.productor (ci, nombre, telefono, id_comunidad, activo)
SELECT p.ci, p.nombre, p.telefono, c.id_comunidad, true
FROM (
  VALUES
    ('DEMO-CI-01', '[DEMO] Productor Alfa (Ficticio)',  '70000101', '[DEMO] Comunidad Productora Alfa'),
    ('DEMO-CI-02', '[DEMO] Productor Beta (Ficticio)',  '70000102', '[DEMO] Comunidad Beta'),
    ('DEMO-CI-03', '[DEMO] Productor Gamma (Ficticio)', '70000103', '[DEMO] Comunidad Gamma')
) AS p(ci, nombre, telefono, com_nombre)
JOIN public.comunidad c ON c.nombre = p.com_nombre
ON CONFLICT (ci) DO NOTHING;

-- 7. Matriz de distancias dirigidas completas entre las 4 comunidades DEMO (12 arcos)
--    Nota: Sede Acopio Alfa <-> Comunidad Productora Alfa usa 0.05 km simbólico
--    (mismo predio / mismas coordenadas) porque chk_distancia_comunidades exige > 0.
INSERT INTO public.distancia (id_origen, id_destino, distancia_km, tiempo_min, fuente)
SELECT o.id_comunidad, d.id_comunidad, m.km, m.mins, 'manual'
FROM (
  VALUES
    ('[DEMO] Sede Acopio Alfa',          '[DEMO] Comunidad Productora Alfa',  0.05::numeric(8,2),  1),
    ('[DEMO] Comunidad Productora Alfa', '[DEMO] Sede Acopio Alfa',           0.05::numeric(8,2),  1),
    ('[DEMO] Sede Acopio Alfa',          '[DEMO] Comunidad Beta',            12.00::numeric(8,2), 18),
    ('[DEMO] Comunidad Beta',            '[DEMO] Sede Acopio Alfa',          12.50::numeric(8,2), 19),
    ('[DEMO] Sede Acopio Alfa',          '[DEMO] Comunidad Gamma',           15.00::numeric(8,2), 22),
    ('[DEMO] Comunidad Gamma',           '[DEMO] Sede Acopio Alfa',          14.50::numeric(8,2), 21),
    ('[DEMO] Comunidad Productora Alfa', '[DEMO] Comunidad Beta',            12.00::numeric(8,2), 18),
    ('[DEMO] Comunidad Beta',            '[DEMO] Comunidad Productora Alfa', 12.50::numeric(8,2), 19),
    ('[DEMO] Comunidad Productora Alfa', '[DEMO] Comunidad Gamma',           15.00::numeric(8,2), 22),
    ('[DEMO] Comunidad Gamma',           '[DEMO] Comunidad Productora Alfa', 14.50::numeric(8,2), 21),
    ('[DEMO] Comunidad Beta',            '[DEMO] Comunidad Gamma',            9.00::numeric(8,2), 14),
    ('[DEMO] Comunidad Gamma',           '[DEMO] Comunidad Beta',             9.50::numeric(8,2), 15)
) AS m(orig, dest, km, mins)
JOIN public.comunidad o ON o.nombre = m.orig
JOIN public.comunidad d ON d.nombre = m.dest
ON CONFLICT (id_origen, id_destino) DO UPDATE SET
  distancia_km = EXCLUDED.distancia_km,
  tiempo_min = EXCLUDED.tiempo_min,
  fuente = 'manual',
  actualizado_en = now();

-- 8. Cargas pendientes DEMO verificables (400 + 900 + 800 = 2100 kg)
--    Nota: En 1 sola ruta cabe en DEMO-D01 (2500 kg) o puede dividirse entre flota menor.
INSERT INTO public.carga (
  cantidad_kg, fecha_disponible, estado, id_productor, id_temporada, id_ruta
)
SELECT c_data.kg, '2026-11-27'::date, 'pendiente', p.id_productor, t.id_temporada, NULL
FROM (
  VALUES
    ('DEMO-CI-01', 400.00::numeric(10,2)),
    ('DEMO-CI-02', 900.00::numeric(10,2)),
    ('DEMO-CI-03', 800.00::numeric(10,2))
) AS c_data(ci, kg)
JOIN public.productor p ON p.ci = c_data.ci
JOIN public.temporada t ON t.nombre = '[DEMO] Temporada Prueba 2026'
WHERE NOT EXISTS (
  SELECT 1 FROM public.carga ca
  WHERE ca.id_productor = p.id_productor
    AND ca.id_temporada = t.id_temporada
    AND ca.estado = 'pendiente'
);

COMMIT;
