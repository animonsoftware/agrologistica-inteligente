# Reglas de base de datos

PostgreSQL en Supabase. El esquema vivo está en `sql/`; `docs/` describe el modelo conceptual, lógico y el mapeo CVRP. **Toda regla es obligatoria.**

---

## Esquema

### Tablas del dominio (9)
`comunidad`, `temporada`, `vehiculo`, `centro_acopio`, `productor`, `distancia`, `ruta`, `visita`, `carga`.  
Más `public.perfiles` para autenticación/roles.

### Convenciones
- Identificadores en `snake_case`; tablas en singular; claves primarias `id_<entidad>` (excepto `id_centro`, `id_distancia`).
- Enums como `varchar` + `CHECK (...)` con valores en español:
  - `vehiculo.estado`: `disponible | en_ruta | mantenimiento`
  - `ruta.estado`: `planificada | en_curso | completada`
  - `carga.estado`: `pendiente | asignada | recogida`
  - `perfiles.rol`: `administrador | usuario`
- Claves del dominio: `INT GENERATED ALWAYS AS IDENTITY`; referencias a `auth.users`: `UUID`.
- Foreign keys: `ON DELETE RESTRICT` por defecto; `ON DELETE CASCADE` solo donde la semántica lo justifique (ej. `visita` → `ruta`).
- Respetar los `CHECK` existentes: coordenadas válidas, fechas coherentes, distancias positivas, unicidad de placa/CI/temporada.
- Restricciones de unicidad: `UNIQUE (id_origen, id_destino)`, `UNIQUE (id_vehiculo, fecha)`, `UNIQUE (id_ruta, orden)`.
- La coherencia `carga.estado` ↔ `carga.id_ruta` se mantiene en transacción, no solo en validación.
- `distancia` es **dirigida**: una fila por sentido. No asumir simetría.

---

## Migraciones versionadas

- Scripts numerados y ejecutables desde el SQL Editor: `01_crear_tablas.sql`, `02_datos_ejemplo.sql`, `03_pruebas.sql`, `04_perfiles_autenticacion.sql`.
- **Todo cambio** de esquema, políticas, índices, triggers o datos de ejemplo se entrega como script SQL versionado; nunca como cambio manual sin registro.
- Preferir migraciones idempotentes: `CREATE TABLE IF NOT EXISTS`, `CREATE OR REPLACE`, `DROP POLICY IF EXISTS`, `ON CONFLICT`.
- `01_crear_tablas.sql` debe terminar con "Success. No rows returned".
- `03_pruebas.sql` incluye conteos esperados y pruebas negativas que **deben fallar**; no eliminar esas comprobaciones.
- La migración de perfiles (`04`) **solo** crea `perfiles`, su trigger y sus políticas; no modifica las nueve tablas del dominio.

---

## Seguridad de datos

- `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` en toda tabla nueva. Sin política, la API pública no devuelve filas.
- Diseñar políticas por operación (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) y por rol usando `auth.uid()` y `public.es_administrador()`.
- Las funciones `SECURITY DEFINER` fijan `search_path = public` y se conceden solo a los roles necesarios.
- `REVOKE UPDATE (rol) ON public.perfiles FROM authenticated` debe estar en el script de perfiles.
- No desactivar RLS para "arreglar" una consulta; corregir la política.

---

## Consultas y rendimiento

- Seleccionar solo columnas necesarias; evitar `select('*')` en listados.
- Filtrar en SQL (`.eq`, `.in`, `.gte`, `.order`, `.limit`) en lugar de traer todo y filtrar en JS.
- Evitar N+1: agrupar con `IN` o vistas/joins controlados.
- Crear índices para filtros frecuentes por `id_ruta`, `id_comunidad`, `id_origen`, `id_destino`, `fecha`, `estado`; documentarlos en el script.
- Usar `maybeSingle()` cuando un registro puede no existir; manejar `error` y `data === null` explícitamente.
- Cálculos de peso y costo usan `NUMERIC`; convertir a `number` JS solo en la capa de presentación.
- Escrituras relacionadas (ruta + visitas + cambiar cargas a `asignada`) se agrupan en transacción o RPC.

---

## Validación de entrada

- Antes de cualquier inserción o actualización desde la aplicación, los datos deben pasar un schema **Zod** en servidor.
- El schema Zod refleja las restricciones SQL (rangos, enums, longitudes) para detectar errores antes de llegar a la BD.
- Si la BD rechaza una inserción, el error se traduce a mensaje en español sin exponer detalles de Postgres.

---

## Checklist obligatorio antes de terminar

- [ ] RLS habilitado y políticas probadas con usuario anónimo, `usuario` y `administrador`.
- [ ] Script SQL ejecutable desde cero y desde estado parcial.
- [ ] Restricciones, unicidades y foreign keys preservadas.
- [ ] `03_pruebas.sql` ejecutado y pruebas negativas verificadas.
- [ ] Sin datos personales reales en datos de ejemplo ni en logs.
- [ ] Entrada validada con Zod antes de llegar a Supabase.
- [ ] `npm run test` pasa en verde (helpers de consulta tipados tienen tests en `lib/`).

> [!NOTE]
> **Vitest** está configurado. Los helpers de consulta de Supabase se prueban con mocks del cliente; el SQL real se valida con `sql/03_pruebas.sql` en el SQL Editor (entorno externo).
