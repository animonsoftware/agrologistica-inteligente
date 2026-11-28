import {
  esquemaEntradaSolver,
  type ComunidadSolver,
  type DepositoSolver,
  type EntradaSolver,
  type RutaGenerada,
  type SalidaSolver,
  type VehiculoSolver,
} from "@/lib/validations/optimizer";
import { GrafoVialDirigido } from "@/lib/optimizer/grafo";
import { calcularCostoRuta, redondear2 } from "@/lib/optimizer/costos";

const NOMBRE_ALGORITMO = "Clarke-Wright Savings dirigido + 2-opt (heurístico)";

function medirSecuencia(
  deposito: DepositoSolver,
  secuencia: ComunidadSolver[],
  grafo: GrafoVialDirigido
): { distancia_km: number; tiempo_min: number | null } {
  if (secuencia.length === 0) {
    return { distancia_km: 0, tiempo_min: 0 };
  }

  let distancia = 0;
  let tiempoTotal: number | null = 0;

  const nodos = [deposito, ...secuencia, deposito];
  for (let i = 0; i < nodos.length - 1; i++) {
    const arco = grafo.obtenerArco(nodos[i], nodos[i + 1]);
    if (!arco) {
      throw new Error(
        `Arco faltante en matriz vial: ${nodos[i].id_comunidad} -> ${nodos[i + 1].id_comunidad}`
      );
    }
    distancia += arco.distancia_km;
    if (tiempoTotal !== null) {
      tiempoTotal = arco.tiempo_min !== null ? tiempoTotal + arco.tiempo_min : null;
    }
  }

  return {
    distancia_km: redondear2(distancia),
    tiempo_min: tiempoTotal,
  };
}

/**
 * Mejora local 2-opt intrarruta respetando la matriz dirigida.
 */
function mejorarRuta2Opt(
  deposito: DepositoSolver,
  ruta: ComunidadSolver[],
  grafo: GrafoVialDirigido
): ComunidadSolver[] {
  if (ruta.length < 3) return ruta;

  let mejor = [...ruta];
  let mejorDist = medirSecuencia(deposito, mejor, grafo).distancia_km;
  let mejoro = true;

  while (mejoro) {
    mejoro = false;
    for (let i = 0; i < mejor.length - 1; i++) {
      for (let j = i + 1; j < mejor.length; j++) {
        const candidato = [
          ...mejor.slice(0, i),
          ...mejor.slice(i, j + 1).reverse(),
          ...mejor.slice(j + 1),
        ];
        const distCandidato = medirSecuencia(
          deposito,
          candidato,
          grafo
        ).distancia_km;
        if (distCandidato < mejorDist - 1e-6) {
          mejor = candidato;
          mejorDist = distCandidato;
          mejoro = true;
        }
      }
    }
  }

  return mejor;
}

/**
 * Resuelve el CVRP de recolección de almendra de forma pura y determinista.
 * Nunca accede a Supabase ni al navegador. Nunca afirma optimalidad global.
 */
export function resolverCVRP(entradaCruda: EntradaSolver): SalidaSolver {
  const validacion = esquemaEntradaSolver.safeParse(entradaCruda);
  if (!validacion.success) {
    return {
      factible: false,
      algoritmo: NOMBRE_ALGORITMO,
      es_optima: false,
      rutas: [],
      no_asignadas: [],
      errores: validacion.error.issues.map((i) => ({
        codigo: "ENTRADA_INVALIDA",
        mensaje: i.message,
      })),
    };
  }

  const entrada = validacion.data;
  const { deposito, comunidades, vehiculos, distancias, fecha } = entrada;

  if (vehiculos.length === 0) {
    return {
      factible: false,
      algoritmo: NOMBRE_ALGORITMO,
      es_optima: false,
      rutas: [],
      no_asignadas: comunidades.map((c) => ({
        id_comunidad: c.id_comunidad,
        demanda_kg: c.demanda_kg,
        motivo: "No hay vehículos disponibles en la flota.",
      })),
      errores: [
        {
          codigo: "FLOTA_VACIA",
          mensaje: "No existen vehículos disponibles para planificar rutas.",
        },
      ],
    };
  }

  if (comunidades.length === 0) {
    return {
      factible: false,
      algoritmo: NOMBRE_ALGORITMO,
      es_optima: false,
      rutas: [],
      no_asignadas: [],
      errores: [
        {
          codigo: "SIN_CARGAS",
          mensaje: "No hay comunidades con cargas pendientes para planificar.",
        },
      ],
    };
  }

  const grafo = new GrafoVialDirigido(deposito, distancias);
  const faltantes = grafo.verificarConectividad(deposito, comunidades);
  if (faltantes.length > 0) {
    return {
      factible: false,
      algoritmo: NOMBRE_ALGORITMO,
      es_optima: false,
      rutas: [],
      no_asignadas: comunidades.map((c) => ({
        id_comunidad: c.id_comunidad,
        demanda_kg: c.demanda_kg,
        motivo: "Matriz de distancias viales incompleta.",
      })),
      errores: faltantes.map((f) => ({
        codigo: "ARCO_FALTANTE",
        mensaje: `Falta arco vial dirigido en tabla distancia: origen ${f.id_origen} -> destino ${f.id_destino}.`,
      })),
    };
  }

  // Ordenar vehículos de forma determinista por capacidad descendente y menor costo
  const flotaOrdenada = [...vehiculos].sort((a, b) => {
    if (b.capacidad_kg !== a.capacidad_kg) {
      return b.capacidad_kg - a.capacidad_kg;
    }
    return a.id_vehiculo - b.id_vehiculo;
  });

  const capacidadMaxFlota = flotaOrdenada[0].capacidad_kg;
  const atendibles: ComunidadSolver[] = [];
  const noAsignadas: SalidaSolver["no_asignadas"] = [];

  for (const c of [...comunidades].sort((a, b) => a.id_comunidad - b.id_comunidad)) {
    if (c.demanda_kg > capacidadMaxFlota) {
      noAsignadas.push({
        id_comunidad: c.id_comunidad,
        demanda_kg: c.demanda_kg,
        motivo: `La demanda (${c.demanda_kg} kg) supera la capacidad máxima vehicular (${capacidadMaxFlota} kg).`,
      });
    } else {
      atendibles.push(c);
    }
  }

  if (atendibles.length === 0) {
    return {
      factible: false,
      algoritmo: NOMBRE_ALGORITMO,
      es_optima: false,
      rutas: [],
      no_asignadas: noAsignadas,
      errores: [
        {
          codigo: "CAPACIDAD_INSUFICIENTE",
          mensaje: "Ninguna comunidad cabe en los vehículos disponibles.",
        },
      ],
    };
  }

  // 1. Inicializar una ruta individual por cada comunidad atendible
  interface RutaTrabajo {
    nodos: ComunidadSolver[];
    demanda: number;
  }

  const rutasTrabajo = new Map<number, RutaTrabajo>();
  const comunidadARuta = new Map<number, number>();

  atendibles.forEach((c, idx) => {
    rutasTrabajo.set(idx, { nodos: [c], demanda: c.demanda_kg });
    comunidadARuta.set(c.id_comunidad, idx);
  });

  // 2. Calcular ahorros dirigidos de Clarke-Wright: s(i,j) = d(i,0) + d(0,j) - d(i,j)
  interface Ahorro {
    i: ComunidadSolver;
    j: ComunidadSolver;
    ahorroKm: number;
  }

  const ahorros: Ahorro[] = [];
  for (const i of atendibles) {
    for (const j of atendibles) {
      if (i.id_comunidad === j.id_comunidad) continue;
      const dI0 = grafo.obtenerArco(i, deposito)!.distancia_km;
      const d0J = grafo.obtenerArco(deposito, j)!.distancia_km;
      const dIJ = grafo.obtenerArco(i, j)!.distancia_km;
      const ahorroKm = dI0 + d0J - dIJ;
      if (ahorroKm > 0) {
        ahorros.push({ i, j, ahorroKm });
      }
    }
  }

  ahorros.sort((a, b) => {
    if (Math.abs(b.ahorroKm - a.ahorroKm) > 1e-9) {
      return b.ahorroKm - a.ahorroKm;
    }
    if (a.i.id_comunidad !== b.i.id_comunidad) {
      return a.i.id_comunidad - b.i.id_comunidad;
    }
    return a.j.id_comunidad - b.j.id_comunidad;
  });

  // 3. Fusionar rutas mientras quepan en el vehículo de mayor capacidad disponible
  // (y luego reasignaremos a vehículos reales disponibles)
  for (const { i, j } of ahorros) {
    const idRutaA = comunidadARuta.get(i.id_comunidad);
    const idRutaB = comunidadARuta.get(j.id_comunidad);
    if (idRutaA === undefined || idRutaB === undefined || idRutaA === idRutaB) {
      continue;
    }

    const rutaA = rutasTrabajo.get(idRutaA);
    const rutaB = rutasTrabajo.get(idRutaB);
    if (!rutaA || !rutaB) continue;

    const esUltimoDeA =
      rutaA.nodos[rutaA.nodos.length - 1].id_comunidad === i.id_comunidad;
    const esPrimeroDeB = rutaB.nodos[0].id_comunidad === j.id_comunidad;
    if (!esUltimoDeA || !esPrimeroDeB) continue;

    const demandaCombinada = rutaA.demanda + rutaB.demanda;
    if (demandaCombinada > capacidadMaxFlota) continue;

    rutaA.nodos = [...rutaA.nodos, ...rutaB.nodos];
    rutaA.demanda = redondear2(demandaCombinada);
    for (const nodo of rutaB.nodos) {
      comunidadARuta.set(nodo.id_comunidad, idRutaA);
    }
    rutasTrabajo.delete(idRutaB);
  }

  // 4. Mejorar cada ruta con 2-opt y asignar vehículos reales disponibles (1 ruta por vehículo)
  const gruposOrdenados = [...rutasTrabajo.values()]
    .map((r) => ({
      nodos: mejorarRuta2Opt(deposito, r.nodos, grafo),
      demanda: r.demanda,
    }))
    .sort((a, b) => b.demanda - a.demanda);

  const vehiculosUsados = new Set<number>();
  const rutasFinales: RutaGenerada[] = [];

  for (const grupo of gruposOrdenados) {
    const medicion = medirSecuencia(deposito, grupo.nodos, grafo);

    // Elegir vehículo disponible que soporte la demanda con menor costo total
    let mejorVehiculo: VehiculoSolver | null = null;
    let mejorCosto = Infinity;

    for (const v of flotaOrdenada) {
      if (vehiculosUsados.has(v.id_vehiculo)) continue;
      if (v.capacidad_kg < grupo.demanda) continue;
      const costo = calcularCostoRuta(medicion.distancia_km, v).total;
      if (costo < mejorCosto) {
        mejorCosto = costo;
        mejorVehiculo = v;
      }
    }

    if (!mejorVehiculo) {
      for (const nodo of grupo.nodos) {
        noAsignadas.push({
          id_comunidad: nodo.id_comunidad,
          demanda_kg: nodo.demanda_kg,
          motivo:
            "Flota disponible insuficiente para cubrir todas las rutas en la fecha.",
        });
      }
      continue;
    }

    vehiculosUsados.add(mejorVehiculo.id_vehiculo);
    const desglose_costo = calcularCostoRuta(
      medicion.distancia_km,
      mejorVehiculo
    );

    rutasFinales.push({
      id_vehiculo: mejorVehiculo.id_vehiculo,
      id_centro: deposito.id_centro,
      fecha,
      secuencia_nodos: [
        deposito.nodo_id,
        ...grupo.nodos.map((n) => n.nodo_id),
        deposito.nodo_id,
      ],
      secuencia_comunidades: grupo.nodos.map((n) => n.id_comunidad),
      distancia_total_km: medicion.distancia_km,
      tiempo_total_min: medicion.tiempo_min,
      desglose_costo,
      cargas_asignadas: grupo.nodos.flatMap((n) => n.ids_carga),
      demanda_total_kg: grupo.demanda,
    });
  }

  return {
    factible: rutasFinales.length > 0 && noAsignadas.length === 0,
    algoritmo: NOMBRE_ALGORITMO,
    es_optima: false,
    rutas: rutasFinales,
    no_asignadas: noAsignadas,
    errores: [],
  };
}
