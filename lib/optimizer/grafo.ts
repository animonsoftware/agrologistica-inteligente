import type {
  ComunidadSolver,
  DepositoSolver,
  DistanciaSolver,
} from "@/lib/validations/optimizer";

export type NodoGrafo = DepositoSolver | ComunidadSolver;

export interface ArcoGrafo {
  distancia_km: number;
  tiempo_min: number | null;
}

export interface ArcoFaltante {
  id_origen: number;
  id_destino: number;
}

/**
 * Construye una clave única dirigida entre dos id_comunidad.
 */
function claveArco(idOrigen: number, idDestino: number): string {
  return `${idOrigen}->${idDestino}`;
}

export class GrafoVialDirigido {
  private readonly arcos = new Map<string, ArcoGrafo>();
  private readonly idComunidadDeposito: number;

  constructor(deposito: DepositoSolver, distancias: DistanciaSolver[]) {
    this.idComunidadDeposito = deposito.id_comunidad;
    for (const d of distancias) {
      this.arcos.set(claveArco(d.id_origen, d.id_destino), {
        distancia_km: d.distancia_km,
        tiempo_min: d.tiempo_min,
      });
    }
  }

  /**
   * Obtiene el arco vial dirigido entre dos nodos del grafo.
   * Si el origen y destino pertenecen a la misma localidad física porque uno
   * es DEPOT y el otro es COMMUNITY en la misma comunidad sede, retorna 0 km
   * sin exigir una fila reflexiva en la tabla SQL distancia.
   */
  obtenerArco(origen: NodoGrafo, destino: NodoGrafo): ArcoGrafo | null {
    if (
      origen.tipo !== destino.tipo &&
      origen.id_comunidad === destino.id_comunidad
    ) {
      return { distancia_km: 0, tiempo_min: 0 };
    }

    if (origen.nodo_id === destino.nodo_id) {
      return { distancia_km: 0, tiempo_min: 0 };
    }

    return (
      this.arcos.get(claveArco(origen.id_comunidad, destino.id_comunidad)) ??
      null
    );
  }

  /**
   * Verifica que existan todos los arcos dirigidos necesarios entre el depósito
   * y las comunidades a visitar (en ambos sentidos).
   */
  verificarConectividad(
    deposito: DepositoSolver,
    comunidades: ComunidadSolver[]
  ): ArcoFaltante[] {
    const faltantes: ArcoFaltante[] = [];
    const nodos: NodoGrafo[] = [deposito, ...comunidades];

    for (const a of nodos) {
      for (const b of nodos) {
        if (a.nodo_id === b.nodo_id) continue;
        if (a.tipo !== b.tipo && a.id_comunidad === b.id_comunidad) continue;
        if (a.id_comunidad === b.id_comunidad) continue;

        if (!this.arcos.has(claveArco(a.id_comunidad, b.id_comunidad))) {
          faltantes.push({
            id_origen: a.id_comunidad,
            id_destino: b.id_comunidad,
          });
        }
      }
    }

    // Eliminar duplicados preservando orden determinista
    const vistos = new Set<string>();
    return faltantes.filter((f) => {
      const k = claveArco(f.id_origen, f.id_destino);
      if (vistos.has(k)) return false;
      vistos.add(k);
      return true;
    });
  }

  obtenerIdComunidadDeposito(): number {
    return this.idComunidadDeposito;
  }
}
