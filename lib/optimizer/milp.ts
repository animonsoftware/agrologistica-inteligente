/**
 * lib/optimizer/milp.ts
 *
 * Solver MILP heterogéneo para CVRP usando HiGHS (WASM).
 *
 * Formulación MTZ dirigida:
 *
 *   Variables binarias:
 *     x[i][j][k] ∈ {0,1}  — vehículo k viaja por arco (i→j)
 *     y[k]       ∈ {0,1}  — vehículo k es utilizado  (= ∑_j x[depot][j][k])
 *   Variables continuas:
 *     u[i][k] ∈ [1, N]   — posición MTZ del nodo i para vehículo k (N = #comunidades)
 *
 *   Restricciones:
 *     R1  Cada comunidad atendida exactamente una vez
 *     R2  Conservación de flujo (salida = entrada por nodo y vehículo)
 *     R3  Vehículo k sale del depósito a lo sumo una vez (y[k])
 *     R4  Capacidad por vehículo
 *     R5  MTZ anti-subciclo entre comunidades
 *
 *   Objetivo:
 *     Minimizar costos variables km (combustible + mantenimiento) por arco
 *     + costos fijos por vehículo utilizado (chofer + ayudantes × pago).
 *
 * Estados devueltos:
 *   "OPTIMAL"    — HiGHS reporta Optimal con gap cerrado → es_optima: "probada"
 *   "FEASIBLE"   — solución incumbente sin cierre de gap → es_optima: false
 *   "INFEASIBLE" — no existe asignación factible → es_optima: false
 *   "TIME_LIMIT" — tiempo agotado sin solución incumbente → es_optima: false
 *   "ERROR"      — excepción o estado desconocido → es_optima: false
 *
 * IMPORTANTE: módulo PURO. Sin imports de Supabase, React ni variables de entorno.
 */

import type {
  ComunidadSolver,
  DepositoSolver,
  DistanciaSolver,
  RutaGenerada,
  SalidaSolver,
  VehiculoSolver,
} from "@/lib/validations/optimizer";
import {
  costoCombustiblePorKm,
  desgloseAyudantesRecorrido,
  redondear2,
  type ConfigAyudantes,
  type ConfigCombustible,
  type ModeloCombustible,
} from "@/lib/optimizer/costos";

// ── Tipos expuestos ───────────────────────────────────────────────────────────

export type EstadoMILP =
  | "OPTIMAL"
  | "FEASIBLE"
  | "INFEASIBLE"
  | "TIME_LIMIT"
  | "ERROR";

export interface SalidaMILP extends SalidaSolver {
  estado_milp: EstadoMILP;
  gap_porcentual: number | null;
  tiempo_ms: number;
  costo_total_bs: number;
  costo_baseline_heuristico: number | null;
  ahorro_vs_baseline: number | null;
  ahorro_porcentual_vs_baseline: number | null;
  justificacion_es: string;
}

export interface ConfigCostosMILP extends ConfigCombustible, ConfigAyudantes {
  /** Costo de mantenimiento base Bs/km (se usa si vehiculo.mantenimiento_por_km es 0). */
  mantenimiento_base_km: number;
  /** Costo del chofer Bs/viaje (se usa si vehiculo.costo_chofer_recorrido es 0). */
  costo_chofer_recorrido: number;
}

/** Propiedades extendidas que provienen de la tabla vehiculo (migración 10). */
export interface VehiculoMILP
  extends Omit<VehiculoSolver, "combustible_por_km" | "cantidad_ayudantes"> {
  tipo_combustible?: string; // "gasolina" | "diesel" | "gnv"
  consumo_litros_100km?: number;
  combustible_por_km?: number;
  cantidad_ayudantes?: number;
  estado?: string; // "disponible" | "ocupado" | ...
}

// ── Resultados HiGHS (mínimo que necesitamos) ─────────────────────────────────

interface ResultadoHiGHS {
  Status: string;
  ObjectiveValue: number;
  Columns: Record<string, { Primal: number }>;
  Info?: { MipGap?: number };
}

// ── Helpers de costo ──────────────────────────────────────────────────────────

/** Costo variable en Bs/km para un vehículo dado. */
function cvKm(v: VehiculoMILP, cfg: ConfigCostosMILP): number {
  const { costo_por_km } = costoCombustiblePorKm(v, cfg);
  const mantKm =
    v.mantenimiento_por_km > 0
      ? v.mantenimiento_por_km
      : cfg.mantenimiento_base_km;
  return costo_por_km + mantKm;
}

/** Costo fijo en Bs al utilizar el vehículo (chofer + ayudantes). */
function cfijo(v: VehiculoMILP, cfg: ConfigCostosMILP): number {
  const chofer =
    v.costo_chofer_recorrido > 0
      ? v.costo_chofer_recorrido
      : cfg.costo_chofer_recorrido;
  return chofer + desgloseAyudantesRecorrido(v, cfg).total;
}

function resumenModeloCombustible(
  vehiculos: VehiculoMILP[],
  cfg: ConfigCostosMILP
): string {
  const disponibles = vehiculos.filter(
    (v) => !v.estado || v.estado === "disponible"
  );
  const conteo = new Map<ModeloCombustible, number>();
  for (const v of disponibles) {
    const modelo = costoCombustiblePorKm(v, cfg).modelo;
    conteo.set(modelo, (conteo.get(modelo) ?? 0) + 1);
  }

  const etiquetas: Record<ModeloCombustible, string> = {
    costo_por_km_declarado: "costo por km declarado en la tarifa (Bs/km)",
    precio_por_consumo: "precio por unidad × consumo/100 (Bs/km)",
  };
  const partes = [...conteo.entries()].map(
    ([modelo, cantidad]) => `${etiquetas[modelo]} en ${cantidad} vehículo(s)`
  );

  if (partes.length === 0) {
    return "Modelo de combustible: sin vehículos disponibles para aplicar.";
  }
  return `Modelo de combustible: ${partes.join("; ")}. No se suman ambos modelos en un mismo vehículo.`;
}

// ── Validación previa al MILP ─────────────────────────────────────────────────

export interface ErrorPreSolveMILP {
  codigo: string;
  mensaje: string;
}

export function validarEntradaMILP(
  deposito: DepositoSolver,
  comunidades: ComunidadSolver[],
  vehiculos: VehiculoMILP[],
  distancias: DistanciaSolver[]
): ErrorPreSolveMILP | null {
  // 1. Vehículos disponibles
  const dispVeh = vehiculos.filter(
    (v) => !v.estado || v.estado === "disponible"
  );
  if (dispVeh.length === 0) {
    return {
      codigo: "NO_VEHICLES",
      mensaje: "No hay vehículos disponibles. Verifique el estado de la flota.",
    };
  }

  // 2. Comunidades con demanda
  const conDemanda = comunidades.filter((c) => c.demanda_kg > 0);
  if (conDemanda.length === 0) {
    return {
      codigo: "NO_DEMAND",
      mensaje: "Ninguna comunidad tiene carga registrada (demanda_kg > 0).",
    };
  }

  // 3. Capacidad mínima viable
  const capMax = Math.max(...dispVeh.map((v) => v.capacidad_kg));
  const demandaMax = Math.max(...conDemanda.map((c) => c.demanda_kg));
  if (capMax < demandaMax) {
    return {
      codigo: "CAPACITY",
      mensaje: `Ningún vehículo tiene capacidad suficiente para la comunidad de mayor demanda (${demandaMax} kg). Capacidad máxima: ${capMax} kg.`,
    };
  }

  // 4. Depósito con id_comunidad distinto de todas las comunidades
  const idsCom = new Set(conDemanda.map((c) => c.id_comunidad));
  // El depósito puede compartir id_comunidad con la comunidad sede si
  // son nodo_id distintos — el GrafoVialDirigido ya maneja ese caso.
  // Aquí solo verificamos que nodo_id del depósito ≠ nodo_id de cualquier comunidad.
  for (const c of conDemanda) {
    if (c.nodo_id === deposito.nodo_id) {
      return {
        codigo: "DEPOT_ID",
        mensaje: `El depósito y la comunidad ${c.id_comunidad} comparten nodo_id "${deposito.nodo_id}". Deben ser nodos distintos.`,
      };
    }
  }
  void idsCom;

  // 5. Arcos necesarios en la matriz
  const setDist = new Set(
    distancias.map((d) => `${d.id_origen}:${d.id_destino}`)
  );
  const todosIds = [
    deposito.id_comunidad,
    ...conDemanda.map((c) => c.id_comunidad),
  ];
  for (const a of todosIds) {
    for (const b of todosIds) {
      if (a === b) continue;
      // El grafo permite distancia 0 si depot y comunidad comparten id_comunidad
      if (a === deposito.id_comunidad || b === deposito.id_comunidad) {
        const aEsDepot = a === deposito.id_comunidad;
        const otroId = aEsDepot ? b : a;
        // Si la comunidad comparte id_comunidad con el depósito → distancia 0 implícita
        if (otroId === deposito.id_comunidad) continue;
      }
      if (!setDist.has(`${a}:${b}`)) {
        return {
          codigo: "MISSING_ARC",
          mensaje: `Distancia vial faltante: nodo ${a} → nodo ${b}. Sincronice la matriz de distancias.`,
        };
      }
    }
  }

  return null;
}

// ── Construcción del LP string ────────────────────────────────────────────────

function construirLP(
  deposito: DepositoSolver,
  comunidades: ComunidadSolver[],
  vehiculos: VehiculoMILP[],
  distancias: DistanciaSolver[],
  cfg: ConfigCostosMILP
): string {
  const dispVeh = vehiculos.filter(
    (v) => !v.estado || v.estado === "disponible"
  );
  const N = comunidades.length; // para MTZ u ∈ [1, N]

  // Mapa rápido de distancias por (id_origen, id_destino)
  const distMap = new Map<string, number>();
  for (const d of distancias) {
    distMap.set(`${d.id_origen}:${d.id_destino}`, d.distancia_km);
  }

  function obtenerKm(desdId: number, hastId: number): number {
    // Depósito y comunidad misma localidad → 0 km
    if (desdId === deposito.id_comunidad && hastId === deposito.id_comunidad) {
      return 0;
    }
    return distMap.get(`${desdId}:${hastId}`) ?? 0;
  }

  const lineas: string[] = [];

  // Términos de la función objetivo
  const objTerms: string[] = [];

  // ── Generar nombres de variables ──────────────────────────────────────────
  // Usamos id_vehiculo, id_comunidad (enteros) para nombres legibles y sin colisión.

  const todosNodos = [deposito, ...comunidades];

  // Para simplicidad de nombres usamos los id_comunidad del depósito y comunidades.
  // Nodo depósito se identifica con id_comunidad = deposito.id_comunidad (puede
  // coincidir con una comunidad sede; el GrafoVialDirigido retorna 0 km en ese caso).
  // En el LP, los nodos se etiquetan d (depósito) y c{id} (comunidades).

  const idD = deposito.id_comunidad; // id numérico del depósito

  for (const v of dispVeh) {
    const cv = cvKm(v, cfg);
    const cf = cfijo(v, cfg);

    // y[k]: costo fijo de utilizar vehículo k
    objTerms.push(`${cf.toFixed(6)} y_${v.id_vehiculo}`);

    // x[i][j][k]: costo variable por km
    for (const i of todosNodos) {
      for (const j of todosNodos) {
        if (i.nodo_id === j.nodo_id) continue;
        const km = obtenerKm(i.id_comunidad, j.id_comunidad);
        const costoArco = cv * km;
        if (costoArco > 1e-9) {
          objTerms.push(
            `${costoArco.toFixed(6)} x_${i.id_comunidad}_${j.id_comunidad}_${v.id_vehiculo}`
          );
        }
      }
    }
  }

  lineas.push("Minimize");
  lineas.push(`  obj: ${objTerms.length > 0 ? objTerms.join(" + ") : "0"}`);

  // ── Restricciones ─────────────────────────────────────────────────────────
  lineas.push("Subject To");

  // R1: Cada comunidad atendida exactamente una vez
  for (const c of comunidades) {
    const terms: string[] = [];
    for (const v of dispVeh) {
      for (const j of todosNodos) {
        if (j.nodo_id === c.nodo_id) continue;
        terms.push(`x_${c.id_comunidad}_${j.id_comunidad}_${v.id_vehiculo}`);
      }
    }
    lineas.push(`  r1_${c.id_comunidad}: ${terms.join(" + ")} = 1`);
  }

  // R2: Conservación de flujo por nodo y vehículo
  for (const v of dispVeh) {
    for (const i of todosNodos) {
      const salida: string[] = [];
      const entrada: string[] = [];
      for (const j of todosNodos) {
        if (j.nodo_id === i.nodo_id) continue;
        salida.push(`x_${i.id_comunidad}_${j.id_comunidad}_${v.id_vehiculo}`);
        entrada.push(`x_${j.id_comunidad}_${i.id_comunidad}_${v.id_vehiculo}`);
      }
      if (salida.length > 0) {
        const nId = i.tipo === "DEPOT" ? `d` : `${i.id_comunidad}`;
        lineas.push(
          `  r2_${nId}_${v.id_vehiculo}: ${salida.join(" + ")} - ${entrada.join(" - ")} = 0`
        );
      }
    }
  }

  // R3: Vehículo k sale del depósito a lo sumo una vez, vinculado con y[k]
  for (const v of dispVeh) {
    const salida = comunidades.map(
      (c) => `x_${idD}_${c.id_comunidad}_${v.id_vehiculo}`
    );
    // y[k] = ∑_j x[depot][j][k] (via igualdad)
    lineas.push(
      `  r3_${v.id_vehiculo}: y_${v.id_vehiculo} - ${salida.join(" - ")} = 0`
    );
  }

  // R4: Capacidad
  for (const v of dispVeh) {
    const terms: string[] = [];
    for (const c of comunidades) {
      for (const j of todosNodos) {
        if (j.nodo_id === c.nodo_id) continue;
        terms.push(
          `${c.demanda_kg} x_${c.id_comunidad}_${j.id_comunidad}_${v.id_vehiculo}`
        );
      }
    }
    lineas.push(
      `  r4_${v.id_vehiculo}: ${terms.join(" + ")} <= ${v.capacidad_kg}`
    );
  }

  // R5: MTZ anti-subciclo entre comunidades
  for (const v of dispVeh) {
    for (const ci of comunidades) {
      for (const cj of comunidades) {
        if (ci.nodo_id === cj.nodo_id) continue;
        lineas.push(
          `  r5_${ci.id_comunidad}_${cj.id_comunidad}_${v.id_vehiculo}: ` +
            `u_${ci.id_comunidad}_${v.id_vehiculo} - u_${cj.id_comunidad}_${v.id_vehiculo} ` +
            `+ ${N} x_${ci.id_comunidad}_${cj.id_comunidad}_${v.id_vehiculo} <= ${N - 1}`
        );
      }
    }
  }

  // ── Cotas de u ────────────────────────────────────────────────────────────
  if (N > 0) {
    lineas.push("Bounds");
    for (const v of dispVeh) {
      for (const c of comunidades) {
        lineas.push(`  1 <= u_${c.id_comunidad}_${v.id_vehiculo} <= ${N}`);
      }
    }
  }

  // ── Variables binarias ────────────────────────────────────────────────────
  const binaryVars: string[] = [];
  for (const v of dispVeh) {
    binaryVars.push(`y_${v.id_vehiculo}`);
    for (const i of todosNodos) {
      for (const j of todosNodos) {
        if (i.nodo_id === j.nodo_id) continue;
        binaryVars.push(
          `x_${i.id_comunidad}_${j.id_comunidad}_${v.id_vehiculo}`
        );
      }
    }
  }

  lineas.push("Binary");
  for (const v of binaryVars) {
    lineas.push(`  ${v}`);
  }

  lineas.push("End");
  return lineas.join("\n");
}

// ── Extracción de rutas desde columnas de la solución ────────────────────────

function extraerRutasDesdeColumnas(
  cols: Record<string, { Primal: number }>,
  deposito: DepositoSolver,
  comunidades: ComunidadSolver[],
  vehiculos: VehiculoMILP[],
  distancias: DistanciaSolver[],
  cfg: ConfigCostosMILP,
  fecha: string
): RutaGenerada[] {
  const dispVeh = vehiculos.filter(
    (v) => !v.estado || v.estado === "disponible"
  );
  const distMap = new Map<string, number>();
  for (const d of distancias) {
    distMap.set(`${d.id_origen}:${d.id_destino}`, d.distancia_km);
    // tiempo también
  }
  const tiempoMap = new Map<string, number | null>();
  for (const d of distancias) {
    tiempoMap.set(`${d.id_origen}:${d.id_destino}`, d.tiempo_min);
  }

  function km(desdId: number, hastId: number): number {
    if (desdId === hastId) return 0;
    return distMap.get(`${desdId}:${hastId}`) ?? 0;
  }
  function min_(desdId: number, hastId: number): number | null {
    if (desdId === hastId) return 0;
    return tiempoMap.get(`${desdId}:${hastId}`) ?? null;
  }

  const idD = deposito.id_comunidad;
  const idxCom = new Map(comunidades.map((c) => [c.id_comunidad, c]));
  const rutas: RutaGenerada[] = [];

  for (const v of dispVeh) {
    // Recopilar arcos activos para este vehículo
    const sucesores = new Map<number, number>(); // origen_id → destino_id
    for (const [nombre, col] of Object.entries(cols)) {
      if (!nombre.startsWith("x_") || !nombre.endsWith(`_${v.id_vehiculo}`)) {
        continue;
      }
      if (col.Primal < 0.5) continue;

      // nombre = "x_{origenId}_{destinoId}_{vehiculoId}"
      // Extraer por partes (ids son enteros simples)
      const interior = nombre.slice(2, nombre.lastIndexOf(`_${v.id_vehiculo}`));
      const sep = interior.indexOf("_");
      if (sep < 0) continue;
      const orId = parseInt(interior.slice(0, sep), 10);
      const dstId = parseInt(interior.slice(sep + 1), 10);
      if (!isNaN(orId) && !isNaN(dstId)) {
        sucesores.set(orId, dstId);
      }
    }

    if (!sucesores.has(idD)) continue; // vehículo no utilizado

    // Reconstruir secuencia: depot → c1 → c2 → ... → depot
    const secuencia: ComunidadSolver[] = [];
    let actual = idD;
    const visitados = new Set<number>([idD]);

    for (let paso = 0; paso < comunidades.length + 2; paso++) {
      const siguiente = sucesores.get(actual);
      if (siguiente === undefined || siguiente === idD) break;
      if (visitados.has(siguiente)) break;
      const com = idxCom.get(siguiente);
      if (!com) break;
      secuencia.push(com);
      visitados.add(siguiente);
      actual = siguiente;
    }

    if (secuencia.length === 0) continue;

    // Calcular distancia total y tiempo
    const nodosSec = [deposito.id_comunidad, ...secuencia.map((c) => c.id_comunidad), deposito.id_comunidad];
    let distTotalKm = 0;
    let tiempoTotal: number | null = 0;
    for (let i = 0; i < nodosSec.length - 1; i++) {
      distTotalKm += km(nodosSec[i], nodosSec[i + 1]);
      const t = min_(nodosSec[i], nodosSec[i + 1]);
      if (tiempoTotal !== null && t !== null) {
        tiempoTotal += t;
      } else {
        tiempoTotal = null;
      }
    }
    distTotalKm = redondear2(distTotalKm);

    // Costo desglosado
    const { costo_por_km: costoCombustibleKm } = costoCombustiblePorKm(v, cfg);
    const combustible = redondear2(costoCombustibleKm * distTotalKm);
    const mantenimiento = redondear2(
      (v.mantenimiento_por_km > 0 ? v.mantenimiento_por_km : cfg.mantenimiento_base_km) *
        distTotalKm
    );
    const chofer =
      v.costo_chofer_recorrido > 0
        ? v.costo_chofer_recorrido
        : cfg.costo_chofer_recorrido;
    const ayudantes = desgloseAyudantesRecorrido(v, cfg).total;
    const total = redondear2(combustible + mantenimiento + chofer + ayudantes);

    rutas.push({
      id_vehiculo: v.id_vehiculo,
      id_centro: deposito.id_centro,
      fecha,
      secuencia_nodos: [
        deposito.nodo_id,
        ...secuencia.map((c) => c.nodo_id),
        deposito.nodo_id,
      ],
      secuencia_comunidades: secuencia.map((c) => c.id_comunidad),
      distancia_total_km: distTotalKm,
      tiempo_total_min: tiempoTotal,
      desglose_costo: { combustible, mantenimiento, chofer, ayudantes, total },
      cargas_asignadas: secuencia.flatMap((c) => c.ids_carga),
      demanda_total_kg: redondear2(
        secuencia.reduce((s, c) => s + c.demanda_kg, 0)
      ),
    });
  }

  return rutas;
}

// ── Función principal ─────────────────────────────────────────────────────────

/**
 * Resuelve el CVRP heterogéneo con MILP usando HiGHS.
 *
 * @param deposito      Nodo depósito (centro de acopio)
 * @param comunidades   Nodos comunidad con demanda
 * @param vehiculos     Flota (puede incluir estado, tipo_combustible, consumo)
 * @param distancias    Matriz vial dirigida (distancia_km, NO haversine)
 * @param cfg           Parámetros de costos desde configuracion_costos
 * @param fecha         Fecha del plan (YYYY-MM-DD)
 * @param timeLimitSeg  Tiempo máximo en segundos (default 55 para Vercel)
 * @param costoBaseline Costo del solver heurístico para calcular ahorro
 */
export async function resolverMILP(
  deposito: DepositoSolver,
  comunidades: ComunidadSolver[],
  vehiculos: VehiculoMILP[],
  distancias: DistanciaSolver[],
  cfg: ConfigCostosMILP,
  fecha: string,
  timeLimitSeg = 55,
  costoBaseline: number | null = null
): Promise<SalidaMILP> {
  const t0 = performance.now();

  const comunidadesActivas = comunidades.filter((c) => c.demanda_kg > 0);

  // 1. Validación previa
  const errorPre = validarEntradaMILP(
    deposito,
    comunidadesActivas,
    vehiculos,
    distancias
  );
  if (errorPre) {
    const estado: EstadoMILP =
      errorPre.codigo === "CAPACITY" || errorPre.codigo === "NO_VEHICLES"
        ? "INFEASIBLE"
        : "ERROR";
    return _salidaError(estado, [errorPre], t0, costoBaseline);
  }

  // 2. Construir LP
  let lpString: string;
  try {
    lpString = construirLP(
      deposito,
      comunidadesActivas,
      vehiculos,
      distancias,
      cfg
    );
  } catch (err) {
    return _salidaError(
      "ERROR",
      [{ codigo: "BUILD_LP", mensaje: `Error construyendo el modelo: ${String(err)}` }],
      t0,
      costoBaseline
    );
  }

  // 3. Resolver con HiGHS
  let resultado: ResultadoHiGHS;
  try {
    const mod = await import("highs");
    // El paquete highs puede exportar default o named
    const HiGHSFactory =
      (mod as { default?: unknown }).default ?? (mod as unknown);
    const highs = await (
      HiGHSFactory as (opts: Record<string, unknown>) => Promise<{
        solve: (
          lp: string,
          opts: Record<string, unknown>
        ) => ResultadoHiGHS;
      }>
    )({ output_flag: false });

    resultado = highs.solve(lpString, {
      time_limit: timeLimitSeg,
      mip_rel_gap: 0,
    } as Record<string, unknown>);
  } catch (err) {
    return _salidaError(
      "ERROR",
      [{ codigo: "SOLVER_ERROR", mensaje: `HiGHS lanzó una excepción: ${String(err)}` }],
      t0,
      costoBaseline
    );
  }

  const tiempoMs = Math.round(performance.now() - t0);
  const gapCrudo = resultado.Info?.MipGap ?? null;
  const gap =
    gapCrudo !== null && Number.isFinite(gapCrudo)
      ? redondear2(gapCrudo * 100)
      : null;
  const gapCerrado =
    gapCrudo === null || (Number.isFinite(gapCrudo) && gapCrudo <= 0);
  const textoGap = `Gap reportado por HiGHS: ${gap !== null ? `${gap.toFixed(2)}%` : "no disponible"}.`;

  // 4. Mapear estado
  let estadoMILP: EstadoMILP;
  let esOptima: false | "probada" = false;

  switch (resultado.Status) {
    case "Optimal":
      estadoMILP = gapCerrado ? "OPTIMAL" : "FEASIBLE";
      esOptima = gapCerrado ? "probada" : false;
      break;
    case "Infeasible":
      estadoMILP = "INFEASIBLE";
      break;
    case "Time Limit":
      estadoMILP =
        isFinite(resultado.ObjectiveValue) &&
        resultado.ObjectiveValue < 1e30
          ? "FEASIBLE"
          : "TIME_LIMIT";
      break;
    default:
      estadoMILP = "ERROR";
  }

  if (estadoMILP === "INFEASIBLE") {
    return {
      factible: false,
      algoritmo: "MILP-HiGHS",
      es_optima: false,
      rutas: [],
      no_asignadas: comunidadesActivas.map((c) => ({
        id_comunidad: c.id_comunidad,
        demanda_kg: c.demanda_kg,
        motivo: "El problema es infactible con los vehículos y demandas actuales.",
      })),
      errores: [
        {
          codigo: "INFEASIBLE",
          mensaje:
            "No existe asignación factible. Verifique capacidades, demandas y disponibilidad de vehículos.",
        },
      ],
      estado_milp: "INFEASIBLE",
      gap_porcentual: gap,
      tiempo_ms: tiempoMs,
      costo_total_bs: 0,
      costo_baseline_heuristico: costoBaseline,
      ahorro_vs_baseline: null,
      ahorro_porcentual_vs_baseline: null,
      justificacion_es:
        "El solver HiGHS demostró que no existe ninguna solución factible con los datos actuales. " +
        "Verifique que la suma de capacidades de vehículos disponibles supere la demanda total y " +
        `que la matriz de distancias esté completa. ${textoGap}`,
    };
  }

  if (estadoMILP === "TIME_LIMIT" || estadoMILP === "ERROR") {
    return _salidaError(
      estadoMILP,
      [
        {
          codigo: estadoMILP,
          mensaje:
            estadoMILP === "TIME_LIMIT"
              ? `Tiempo agotado (${timeLimitSeg}s) sin encontrar solución incumbente.`
              : `Estado inesperado del solver: ${resultado.Status}`,
        },
      ],
      t0,
      costoBaseline,
      gap
    );
  }

  // 5. Extraer rutas
  const rutas = extraerRutasDesdeColumnas(
    resultado.Columns,
    deposito,
    comunidadesActivas,
    vehiculos,
    distancias,
    cfg,
    fecha
  );

  const costoTotal = redondear2(
    rutas.reduce((s, r) => s + r.desglose_costo.total, 0)
  );

  const ahorro =
    costoBaseline !== null && Number.isFinite(costoBaseline)
      ? redondear2(costoBaseline - costoTotal)
      : null;
  const ahorroPct =
    ahorro !== null &&
    costoBaseline !== null &&
    Number.isFinite(costoBaseline) &&
    costoBaseline > 0
      ? redondear2((ahorro / costoBaseline) * 100)
      : null;

  // 6. No asignadas (comunidades sin ruta extraída)
  const idsAsignadas = new Set(rutas.flatMap((r) => r.secuencia_comunidades));
  const noAsignadas = comunidadesActivas
    .filter((c) => !idsAsignadas.has(c.id_comunidad))
    .map((c) => ({
      id_comunidad: c.id_comunidad,
      demanda_kg: c.demanda_kg,
      motivo: "No fue posible asignar esta comunidad en la solución extraída.",
    }));

  return {
    factible: noAsignadas.length === 0 && rutas.length > 0,
    algoritmo: "MILP-HiGHS",
    es_optima: esOptima,
    rutas,
    no_asignadas: noAsignadas,
    errores: [],
    estado_milp: estadoMILP,
    gap_porcentual: gap,
    tiempo_ms: tiempoMs,
    costo_total_bs: costoTotal,
    costo_baseline_heuristico: costoBaseline,
    ahorro_vs_baseline: ahorro,
    ahorro_porcentual_vs_baseline: ahorroPct,
    justificacion_es: _justificacion(
      estadoMILP,
      esOptima,
      rutas,
      costoTotal,
      costoBaseline,
      ahorro,
      ahorroPct,
      tiempoMs,
      gap,
      resumenModeloCombustible(vehiculos, cfg)
    ),
  };
}

// ── Helpers privados ──────────────────────────────────────────────────────────

function _salidaError(
  estado: EstadoMILP,
  errores: { codigo: string; mensaje: string }[],
  t0: number,
  costoBaseline: number | null,
  gap: number | null = null
): SalidaMILP {
  const textoGap = `Gap reportado por HiGHS: ${gap !== null ? `${gap.toFixed(2)}%` : "no disponible"}.`;
  return {
    factible: false,
    algoritmo: "MILP-HiGHS",
    es_optima: false,
    rutas: [],
    no_asignadas: [],
    errores,
    estado_milp: estado,
    gap_porcentual: gap,
    tiempo_ms: Math.round(performance.now() - t0),
    costo_total_bs: 0,
    costo_baseline_heuristico: costoBaseline,
    ahorro_vs_baseline: null,
    ahorro_porcentual_vs_baseline: null,
    justificacion_es: `${errores.map((e) => e.mensaje).join(" ")} ${textoGap}`,
  };
}

function _justificacion(
  estado: EstadoMILP,
  esOptima: false | "probada",
  rutas: RutaGenerada[],
  costoTotal: number,
  costoBaseline: number | null,
  ahorro: number | null,
  ahorroPct: number | null,
  tiempoMs: number,
  gap: number | null,
  modeloCombustible: string
): string {
  const partes: string[] = [];

  if (esOptima === "probada") {
    partes.push(
      `Solución óptima probada por HiGHS (MILP, gap cerrado). Costo total: ${costoTotal.toFixed(2)} Bs.`
    );
  } else {
    partes.push(
      `Solución MILP factible sin prueba de optimalidad global (estado ${estado}). Costo: ${costoTotal.toFixed(2)} Bs.`
    );
  }

  partes.push(modeloCombustible);
  partes.push(`${rutas.length} vehículo(s) utilizado(s).`);

  for (const r of rutas) {
    const des = r.desglose_costo;
    partes.push(
      `Vehículo ${r.id_vehiculo}: ${r.secuencia_comunidades.length} comunidad(es), ` +
        `${r.demanda_total_kg} kg, ${r.distancia_total_km} km, ` +
        `${des.total.toFixed(2)} Bs (comb: ${des.combustible.toFixed(2)}, ` +
        `mant: ${des.mantenimiento.toFixed(2)}, chofer: ${des.chofer.toFixed(2)}, ` +
        `ayud: ${des.ayudantes.toFixed(2)}).`
    );
  }

  partes.push(
    `Gap reportado por HiGHS: ${gap !== null ? `${gap.toFixed(2)}%` : "no disponible"}.`
  );

  if (costoBaseline !== null && ahorro !== null) {
    const textoPorcentaje =
      ahorroPct !== null
        ? `${ahorroPct.toFixed(2)}% del costo baseline`
        : "porcentaje no calculable";
    if (ahorro > 0) {
      partes.push(
        `Ahorro absoluto frente a la heurística Clarke-Wright: ${ahorro.toFixed(2)} Bs ` +
          `(${textoPorcentaje}).`
      );
    } else if (ahorro < 0) {
      partes.push(
        `La heurística Clarke-Wright obtuvo ${Math.abs(ahorro).toFixed(2)} Bs menos ` +
          `(${textoPorcentaje}).`
      );
    } else {
      partes.push(
        `El costo MILP coincide con el de la heurística Clarke-Wright (0.00 Bs, 0.00% de diferencia).`
      );
    }
  }

  partes.push(`Tiempo de resolución: ${tiempoMs} ms.`);
  return partes.join(" ");
}
