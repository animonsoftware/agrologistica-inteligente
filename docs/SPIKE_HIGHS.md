# Spike técnico HiGHS — Informe de compatibilidad

> Generado automáticamente tras la ejecución de `tests/optimizer/highs_spike.test.ts`  
> Fecha: 2026-11-27 · Proyecto: AgroLogística Inteligente

---

## Resumen ejecutivo

| Criterio | Resultado |
|---|---|
| Paquete npm | `highs@1.x` (WASM) ✅ |
| Inicialización async | ✅ ~46 ms |
| LP trivial | ✅ exacto |
| MILP (variable binaria) | ✅ exacto |
| CVRP mini (3 comunidades, 2 vehículos) | ✅ Optimal, obj=6, 51 ms |
| Límite de tiempo (`time_limit`) | ✅ respetado |
| Node.js v20 / Vitest | ✅ sin configuración adicional |
| **Recomendación** | **✅ Proceder con MILP completo** |

---

## 1. Paquete y archivos

```
node_modules/highs/
  build/
    highs.js     168 538 B   (CJS loader)
    highs.mjs    168 194 B   (ESM loader)
    highs.wasm 3 985 864 B   (~3.9 MB)
  types.d.ts     130 736 B
  package.json
  LICENSE
  README.md
```

**Tamaño del WASM:** 3.9 MB.  
Vercel serverless functions (Node.js runtime) admiten WASM de cualquier tamaño.  
Vercel **Edge Runtime** no admite WASM > 1 MB, por lo que cualquier ruta que use HiGHS **debe declarar `export const runtime = "nodejs"`**. Nota: la ruta `/api/optimizar` se retiró al pasar la planificación al productor; este spike queda como referencia del módulo MILP, que hoy se usa solo en análisis y pruebas.

---

## 2. Compatibilidad por entorno

| Entorno | Compatible | Notas |
|---|---|---|
| Node.js ≥ 18 | ✅ | WASM nativo; sin flags adicionales |
| Vitest (Node.js) | ✅ | 5/5 tests passing |
| Next.js App Router – Server Component | ✅ | Solo en server; nunca en `"use client"` |
| Next.js Route Handler (`/api`) | ✅ | Requiere `runtime = "nodejs"` |
| Vercel Serverless (Node.js) | ✅ | WASM < 50 MB; bien documentado |
| Vercel **Edge** Runtime | ❌ | WASM > 1 MB bloqueado |
| Browser / `"use client"` | ❌ | Nunca importar `highs` en componentes cliente |
| `next.config.ts` asyncWebAssembly | No requerido | El loader CJS/MJS maneja WASM internamente |

---

## 3. Resultados del spike

### 3.1 Inicialización

```
await HiGHS({ output_flag: false })  → OK en 46 ms
```

### 3.2 LP trivial — Minimize x s.t. x ≥ 3

```
Status: Optimal
ObjectiveValue: 3.0
x = 3.0
```

### 3.3 MILP binario — Maximize x1+x2 s.t. x1+x2 ≤ 1, xi ∈ {0,1}

```
Status: Optimal
ObjectiveValue: -1.0  (minimize -x1-x2)
x1+x2 = 1.0  ✓
```

### 3.4 CVRP mini — 3 comunidades, 2 vehículos, capacidad 10 c/u, demandas 5 c/u

| Métrica | Valor |
|---|---|
| Status | **Optimal** |
| Valor objetivo | **6** (verificado a mano) |
| Tiempo de resolución | **51 ms** |
| Formulación | MILP con MTZ, vars binarias x[i][j][k] |

Solución esperada verificada a mano:
- Vehículo 0: depot → C1 → C2 → depot → costo = 1+2+1 = 4
- Vehículo 1: depot → C3 → depot → costo = 1+1 = 2
- **Total = 6** ✅

### 3.5 Límite de tiempo

```typescript
highs.solve(lp, { time_limit: 0.001 })  → no cuelga, retorna string status
```

---

## 4. API surface utilizada

```typescript
// Inicializar
const highs = await HiGHS({ output_flag: false, time_limit: 60 });

// Resolver con formato LP (string)
const resultado = highs.solve(lpString, {});

// Propiedades del resultado
resultado.Status          // "Optimal" | "Infeasible" | "Unbounded" | "Not Set" | ...
resultado.ObjectiveValue  // number
resultado.Columns         // Record<varName, { Primal: number, Dual: number }>
resultado.Rows            // Record<constraintName, { Primal: number, Dual: number }>
resultado.Info            // { MipNodeCount, MipDualBound, ... }
```

**Estados HiGHS relevantes:**

| HiGHS Status | Mapeo interno |
|---|---|
| `"Optimal"` | `OPTIMAL` |
| `"Infeasible"` | `INFEASIBLE` |
| `"Time Limit"` (con solución) | `FEASIBLE` |
| `"Time Limit"` (sin solución) | `TIME_LIMIT_NO_SOLUTION` |
| `"Unbounded"` | `ERROR` |
| Excepción lanzada | `ERROR` |

---

## 5. Configuración de Next.js

**No se requiere modificar `next.config.ts`.**

Con `cacheComponents: true` en Next.js 16, los Route Handlers usan el runtime Node.js por defecto y no permiten exportar `export const runtime = "nodejs"` explícitamente. Basta con no usar Edge Runtime.

---

## 6. Restricciones de producción

- **`time_limit`**: establecer en 55 s (5 s de margen antes del timeout de Vercel).
- **Instancias grandes** (> 20 nodos, > 10 vehículos): el MILP puede ser lento. Se recomienda heurística de referencia siempre disponible como fallback.
- **Memoria**: el WASM carga ~20 MB en RAM; Vercel serverless tiene 1-3 GB según plan.
- **Cold start**: la primera ejecución tarda ~200 ms extra (carga del WASM); aceptable.

---

## 7. Decisión

> **✅ PROCEDER con la implementación del solver MILP completo.**

El paquete `highs` es compatible, rápido (< 100 ms para instancias pequeñas), no requiere cambios de configuración y el status `Optimal` es prueba formal de optimalidad global. Se implementará en `lib/optimizer/milp.ts` manteniendo el heurístico Clarke-Wright + 2-opt como baseline etiquetado.
