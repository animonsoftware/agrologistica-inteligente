# Reglas de optimización (CVRP)

El problema es un Vehicle Routing Problem con capacidades (CVRP): recoger almendra en comunidades y llevarla al centro de acopio con una flota limitada. **Toda regla es obligatoria.**

---

## Prohibiciones absolutas

- **No afirmar optimalidad sin prueba del solver.** Toda afirmación de "ruta óptima" debe ir acompañada de la métrica calculada (distancia total, costo total) y del algoritmo usado. Si se usa una heurística o metaheurística, se dice explícitamente: "solución heurística", "mejor solución encontrada en N iteraciones", etc.
- **No llamar distancia euclidiana "distancia vial".** La distancia euclídea (plano) o geodésica (Haversine/Vincenty) es una cota inferior; la distancia vial real proviene de la tabla `distancia` o de un proveedor de enrutamiento documentado. Mezclarlas sin conversión explícita es un error.
- **No ejecutar el solver en el navegador** con datos de todos los productores; viola privacidad y degrada rendimiento.
- **No inventar librerías de optimización**: verificar `package.json` antes de proponer una; si se añade, documentar por qué y cómo se ejecuta.

---

## Datos del modelo

| Elemento | Fuente en BD |
|---|---|
| Depósito | `centro_acopio` (ligado a una `comunidad`) |
| Clientes | `comunidad` con `carga.estado = 'pendiente'` en la `temporada` vigente |
| Demanda | `carga.cantidad_kg` |
| Flota | `vehiculo.capacidad_kg`, `vehiculo.costo_por_km`, `vehiculo.estado = 'disponible'` |
| Arcos | `distancia(id_origen, id_destino, distancia_km, tiempo_min)` — matriz **dirigida**, no simétrica |

---

## Restricciones del modelo (duras)

1. Capacidad por vehículo: `Σ cantidad_kg por ruta ≤ vehiculo.capacidad_kg`.
2. Un viaje por vehículo y fecha: `UNIQUE (id_vehiculo, fecha)`.
3. Cada comunidad visitada a lo sumo una vez por ruta.
4. Orden de visita consecutivo desde 1, sin huecos ni duplicados.
5. Coherencia `carga.estado` ↔ `id_ruta`: al persistir, `carga.estado` pasa a `asignada`.
6. Arcos existentes: si falta un arco necesario, error explícito; **nunca** distancia 0 implícita.

---

## Arquitectura del solver

- El solver vive en `lib/optimizer/` como módulo puro y determinista (sin acceso a Supabase ni a React).
- Entradas: DTOs serializables (ids, demandas, capacidades, matriz de distancias). Ver formato en la sección siguiente.
- Salidas: plan de rutas con métricas calculadas. Ver formato en la sección siguiente.
- El solver **no** consulta ni escribe en la base de datos; recibe un snapshot consistente. La persistencia la gestiona la capa de aplicación.
- Mantener determinismo (semilla fija para algoritmos estocásticos) para reproducir y auditar un plan.

### DTO de entrada (TypeScript, tipado estricto + Zod)

```typescript
// Validado con Zod antes de pasarse al solver
interface EntradaSolver {
  fecha: string;                       // ISO 8601
  deposito: { id: number; nombre: string };
  comunidades: Array<{
    id: number;
    nombre: string;
    demanda_kg: number;                // suma de cargas pendientes
  }>;
  vehiculos: Array<{
    id: number;
    placa: string;
    capacidad_kg: number;
    costo_por_km: number;
  }>;
  distancias: Array<{
    id_origen: number;
    id_destino: number;
    distancia_km: number;
    tiempo_min: number;
  }>;
}
```

### DTO de salida

```typescript
interface SalidaSolver {
  factible: boolean;
  algoritmo: string;                   // ej. "Clarke-Wright savings heurístico"
  es_optima: false | "probada";        // false por defecto en heurísticas
  rutas: Array<{
    id_vehiculo: number;
    id_centro: number;
    fecha: string;
    secuencia: number[];               // ids de comunidad en orden de visita
    distancia_total_km: number;
    costo_total: number;
    cargas_asignadas: number[];        // ids de carga
  }>;
  no_asignadas: Array<{
    id_comunidad: number;
    motivo: string;                    // ej. "capacidad insuficiente"
  }>;
}
```

---

## Persistencia de un plan

1. Leer snapshot: cargas `pendientes`, vehículos `disponibles`, distancias y centro de acopio de la temporada.
2. Resolver en memoria y validar el plan (ver validaciones obligatorias).
3. Persistir en **una sola transacción / RPC**: crear `ruta`, insertar `visita` con `orden` consecutivo, marcar `carga.estado = 'asignada'` con su `id_ruta`.
4. Recalcular `distancia_total_km` y `costo_total` y guardarlos en `ruta`.
5. Si el plan reemplaza uno existente: no sobrescribir rutas `en_curso` o `completadas`; definir la regla de negocio antes de implementarla.

---

## Validaciones obligatorias antes de guardar

- `Σ cantidad_kg por ruta ≤ capacidad_kg` del vehículo.
- Toda carga `pendiente` queda asignada o se reporta en `no_asignadas` con motivo.
- No hay dos visitas con el mismo `orden` en una ruta ni duplicados de comunidad.
- La matriz cubre todos los pares necesarios; arco faltante → error explícito, nunca distancia 0.
- Los ids referencian filas existentes; el vehículo está disponible en la fecha.
- `distancia_total_km` y `costo_total` almacenados coinciden con el recálculo desde la secuencia.

---

## Pruebas obligatorias del solver

| Caso | Resultado esperado |
|---|---|
| Sin cargas pendientes | `factible: false`, mensaje claro, 0 rutas |
| Una sola comunidad | 1 ruta válida con 1 visita |
| Capacidad insuficiente | Comunidades no atendidas en `no_asignadas` con motivo |
| Flota vacía | `factible: false`, mensaje claro |
| Matriz de distancias incompleta | Error explícito indicando el arco faltante |
| Plan persistido | `distancia_total_km` recalculado == valor en BD |
| Rutas `en_curso` o `completadas` | No sobrescritas; error o aviso explícito |

---

## Checklist antes de entregar

- [ ] DTO de entrada validado con Zod antes de llamar al solver.
- [ ] Solver puro: sin imports de Supabase, React ni variables de entorno.
- [ ] Semilla documentada si el algoritmo es estocástico.
- [ ] Todos los casos límite de la tabla de pruebas ejecutados y documentados.
- [ ] `distancia_total_km` y `costo_total` verificados contra la BD tras persistir.
- [ ] No se afirma optimalidad sin evidencia; se indica el algoritmo y si es heurístico.
- [ ] No se usa "distancia euclidiana" como sinónimo de "distancia vial".
- [ ] `npm run test` pasa en verde (17+ tests).

---

## Framework de pruebas

**Vitest** está configurado (`vitest.config.ts`). Scripts disponibles:

| Comando | Uso |
|---|---|
| `npm run test` | Ejecutar todos los tests una vez (CI / antes de entregar) |
| `npm run test:watch` | Modo watch durante desarrollo del solver |
| `npm run test:coverage` | Informe de cobertura en `coverage/` |

Las pruebas del solver van en `tests/optimizer/`. El agente QA debe ejecutar `npm run test` y reportar la salida completa incluyendo número de tests y duración.
