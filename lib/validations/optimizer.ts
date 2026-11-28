import { z } from "zod";

export const esquemaDepositoSolver = z.object({
  nodo_id: z.string().min(1),
  tipo: z.literal("DEPOT"),
  id_centro: z.number().int().positive(),
  id_comunidad: z.number().int().positive(),
  nombre: z.string().min(1),
});

export const esquemaComunidadSolver = z.object({
  nodo_id: z.string().min(1),
  tipo: z.literal("COMMUNITY"),
  id_comunidad: z.number().int().positive(),
  nombre: z.string().min(1),
  demanda_kg: z.number().positive(),
  ids_carga: z.array(z.number().int().positive()).min(1),
});

export const esquemaVehiculoSolver = z.object({
  id_vehiculo: z.number().int().positive(),
  placa: z.string().min(1),
  capacidad_kg: z.number().positive(),
  combustible_por_km: z.number().nonnegative(),
  mantenimiento_por_km: z.number().nonnegative(),
  costo_chofer_recorrido: z.number().nonnegative(),
  costo_ayudantes_recorrido: z.number().nonnegative(),
  tipo_combustible: z.string().optional(),
  consumo_litros_100km: z.number().nonnegative().optional(),
  cantidad_ayudantes: z.number().int().nonnegative().optional(),
});

export const esquemaDistanciaSolver = z.object({
  id_origen: z.number().int().positive(),
  id_destino: z.number().int().positive(),
  distancia_km: z.number().positive(),
  tiempo_min: z.number().int().positive().nullable(),
});

export const esquemaEntradaSolver = z.object({
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Formato de fecha inválido (YYYY-MM-DD)."),
  id_temporada: z.number().int().positive(),
  semilla: z.number().int().default(42),
  deposito: esquemaDepositoSolver,
  comunidades: z.array(esquemaComunidadSolver),
  vehiculos: z.array(esquemaVehiculoSolver),
  distancias: z.array(esquemaDistanciaSolver),
});

export type EntradaSolver = z.infer<typeof esquemaEntradaSolver>;
export type DepositoSolver = z.infer<typeof esquemaDepositoSolver>;
export type ComunidadSolver = z.infer<typeof esquemaComunidadSolver>;
export type VehiculoSolver = z.infer<typeof esquemaVehiculoSolver>;
export type DistanciaSolver = z.infer<typeof esquemaDistanciaSolver>;

export interface DesgloseCostoRuta {
  combustible: number;
  mantenimiento: number;
  chofer: number;
  ayudantes: number;
  otros?: number;
  total: number;
}

export interface RutaGenerada {
  id_vehiculo: number;
  id_centro: number;
  fecha: string;
  secuencia_nodos: string[];
  secuencia_comunidades: number[];
  distancia_total_km: number;
  tiempo_total_min: number | null;
  desglose_costo: DesgloseCostoRuta;
  cargas_asignadas: number[];
  demanda_total_kg: number;
}

export interface SalidaSolver {
  factible: boolean;
  algoritmo: string;
  es_optima: false | "probada";
  rutas: RutaGenerada[];
  no_asignadas: Array<{
    id_comunidad: number;
    demanda_kg: number;
    motivo: string;
  }>;
  errores: Array<{
    codigo: string;
    mensaje: string;
  }>;
}
