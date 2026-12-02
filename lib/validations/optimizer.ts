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

export const esquemaDesgloseCostoRuta = z.object({
  combustible: z.number(),
  mantenimiento: z.number(),
  chofer: z.number(),
  ayudantes: z.number(),
  otros: z.number().optional(),
  total: z.number(),
});

export const esquemaRutaGenerada = z.object({
  id_vehiculo: z.number().int().positive(),
  id_centro: z.number().int().positive(),
  fecha: z.string(),
  secuencia_nodos: z.array(z.string()),
  secuencia_comunidades: z.array(z.number().int().positive()),
  distancia_total_km: z.number(),
  tiempo_total_min: z.number().int().positive().nullable(),
  desglose_costo: esquemaDesgloseCostoRuta,
  cargas_asignadas: z.array(z.number().int().positive()),
  demanda_total_kg: z.number(),
});

export const esquemaSalidaSolver = z.object({
  factible: z.boolean(),
  algoritmo: z.string(),
  es_optima: z.union([z.literal(false), z.literal("probada")]),
  rutas: z.array(esquemaRutaGenerada),
  no_asignadas: z.array(
    z.object({
      id_comunidad: z.number().int().positive(),
      demanda_kg: z.number(),
      motivo: z.string(),
    })
  ),
  errores: z.array(
    z.object({
      codigo: z.string(),
      mensaje: z.string(),
    })
  ),
});

export type DesgloseCostoRuta = z.infer<typeof esquemaDesgloseCostoRuta>;
export type RutaGenerada = z.infer<typeof esquemaRutaGenerada>;
export type SalidaSolver = z.infer<typeof esquemaSalidaSolver>;
