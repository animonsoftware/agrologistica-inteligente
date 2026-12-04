import { z } from "zod";

const FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/;

export const esquemaComunidad = z.object({
  nombre: z
    .string()
    .trim()
    .min(2, "El nombre debe tener al menos 2 caracteres.")
    .max(80, "El nombre no puede superar 80 caracteres."),
  latitud: z.coerce
    .number()
    .min(-90, "La latitud debe estar entre -90 y 90.")
    .max(90, "La latitud debe estar entre -90 y 90."),
  longitud: z.coerce
    .number()
    .min(-180, "La longitud debe estar entre -180 y 180.")
    .max(180, "La longitud debe estar entre -180 y 180."),
  region: z
    .string()
    .trim()
    .max(80, "La región no puede superar 80 caracteres.")
    .optional()
    .nullable(),
  zona: z
    .string()
    .trim()
    .max(80, "La zona no puede superar 80 caracteres.")
    .optional()
    .nullable(),
  activo: z.boolean().default(true),
});

export const esquemaCentroAcopio = z.object({
  nombre: z
    .string()
    .trim()
    .min(2, "El nombre debe tener al menos 2 caracteres.")
    .max(80, "El nombre no puede superar 80 caracteres."),
  direccion: z
    .string()
    .trim()
    .max(150, "La dirección no puede superar 150 caracteres.")
    .optional()
    .nullable(),
  id_comunidad: z.coerce
    .number()
    .int()
    .positive("Selecciona una comunidad sede."),
  activo: z.boolean().default(true),
});

export const esquemaProductor = z.object({
  ci: z
    .string()
    .trim()
    .min(5, "El CI debe tener al menos 5 caracteres.")
    .max(15, "El CI no puede superar 15 caracteres."),
  nombre: z
    .string()
    .trim()
    .min(2, "El nombre debe tener al menos 2 caracteres.")
    .max(80, "El nombre no puede superar 80 caracteres."),
  telefono: z
    .string()
    .trim()
    .max(15, "El teléfono no puede superar 15 caracteres.")
    .optional()
    .nullable(),
  id_comunidad: z.coerce
    .number()
    .int()
    .positive("Selecciona una comunidad."),
  activo: z.boolean().default(true),
});

export const esquemaTemporada = z
  .object({
    nombre: z
      .string()
      .trim()
      .min(2, "El nombre debe tener al menos 2 caracteres.")
      .max(60, "El nombre no puede superar 60 caracteres."),
    fecha_inicio: z
      .string()
      .regex(FECHA_ISO, "Fecha de inicio inválida (AAAA-MM-DD)."),
    fecha_fin: z
      .string()
      .regex(FECHA_ISO, "Fecha de fin inválida (AAAA-MM-DD)."),
    activo: z.boolean().default(true),
  })
  .refine((d) => d.fecha_fin > d.fecha_inicio, {
    message: "La fecha de fin debe ser estrictamente posterior a la fecha de inicio.",
    path: ["fecha_fin"],
  });

export const esquemaVehiculo = z.object({
  placa: z
    .string()
    .trim()
    .min(2, "La característica o placa debe tener al menos 2 caracteres.")
    .max(80, "La característica o placa no puede superar 80 caracteres."),
  capacidad_kg: z.coerce
    .number()
    .positive("La capacidad debe ser mayor a 0 kg."),
  costo_por_km: z.coerce
    .number()
    .positive("El costo referencial por km debe ser mayor a 0 Bs."),
  estado: z.enum(["disponible", "en_ruta", "mantenimiento"]),
  tipo_combustible: z.enum(["diesel", "gasolina", "gnv", "electrico"]),
  consumo_litros_100km: z.coerce
    .number()
    .positive("El consumo (L/100km) debe ser mayor a 0."),
  activo: z.boolean().default(true),
});

export const esquemaDistancia = z
  .object({
    id_origen: z.coerce.number().int().positive("Selecciona comunidad de origen."),
    id_destino: z.coerce.number().int().positive("Selecciona comunidad de destino."),
    distancia_km: z.coerce
      .number()
      .positive("La distancia vial debe ser mayor a 0 km."),
    tiempo_min: z.coerce
      .number()
      .int()
      .positive("El tiempo estimado debe ser mayor a 0 min.")
      .optional()
      .nullable(),
  })
  .refine((d) => d.id_origen !== d.id_destino, {
    message: "El origen y el destino deben ser comunidades distintas.",
    path: ["id_destino"],
  });

export const esquemaCarga = z.object({
  id_productor: z.coerce.number().int().positive("Selecciona un productor."),
  id_temporada: z.coerce.number().int().positive("Selecciona una temporada."),
  id_comunidad_recogida: z.coerce
    .number()
    .int()
    .positive("Selecciona el lugar de recogida."),
  cantidad_kg: z.coerce
    .number()
    .positive("La cantidad debe ser mayor a 0 kg."),
  fecha_disponible: z
    .string()
    .regex(FECHA_ISO, "Fecha disponible inválida (AAAA-MM-DD)."),
  observaciones: z
    .string()
    .trim()
    .max(500, "Las observaciones no pueden superar 500 caracteres.")
    .optional()
    .nullable(),
});

export const esquemaMiProductor = z.object({
  ci: z
    .string()
    .trim()
    .min(5, "El CI debe tener al menos 5 caracteres.")
    .max(15, "El CI no puede superar 15 caracteres."),
  nombre: z
    .string()
    .trim()
    .min(2, "El nombre debe tener al menos 2 caracteres.")
    .max(80, "El nombre no puede superar 80 caracteres."),
  telefono: z
    .string()
    .trim()
    .max(15, "El teléfono no puede superar 15 caracteres.")
    .optional()
    .nullable(),
  id_comunidad: z.coerce
    .number()
    .int()
    .positive("Selecciona una comunidad."),
});

export const esquemaVehiculoPropio = z
  .object({
    placa: z
      .string()
      .trim()
      .min(2, "La característica o placa debe tener al menos 2 caracteres.")
      .max(80, "La característica o placa no puede superar 80 caracteres."),
    capacidad_kg: z.coerce
      .number()
      .positive("La capacidad debe ser mayor a 0 kg."),
    estado: z.enum(["disponible", "en_ruta", "mantenimiento"]),
    tipo_vehiculo: z.enum([
      "camion",
      "camioneta",
      "volquete",
      "motocicleta",
      "otro",
    ]),
    tipo_combustible: z.enum(["diesel", "gasolina", "gnv", "electrico"]),
    consumo_litros_100km: z.coerce
      .number()
      .positive("El consumo (L/100km) debe ser mayor a 0."),
    precio_combustible_litro: z.coerce
      .number()
      .nonnegative("El precio del combustible no puede ser negativo."),
    mantenimiento_por_km: z.coerce
      .number()
      .nonnegative("El mantenimiento por km no puede ser negativo."),
    costo_chofer_recorrido: z.coerce
      .number()
      .nonnegative("El pago del chofer no puede ser negativo."),
    costo_ayudantes_recorrido: z.coerce
      .number()
      .nonnegative("El pago por ayudante no puede ser negativo."),
    cantidad_ayudantes: z.coerce
      .number()
      .int("La cantidad de ayudantes debe ser un número entero.")
      .min(0, "La cantidad de ayudantes no puede ser negativa.")
      .max(10, "La cantidad de ayudantes no puede superar 10."),
  })
  .refine(
    (d) =>
      d.precio_combustible_litro * (d.consumo_litros_100km / 100) +
        d.mantenimiento_por_km >
      0,
    {
      message:
        "El costo por km debe ser mayor a 0: declara precio de combustible o mantenimiento.",
      path: ["precio_combustible_litro"],
    }
  );

export const esquemaRutaProductor = z.object({
  id_vehiculo: z.coerce
    .number()
    .int()
    .positive("Selecciona un vehículo."),
  id_centro: z.coerce
    .number()
    .int()
    .positive("Selecciona un centro de acopio."),
  fecha: z
    .string()
    .regex(FECHA_ISO, "Fecha de ruta inválida (AAAA-MM-DD)."),
  ids_carga: z
    .array(z.coerce.number().int().positive())
    .min(1, "Selecciona al menos una carga pendiente.")
    .max(200, "Selecciona como máximo 200 cargas por ruta."),
});

export const esquemaOptimizacionProductor = z.object({
  id_temporada: z.coerce
    .number()
    .int()
    .positive("Selecciona una temporada."),
  id_centro: z.coerce
    .number()
    .int()
    .positive("Selecciona un centro de acopio."),
  fecha: z
    .string()
    .regex(FECHA_ISO, "Fecha de ruta inválida (AAAA-MM-DD)."),
});

export const esquemaConfiguracionCostos = z.object({
  nombre: z
    .string()
    .trim()
    .min(2, "El nombre debe tener al menos 2 caracteres.")
    .max(80, "El nombre no puede superar 80 caracteres."),
  precio_diesel_litro: z.coerce
    .number()
    .nonnegative("El precio de diésel no puede ser negativo."),
  precio_gasolina_litro: z.coerce
    .number()
    .nonnegative("El precio de gasolina no puede ser negativo."),
  precio_gnv_m3: z.coerce
    .number()
    .nonnegative("El precio de GNV no puede ser negativo."),
  mantenimiento_base_km: z.coerce
    .number()
    .nonnegative("El mantenimiento por km no puede ser negativo."),
  costo_chofer_recorrido: z.coerce
    .number()
    .nonnegative("El costo de chofer por viaje no puede ser negativo."),
  costo_ayudante_recorrido: z.coerce
    .number()
    .nonnegative("El costo por ayudante no puede ser negativo."),
  cantidad_ayudantes: z.coerce
    .number()
    .int("La cantidad de ayudantes debe ser un número entero.")
    .nonnegative("La cantidad de ayudantes no puede ser negativa."),
  activa: z.boolean().default(true),
});
