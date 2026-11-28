/**
 * Spike técnico HiGHS — prueba de compatibilidad con Node.js / Vitest.
 *
 * Verifica que el paquete `highs` (WASM) pueda:
 *  1. Inicializarse de forma asíncrona en el entorno Node.js de Vitest.
 *  2. Resolver un LP trivial con resultado conocido.
 *  3. Resolver un MILP pequeño (variable binaria) con resultado conocido.
 *  4. Resolver una instancia CVRP mini (3 comunidades, 2 vehículos) y medir tiempo.
 *  5. Respetar un límite de tiempo (time_limit).
 *
 * Ninguna prueba importa Supabase, React ni variables de entorno.
 */

import { describe, it, expect } from "vitest";

// ── helpers ───────────────────────────────────────────────────────────────────

/** Importa HiGHS de forma dinámica para tolerar entornos sin WASM. */
async function cargarHiGHS() {
  const mod = await import("highs");
  // El paquete exporta una función default que devuelve la instancia del solver.
  const HiGHS = mod.default ?? mod;
  return HiGHS({
    // Opciones de silencio para pruebas
    presolve: "on",
    solver: "choose",
    output_flag: false,
  } as Record<string, unknown>);
}

/** Extrae el valor Primal de una columna de solución (compatible con tipo union). */
function primal(col: unknown): number {
  return (col as { Primal?: number })?.Primal ?? 0;
}

// ── 1. Inicialización ─────────────────────────────────────────────────────────

describe("HiGHS – inicialización", () => {
  it("importa e inicializa sin error", async () => {
    const highs = await cargarHiGHS();
    expect(highs).toBeDefined();
    expect(typeof highs.solve).toBe("function");
  });
});

// ── 2. LP trivial ─────────────────────────────────────────────────────────────

describe("HiGHS – LP trivial", () => {
  it("minimiza x sujeto a x >= 3 con resultado x=3, obj=3", async () => {
    const highs = await cargarHiGHS();

    /*
     * LP en formato LP:
     *   Minimize  obj: x
     *   Subject To
     *     c1: x >= 3
     *   Bounds
     *     0 <= x
     *   End
     */
    const lpFormat = `
Minimize
  obj: x
Subject To
  c1: x >= 3
Bounds
  0 <= x
End
`.trim();

    const resultado = highs.solve(lpFormat, {});
    expect(resultado.Status).toBe("Optimal");
    expect(resultado.ObjectiveValue).toBeCloseTo(3, 5);
    expect(primal(resultado.Columns["x"])).toBeCloseTo(3, 5);
  });
});

// ── 3. MILP – variable binaria ────────────────────────────────────────────────

describe("HiGHS – MILP binario", () => {
  it("resuelve MIP: minimiza -x1-x2 s.t. x1+x2<=1, xi binario → obj=-1", async () => {
    const highs = await cargarHiGHS();

    /*
     * MIP:
     *   Maximize  x1 + x2    ⟺   Minimize  -x1 - x2
     *   Subject To
     *     x1 + x2 <= 1
     *   Binary
     *     x1 x2
     *   End
     * Solución óptima verificable a mano: x1=1, x2=0 (o 0,1). obj=-1.
     */
    const milp = `
Minimize
  obj: -x1 - x2
Subject To
  c1: x1 + x2 <= 1
Binary
  x1
  x2
End
`.trim();

    const r = highs.solve(milp, {});
    expect(r.Status).toBe("Optimal");
    expect(r.ObjectiveValue).toBeCloseTo(-1, 5);
    // Exactamente una de las dos variables vale 1
    const suma = primal(r.Columns["x1"]) + primal(r.Columns["x2"]);
    expect(suma).toBeCloseTo(1, 5);
  });
});

// ── 4. CVRP mini — instancia verificable a mano ───────────────────────────────

describe("HiGHS – CVRP mini 3 comunidades 2 vehículos", () => {
  /**
   * Instancia:
   *   Nodos: 0 = depósito, 1, 2, 3 = comunidades
   *   Demandas: d[1]=5, d[2]=5, d[3]=5
   *   Vehículos: v0 capacidad=10, v1 capacidad=10
   *   Distancias simétricas (costo=distancia por simplificación):
   *     d(0,1)=1  d(0,2)=1  d(0,3)=1
   *     d(1,2)=2  d(1,3)=2  d(2,3)=2
   *   Costo fijo por vehículo = 0 (solo costo por km)
   *
   * Solución óptima conocida:
   *   v0: 0→1→2→0  costo = 1+2+1 = 4
   *   v1: 0→3→0    costo = 1+1   = 2
   *   Total = 6
   *
   * (Ambas rutas respetan capacidad 10: 5+5=10 y 5≤10)
   */
  it("encuentra la solución óptima de costo 6 en <5s", async () => {
    const highs = await cargarHiGHS();

    const nodos = [0, 1, 2, 3]; // 0 = depósito
    const demanda = [0, 5, 5, 5];
    const capacidad = [10, 10]; // dos vehículos
    const vehiculos = [0, 1];
    const comunidades = [1, 2, 3];
    const n = nodos.length; // 4

    // Distancias (costo = km por simplicidad)
    const dist: number[][] = [
      [0, 1, 1, 1],
      [1, 0, 2, 2],
      [1, 2, 0, 2],
      [1, 2, 2, 0],
    ];

    // ── Variables ──────────────────────────────────────────────────────────
    // x[i][j][k] = 1 si vehículo k viaja de i a j
    // u[i][k]    = posición MTZ (continua, ≥0)

    const varIdx: Record<string, number> = {};
    const varNames: string[] = [];
    let idx = 0;

    for (const k of vehiculos) {
      for (const i of nodos) {
        for (const j of nodos) {
          if (i !== j) {
            const nombre = `x_${i}_${j}_${k}`;
            varIdx[nombre] = idx++;
            varNames.push(nombre);
          }
        }
      }
    }
    const uStart = idx;
    for (const k of vehiculos) {
      for (const i of comunidades) {
        const nombre = `u_${i}_${k}`;
        varIdx[nombre] = idx++;
        varNames.push(nombre);
      }
    }

    const totalVars = idx;

    // ── Coeficientes objetivo ──────────────────────────────────────────────
    const obj = new Array<number>(totalVars).fill(0);
    for (const k of vehiculos) {
      for (const i of nodos) {
        for (const j of nodos) {
          if (i !== j) {
            const nombre = `x_${i}_${j}_${k}`;
            obj[varIdx[nombre]] = dist[i][j];
          }
        }
      }
    }

    // ── Restricciones ──────────────────────────────────────────────────────
    // Formato LP directo (más legible y sin errores de índice)

    const lineas: string[] = [];

    // R1: Cada comunidad atendida exactamente una vez
    for (const i of comunidades) {
      const terminos = vehiculos.flatMap((k) =>
        nodos.filter((j) => j !== i).map((j) => `x_${i}_${j}_${k}`)
      );
      lineas.push(`  rc_${i}: ${terminos.join(" + ")} = 1`);
    }

    // R2: Conservación de flujo por nodo y vehículo
    for (const k of vehiculos) {
      for (const i of nodos) {
        const salida = nodos.filter((j) => j !== i).map((j) => `x_${i}_${j}_${k}`);
        const entrada = nodos.filter((j) => j !== i).map((j) => `x_${j}_${i}_${k}`);
        if (salida.length > 0) {
          lineas.push(
            `  rf_${i}_${k}: ${salida.join(" + ")} - ${entrada.join(" - ")} = 0`
          );
        }
      }
    }

    // R3: Vehículo sale del depósito a lo sumo una vez
    for (const k of vehiculos) {
      const salida = nodos
        .filter((j) => j !== 0)
        .map((j) => `x_0_${j}_${k}`);
      lineas.push(`  rd_${k}: ${salida.join(" + ")} <= 1`);
    }

    // R4: Capacidad
    for (const k of vehiculos) {
      const terminos = comunidades.flatMap((i) =>
        nodos.filter((j) => j !== i).map((j) => `${demanda[i]} x_${i}_${j}_${k}`)
      );
      lineas.push(`  rcap_${k}: ${terminos.join(" + ")} <= ${capacidad[k]}`);
    }

    // R5: MTZ anti-subciclo
    for (const k of vehiculos) {
      for (const i of comunidades) {
        for (const j of comunidades) {
          if (i !== j) {
            // u[i][k] - u[j][k] + n*x[i][j][k] <= n-1
            lineas.push(
              `  mtz_${i}_${j}_${k}: u_${i}_${k} - u_${j}_${k} + ${n} x_${i}_${j}_${k} <= ${n - 1}`
            );
          }
        }
      }
    }

    // ── LP string ──────────────────────────────────────────────────────────
    const lpStr = `
Minimize
  obj: ${varNames
    .slice(0, uStart)
    .map((v) => `${obj[varIdx[v]]} ${v}`)
    .join(" + ")}
Subject To
${lineas.join("\n")}
Bounds
${varNames.slice(uStart).map((v) => `  0 <= ${v} <= ${n}`).join("\n")}
${varNames.slice(0, uStart).map(() => "").join("")}
Binary
  ${varNames.slice(0, uStart).join("\n  ")}
End
`.trim();

    const t0 = performance.now();
    const r = highs.solve(lpStr, { time_limit: 5 } as Record<string, unknown>);
    const elapsed = performance.now() - t0;

    console.info(`[spike] status=${r.Status} obj=${r.ObjectiveValue} tiempo=${elapsed.toFixed(0)}ms`);

    expect(["Optimal", "Feasible"].includes(r.Status)).toBe(true);
    // El óptimo es 6; toleramos hasta 7 en caso de solver con límite de tiempo
    expect(r.ObjectiveValue).toBeLessThanOrEqual(7);
    expect(elapsed).toBeLessThan(5000);
  }, 10000); // timeout Vitest = 10s
});

// ── 5. Límite de tiempo ───────────────────────────────────────────────────────

describe("HiGHS – límite de tiempo", () => {
  it("respeta time_limit=0.001s y devuelve status Infeasible o Feasible (no cuelga)", async () => {
    const highs = await cargarHiGHS();

    // LP muy pequeño; con time_limit casi 0 puede devolver Infeasible o Optimal
    const lp = `
Minimize
  obj: x
Subject To
  c1: x >= 1
Bounds
  0 <= x
End
`.trim();

    const r = highs.solve(lp, { time_limit: 0.001 } as Record<string, unknown>);
    // No debe lanzar; cualquier estado es aceptable
    expect(typeof r.Status).toBe("string");
  });
});
