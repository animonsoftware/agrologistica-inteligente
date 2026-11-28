-- ============================================================================
-- 01_crear_tablas.sql
-- AgroLogística Inteligente - Modelo Físico Base (9 tablas del dominio)
-- Orden de ejecución: 1
-- ============================================================================

-- 1. COMUNIDAD
CREATE TABLE IF NOT EXISTS public.comunidad (
  id_comunidad integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre varchar(80) NOT NULL,
  latitud numeric(9,6) NOT NULL CHECK (latitud BETWEEN -90 AND 90),
  longitud numeric(9,6) NOT NULL CHECK (longitud BETWEEN -180 AND 180)
);

-- 2. CENTRO DE ACOPIO
CREATE TABLE IF NOT EXISTS public.centro_acopio (
  id_centro integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre varchar(80) NOT NULL,
  direccion varchar(150),
  id_comunidad integer NOT NULL,
  CONSTRAINT fk_centro_comunidad
    FOREIGN KEY (id_comunidad)
    REFERENCES public.comunidad(id_comunidad)
    ON DELETE RESTRICT ON UPDATE CASCADE
);

-- 3. PRODUCTOR
CREATE TABLE IF NOT EXISTS public.productor (
  id_productor integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ci varchar(15) NOT NULL UNIQUE,
  nombre varchar(80) NOT NULL,
  telefono varchar(15),
  id_comunidad integer NOT NULL,
  CONSTRAINT fk_productor_comunidad
    FOREIGN KEY (id_comunidad)
    REFERENCES public.comunidad(id_comunidad)
    ON DELETE RESTRICT ON UPDATE CASCADE
);

-- 4. TEMPORADA
CREATE TABLE IF NOT EXISTS public.temporada (
  id_temporada integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre varchar(60) NOT NULL UNIQUE,
  fecha_inicio date NOT NULL,
  fecha_fin date NOT NULL,
  CONSTRAINT chk_temporada_fechas CHECK (fecha_fin > fecha_inicio)
);

-- 5. VEHICULO
CREATE TABLE IF NOT EXISTS public.vehiculo (
  id_vehiculo integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  placa varchar(10) NOT NULL UNIQUE,
  capacidad_kg numeric(10,2) NOT NULL CHECK (capacidad_kg > 0),
  costo_por_km numeric(8,2) NOT NULL CHECK (costo_por_km > 0),
  estado varchar(15) NOT NULL DEFAULT 'disponible',
  CONSTRAINT chk_vehiculo_estado
    CHECK (estado IN ('disponible', 'en_ruta', 'mantenimiento'))
);

-- 6. DISTANCIA (matriz dirigida: una fila por sentido)
CREATE TABLE IF NOT EXISTS public.distancia (
  id_distancia integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_origen integer NOT NULL,
  id_destino integer NOT NULL,
  distancia_km numeric(8,2) NOT NULL CHECK (distancia_km > 0),
  tiempo_min integer CHECK (tiempo_min > 0),
  CONSTRAINT fk_distancia_origen
    FOREIGN KEY (id_origen)
    REFERENCES public.comunidad(id_comunidad)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_distancia_destino
    FOREIGN KEY (id_destino)
    REFERENCES public.comunidad(id_comunidad)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT uq_distancia_sentido UNIQUE (id_origen, id_destino),
  CONSTRAINT chk_distancia_comunidades CHECK (id_origen <> id_destino)
);

-- 7. RUTA
CREATE TABLE IF NOT EXISTS public.ruta (
  id_ruta integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  fecha date NOT NULL DEFAULT CURRENT_DATE,
  distancia_total_km numeric(10,2) NOT NULL DEFAULT 0 CHECK (distancia_total_km >= 0),
  costo_total numeric(12,2) NOT NULL DEFAULT 0 CHECK (costo_total >= 0),
  estado varchar(15) NOT NULL DEFAULT 'planificada',
  id_vehiculo integer NOT NULL,
  id_centro integer NOT NULL,
  CONSTRAINT fk_ruta_vehiculo
    FOREIGN KEY (id_vehiculo)
    REFERENCES public.vehiculo(id_vehiculo)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_ruta_centro
    FOREIGN KEY (id_centro)
    REFERENCES public.centro_acopio(id_centro)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT chk_ruta_estado
    CHECK (estado IN ('planificada', 'en_curso', 'completada')),
  CONSTRAINT uq_ruta_vehiculo_fecha UNIQUE (id_vehiculo, fecha)
);

-- 8. CARGA
CREATE TABLE IF NOT EXISTS public.carga (
  id_carga integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  cantidad_kg numeric(10,2) NOT NULL CHECK (cantidad_kg > 0),
  fecha_disponible date NOT NULL DEFAULT CURRENT_DATE,
  estado varchar(15) NOT NULL DEFAULT 'pendiente',
  id_productor integer NOT NULL,
  id_temporada integer NOT NULL,
  id_ruta integer,
  CONSTRAINT fk_carga_productor
    FOREIGN KEY (id_productor)
    REFERENCES public.productor(id_productor)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_carga_temporada
    FOREIGN KEY (id_temporada)
    REFERENCES public.temporada(id_temporada)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_carga_ruta
    FOREIGN KEY (id_ruta)
    REFERENCES public.ruta(id_ruta)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT chk_carga_estado
    CHECK (estado IN ('pendiente', 'asignada', 'recogida')),
  CONSTRAINT chk_carga_ruta_estado
    CHECK (
      (estado = 'pendiente' AND id_ruta IS NULL)
      OR (estado IN ('asignada', 'recogida') AND id_ruta IS NOT NULL)
    )
);

-- 9. VISITA (resuelve N:M entre RUTA y COMUNIDAD)
CREATE TABLE IF NOT EXISTS public.visita (
  id_ruta integer NOT NULL,
  id_comunidad integer NOT NULL,
  orden integer NOT NULL CHECK (orden >= 1),
  CONSTRAINT pk_visita PRIMARY KEY (id_ruta, id_comunidad),
  CONSTRAINT fk_visita_ruta
    FOREIGN KEY (id_ruta)
    REFERENCES public.ruta(id_ruta)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_visita_comunidad
    FOREIGN KEY (id_comunidad)
    REFERENCES public.comunidad(id_comunidad)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT uq_visita_orden UNIQUE (id_ruta, orden)
);

-- Índices para filtros frecuentes por FK y estado
CREATE INDEX IF NOT EXISTS idx_productor_comunidad ON public.productor(id_comunidad);
CREATE INDEX IF NOT EXISTS idx_centro_comunidad ON public.centro_acopio(id_comunidad);
CREATE INDEX IF NOT EXISTS idx_distancia_origen ON public.distancia(id_origen);
CREATE INDEX IF NOT EXISTS idx_distancia_destino ON public.distancia(id_destino);
CREATE INDEX IF NOT EXISTS idx_ruta_vehiculo ON public.ruta(id_vehiculo);
CREATE INDEX IF NOT EXISTS idx_ruta_fecha_estado ON public.ruta(fecha, estado);
CREATE INDEX IF NOT EXISTS idx_carga_productor ON public.carga(id_productor);
CREATE INDEX IF NOT EXISTS idx_carga_temporada_estado ON public.carga(id_temporada, estado);
CREATE INDEX IF NOT EXISTS idx_carga_ruta ON public.carga(id_ruta);
CREATE INDEX IF NOT EXISTS idx_visita_comunidad ON public.visita(id_comunidad);
