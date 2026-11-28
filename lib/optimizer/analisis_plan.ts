/**
 * lib/optimizer/analisis_plan.ts
 *
 * Módulo puro que interpreta el snapshot de entrada (`EntradaSolver`) y la salida
 * del solver (`SalidaSolver` / `SalidaMILP`) para construir la explicación técnica
 * de la decisión, comparación con baseline heurístico, tabla de tramos,
 * restricciones cumplidas, advertencias y datos de mapa secuencial.
 *
 * Regla de oro: todas las cifras provienen exclusivamente del snapshot y del solver.
 */

import type {
  EntradaSolver,
  RutaGenerada,
  SalidaSolver,
} from "@/lib/validations/optimizer";
import type { EstadoMILP, SalidaMILP } from "@/lib/optimizer/milp";
import type {
  NodoMapa,
  ParadaRutaMapa,
  RutaMapa,
} from "@/components/mapa/VisorMapaBase";
import { GrafoVialDirigido } from "@/lib/optimizer/grafo";
import { redondear2 } from "@/lib/optimizer/costos";

export interface CoordenadaComunidad {
  id_comunidad: number;
  nombre: string;
  latitud: number;
  longitud: number;
}

export interface ParadaExplicada {
  orden: number;
  id_comunidad: number;
  nombre: string;
  demanda_kg: number;
}

export interface TramoRutaExplicado {
  id_vehiculo: number;
  placa: string;
  orden_tramo: number;
  origen_nodo_id: string;
  origen_nombre: string;
  destino_nodo_id: string;
  destino_nombre: string;
  tipo_destino: "DEPOT" | "COMMUNITY";
  kg_recogidos: number;
  kg_acumulados: number;
  km_tramo: number;
  km_acumulados: number;
  tiempo_min: number | null;
}

export interface RutaExplicada {
  id_vehiculo: number;
  placa: string;
  tipo_combustible: string | null;
  consumo_litros_100km: number | null;
  capacidad_kg: number;
  demanda_total_kg: number;
  utilizacion_pct: number;
  capacidad_libre_kg: number;
  distancia_total_km: number;
  tiempo_total_min: number | null;
  secuencia_nodos: string[];
  paradas: ParadaExplicada[];
  tramos: TramoRutaExplicado[];
  desglose_costo: {
    combustible: number;
    mantenimiento: number;
    chofer: number;
    ayudantes: number;
    otros: number;
    total: number;
  };
  motivo_factibilidad: string;
}

export interface ComparacionBaseline {
  costo_actual_bs: number;
  costo_baseline_bs: number | null;
  algoritmo_baseline: string | null;
  ahorro_absoluto_bs: number | null;
  ahorro_porcentual: number | null;
  calculable: boolean;
  nota: string;
}

export interface AnalisisPlanCompleto {
  algoritmo: string;
  estado_solver: EstadoMILP | "HEURISTICA";
  es_optima_probada: boolean;
  etiqueta_optimalidad: string;
  gap_porcentual: number | null;
  tiempo_ms: number | null;
  factible: boolean;
  fecha: string;
  deposito_nombre: string;
  total_rutas: number;
  total_vehiculos_disponibles: number;
  total_kg_planificados: number;
  total_km_viales: number;
  costo_total: {
    combustible: number;
    mantenimiento: number;
    chofer: number;
    ayudantes: number;
    otros: number;
    total: number;
  };
  comparacion_baseline: ComparacionBaseline;
  rutas_explicadas: RutaExplicada[];
  tramos_globales: TramoRutaExplicado[];
  restricciones_cumplidas: string[];
  advertencias: string[];
  nodos_mapa: NodoMapa[];
  rutas_mapa: RutaMapa[];
}

function esSalidaMILP(salida: SalidaSolver): salida is SalidaMILP {
  return "estado_milp" in salida;
}

function calcularPorcentajeAhorro(
  actual: number,
  baseline: number | null
): { ahorroAbs: number | null; ahorroPct: number | null; calculable: boolean } {
  if (baseline === null || !Number.isFinite(baseline) || baseline <= 0) {
    return { ahorroAbs: null, ahorroPct: null, calculable: false };
  }
  if (!Number.isFinite(actual)) {
    return { ahorroAbs: null, ahorroPct: null, calculable: false };
  }
  const ahorroAbs = redondear2(baseline - actual);
  const ahorroPct = redondear2((ahorroAbs / baseline) * 100);
  return { ahorroAbs, ahorroPct, calculable: true };
}

export function construirAnalisisPlan(
  entrada: EntradaSolver,
  salida: SalidaSolver,
  salidaHeuristica?: SalidaSolver | null,
  coordenadas: CoordenadaComunidad[] = []
): AnalisisPlanCompleto {
  const mapaVehiculos = new Map(
    entrada.vehiculos.map((v) => [v.id_vehiculo, v])
  );
  const mapaComunidades = new Map(
    entrada.comunidades.map((c) => [c.id_comunidad, c])
  );
  const mapaCoords = new Map(
    coordenadas.map((c) => [c.id_comunidad, c])
  );
  const grafo = new GrafoVialDirigido(entrada.deposito, entrada.distancias);

  const milp = esSalidaMILP(salida) ? salida : null;
  const estadoSolver: EstadoMILP | "HEURISTICA" = milp
    ? milp.estado_milp
    : "HEURISTICA";
  const esOptimaProbada =
    salida.es_optima === "probada" && estadoSolver === "OPTIMAL";

  let etiquetaOptimalidad =
    "Solución heurística (referencia sin prueba de optimalidad global)";
  if (esOptimaProbada) {
    etiquetaOptimalidad = "Optimalidad global probada por HiGHS (MILP)";
  } else if (estadoSolver === "FEASIBLE") {
    etiquetaOptimalidad =
      "Solución MILP factible (límite de tiempo alcanzado; optimalidad no probada)";
  } else if (estadoSolver === "INFEASIBLE") {
    etiquetaOptimalidad = "Problema infactible según el solver";
  } else if (estadoSolver === "TIME_LIMIT") {
    etiquetaOptimalidad = "Tiempo límite agotado sin solución factible";
  } else if (estadoSolver === "ERROR") {
    etiquetaOptimalidad = "Error en ejecución del solver";
  }

  let totalCombustible = 0;
  let totalMantenimiento = 0;
  let totalChofer = 0;
  let totalAyudantes = 0;
  let totalOtros = 0;
  let totalCosto = 0;
  let totalKg = 0;
  let totalKm = 0;

  const tramosGlobales: TramoRutaExplicado[] = [];
  const rutasMapa: RutaMapa[] = [];

  const rutasExplicadas: RutaExplicada[] = salida.rutas.map(
    (ruta: RutaGenerada, idxRuta: number) => {
      const veh = mapaVehiculos.get(ruta.id_vehiculo);
      const placa = veh?.placa ?? `Vehículo #${ruta.id_vehiculo}`;
      const capacidad = veh?.capacidad_kg ?? 0;
      const utilizacionPct =
        capacidad > 0 ? redondear2((ruta.demanda_total_kg / capacidad) * 100) : 0;
      const capacidadLibre =
        capacidad > 0 ? redondear2(capacidad - ruta.demanda_total_kg) : 0;

      const d = ruta.desglose_costo;
      const otros = redondear2(d.otros ?? 0);
      totalCombustible = redondear2(totalCombustible + d.combustible);
      totalMantenimiento = redondear2(totalMantenimiento + d.mantenimiento);
      totalChofer = redondear2(totalChofer + d.chofer);
      totalAyudantes = redondear2(totalAyudantes + d.ayudantes);
      totalOtros = redondear2(totalOtros + otros);
      totalCosto = redondear2(totalCosto + d.total);
      totalKg = redondear2(totalKg + ruta.demanda_total_kg);
      totalKm = redondear2(totalKm + ruta.distancia_total_km);

      const paradas: ParadaExplicada[] = ruta.secuencia_comunidades.map(
        (idCom, i) => {
          const com = mapaComunidades.get(idCom);
          return {
            orden: i + 1,
            id_comunidad: idCom,
            nombre: com?.nombre ?? `Comunidad #${idCom}`,
            demanda_kg: com?.demanda_kg ?? 0,
          };
        }
      );

      // Reconstruir tramos usando exclusivamente la matriz vial del snapshot
      const tramos: TramoRutaExplicado[] = [];
      const nodosSec = [
        entrada.deposito,
        ...ruta.secuencia_comunidades
          .map((idCom) => mapaComunidades.get(idCom))
          .filter((c): c is NonNullable<typeof c> => Boolean(c)),
        entrada.deposito,
      ];

      let kmAcum = 0;
      let kgAcum = 0;
      const paradasMapa: ParadaRutaMapa[] = [];

      for (let i = 0; i < nodosSec.length - 1; i++) {
        const origen = nodosSec[i];
        const destino = nodosSec[i + 1];
        const arco = grafo.obtenerArco(origen, destino);
        const kmTramo = redondear2(arco?.distancia_km ?? 0);
        kmAcum = redondear2(kmAcum + kmTramo);

        const kgRecogidos =
          destino.tipo === "COMMUNITY" ? redondear2(destino.demanda_kg) : 0;
        kgAcum = redondear2(kgAcum + kgRecogidos);

        const tramo: TramoRutaExplicado = {
          id_vehiculo: ruta.id_vehiculo,
          placa,
          orden_tramo: i + 1,
          origen_nodo_id: origen.nodo_id,
          origen_nombre: origen.nombre,
          destino_nodo_id: destino.nodo_id,
          destino_nombre: destino.nombre,
          tipo_destino: destino.tipo,
          kg_recogidos: kgRecogidos,
          kg_acumulados: kgAcum,
          km_tramo: kmTramo,
          km_acumulados: kmAcum,
          tiempo_min: arco?.tiempo_min ?? null,
        };

        tramos.push(tramo);
        tramosGlobales.push(tramo);

        if (destino.tipo === "COMMUNITY") {
          paradasMapa.push({
            orden: paradasMapa.length + 1,
            id_comunidad: destino.id_comunidad,
            kg: kgRecogidos,
            tramo_km: kmTramo,
            acumulado_km: kmAcum,
          });
        }
      }

      rutasMapa.push({
        id_ruta: idxRuta + 1,
        etiqueta: `${placa} (${ruta.demanda_total_kg} kg · ${ruta.distancia_total_km} km)`,
        distancia_total_km: ruta.distancia_total_km,
        secuencia_comunidades: [
          entrada.deposito.id_comunidad,
          ...ruta.secuencia_comunidades,
          entrada.deposito.id_comunidad,
        ],
        paradas: paradasMapa,
      });

      const motivoFactibilidad =
        capacidad > 0
          ? `Carga asignada (${ruta.demanda_total_kg} kg) dentro de la capacidad de ${placa} (${capacidad} kg; ${utilizacionPct}% utilizado, ${capacidadLibre} kg libres), con salida y retorno al depósito.`
          : `Ruta ejecutada por ${placa} con ${ruta.secuencia_comunidades.length} parada(s) y retorno al depósito.`;

      return {
        id_vehiculo: ruta.id_vehiculo,
        placa,
        tipo_combustible: veh?.tipo_combustible ?? null,
        consumo_litros_100km: veh?.consumo_litros_100km ?? null,
        capacidad_kg: capacidad,
        demanda_total_kg: ruta.demanda_total_kg,
        utilizacion_pct: utilizacionPct,
        capacidad_libre_kg: capacidadLibre,
        distancia_total_km: ruta.distancia_total_km,
        tiempo_total_min: ruta.tiempo_total_min,
        secuencia_nodos: ruta.secuencia_nodos,
        paradas,
        tramos,
        desglose_costo: {
          combustible: d.combustible,
          mantenimiento: d.mantenimiento,
          chofer: d.chofer,
          ayudantes: d.ayudantes,
          otros,
          total: d.total,
        },
        motivo_factibilidad: motivoFactibilidad,
      };
    }
  );

  // Comparación con baseline heurístico
  let costoBaseline: number | null = milp?.costo_baseline_heuristico ?? null;
  let algoritmoBaseline: string | null = null;

  if (salidaHeuristica && salidaHeuristica.factible && salidaHeuristica.rutas.length > 0) {
    costoBaseline = redondear2(
      salidaHeuristica.rutas.reduce((s, r) => s + r.desglose_costo.total, 0)
    );
    algoritmoBaseline = salidaHeuristica.algoritmo;
  } else if (costoBaseline !== null) {
    algoritmoBaseline = "Heurística Clarke-Wright + 2-opt (referencia)";
  }

  const { ahorroAbs, ahorroPct, calculable } = calcularPorcentajeAhorro(
    totalCosto,
    costoBaseline
  );

  let notaBaseline =
    "No hay baseline heurístico comparable disponible en este snapshot.";
  if (salida.algoritmo !== "MILP-HiGHS") {
    notaBaseline =
      "Este resultado corresponde directamente a la heurística de referencia (sin ejecución MILP para comparar).";
  } else if (calculable && ahorroAbs !== null && ahorroPct !== null) {
    if (ahorroAbs > 0) {
      notaBaseline = `El solver MILP redujo el costo en Bs ${ahorroAbs.toFixed(2)} (${ahorroPct.toFixed(2)}%) frente a la heurística.`;
    } else if (ahorroAbs < 0) {
      notaBaseline = `La heurística obtuvo Bs ${Math.abs(ahorroAbs).toFixed(2)} menos; verifique tarifas o límites de tiempo.`;
    } else {
      notaBaseline = "El costo MILP coincide exactamente con la heurística de referencia.";
    }
  }

  // Restricciones cumplidas (derivadas del snapshot)
  const restriccionesCumplidas: string[] = [];
  if (rutasExplicadas.length > 0) {
    const todasRespetanCapacidad = rutasExplicadas.every(
      (r) => r.capacidad_kg <= 0 || r.demanda_total_kg <= r.capacidad_kg + 1e-6
    );
    if (todasRespetanCapacidad) {
      restriccionesCumplidas.push(
        `Capacidad vehicular respetada en ${rutasExplicadas.length} ruta(s) (${totalKg} kg totales asignados).`
      );
    }

    const comunidadesCubiertas = new Set(
      rutasExplicadas.flatMap((r) => r.paradas.map((p) => p.id_comunidad))
    );
    if (
      salida.no_asignadas.length === 0 &&
      comunidadesCubiertas.size === entrada.comunidades.length
    ) {
      restriccionesCumplidas.push(
        `Cobertura total: ${comunidadesCubiertas.size}/${entrada.comunidades.length} comunidades con carga atendidas exactamente una vez.`
      );
    }

    const todasSalenYRetornan = rutasExplicadas.every(
      (r) =>
        r.secuencia_nodos[0] === entrada.deposito.nodo_id &&
        r.secuencia_nodos[r.secuencia_nodos.length - 1] ===
          entrada.deposito.nodo_id
    );
    if (todasSalenYRetornan) {
      restriccionesCumplidas.push(
        `Salida y retorno al centro de acopio (${entrada.deposito.nombre}) verificado en todas las rutas.`
      );
    }

    restriccionesCumplidas.push(
      `Distancias viales medidas sobre matriz dirigida (${entrada.distancias.length} arcos en snapshot), sin usar distancia euclidiana.`
    );
  }

  // Advertencias
  const advertencias: string[] = [];
  if (!esOptimaProbada && salida.factible) {
    advertencias.push(
      "Esta solución no cuenta con prueba formal de optimalidad global; se presenta como aproximación factible."
    );
  }
  if (milp?.gap_porcentual !== null && milp?.gap_porcentual !== undefined && milp.gap_porcentual > 0) {
    advertencias.push(
      `Gap de optimalidad reportado por HiGHS: ${milp.gap_porcentual.toFixed(2)}%.`
    );
  }
  if (salida.no_asignadas.length > 0) {
    for (const na of salida.no_asignadas) {
      const nombreCom =
        mapaComunidades.get(na.id_comunidad)?.nombre ??
        `Comunidad #${na.id_comunidad}`;
      advertencias.push(
        `Comunidad no asignada: ${nombreCom} (${na.demanda_kg} kg) — ${na.motivo}`
      );
    }
  }
  for (const err of salida.errores) {
    advertencias.push(`[${err.codigo}] ${err.mensaje}`);
  }

  // Nodos de mapa secuencial (separando DEPOT y COMMUNITY)
  const nodosMapa: NodoMapa[] = [];
  const coordDepot = mapaCoords.get(entrada.deposito.id_comunidad);
  if (coordDepot) {
    nodosMapa.push({
      id: entrada.deposito.id_comunidad,
      nombre: entrada.deposito.nombre,
      tipo: "DEPOT",
      latitud: coordDepot.latitud,
      longitud: coordDepot.longitud,
    });
  }
  for (const com of entrada.comunidades) {
    const coord = mapaCoords.get(com.id_comunidad);
    if (coord) {
      nodosMapa.push({
        id: com.id_comunidad,
        nombre: com.nombre,
        tipo: "COMMUNITY",
        latitud: coord.latitud,
        longitud: coord.longitud,
      });
    }
  }

  return {
    algoritmo: salida.algoritmo,
    estado_solver: estadoSolver,
    es_optima_probada: esOptimaProbada,
    etiqueta_optimalidad: etiquetaOptimalidad,
    gap_porcentual: milp?.gap_porcentual ?? null,
    tiempo_ms: milp?.tiempo_ms ?? null,
    factible: salida.factible,
    fecha: entrada.fecha,
    deposito_nombre: entrada.deposito.nombre,
    total_rutas: rutasExplicadas.length,
    total_vehiculos_disponibles: entrada.vehiculos.length,
    total_kg_planificados: totalKg,
    total_km_viales: totalKm,
    costo_total: {
      combustible: totalCombustible,
      mantenimiento: totalMantenimiento,
      chofer: totalChofer,
      ayudantes: totalAyudantes,
      otros: totalOtros,
      total: totalCosto,
    },
    comparacion_baseline: {
      costo_actual_bs: totalCosto,
      costo_baseline_bs: salida.algoritmo === "MILP-HiGHS" ? costoBaseline : null,
      algoritmo_baseline: salida.algoritmo === "MILP-HiGHS" ? algoritmoBaseline : null,
      ahorro_absoluto_bs: salida.algoritmo === "MILP-HiGHS" ? ahorroAbs : null,
      ahorro_porcentual: salida.algoritmo === "MILP-HiGHS" ? ahorroPct : null,
      calculable: salida.algoritmo === "MILP-HiGHS" && calculable,
      nota: notaBaseline,
    },
    rutas_explicadas: rutasExplicadas,
    tramos_globales: tramosGlobales,
    restricciones_cumplidas: restriccionesCumplidas,
    advertencias,
    nodos_mapa: nodosMapa,
    rutas_mapa: rutasMapa,
  };
}
