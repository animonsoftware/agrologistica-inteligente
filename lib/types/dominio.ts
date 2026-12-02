/**
 * Tipos base del dominio AgroLogística Inteligente.
 * Reflejan las nueve tablas principales del modelo relacional y las tablas auxiliares.
 */

export type RolUsuario = "administrador" | "usuario";

export type EstadoVehiculo = "disponible" | "en_ruta" | "mantenimiento";

export type EstadoRuta = "planificada" | "en_curso" | "completada";

export type EstadoCarga = "pendiente" | "asignada" | "recogida";

export interface Comunidad {
  id_comunidad: number;
  nombre: string;
  latitud: number;
  longitud: number;
  region?: string | null;
  zona?: string | null;
}

export interface CentroAcopio {
  id_centro: number;
  nombre: string;
  direccion: string | null;
  id_comunidad: number;
}

export interface Productor {
  id_productor: number;
  ci: string;
  nombre: string;
  telefono: string | null;
  id_comunidad: number;
}

export interface Temporada {
  id_temporada: number;
  nombre: string;
  fecha_inicio: string;
  fecha_fin: string;
}

export interface Vehiculo {
  id_vehiculo: number;
  placa: string;
  capacidad_kg: number;
  costo_por_km: number;
  estado: EstadoVehiculo;
}

export interface VehiculoTarifa {
  id_vehiculo: number;
  combustible_por_km: number;
  mantenimiento_por_km: number;
  costo_chofer_recorrido: number;
  costo_ayudantes_recorrido: number;
}

export interface Distancia {
  id_distancia: number;
  id_origen: number;
  id_destino: number;
  distancia_km: number;
  tiempo_min: number | null;
}

export interface Ruta {
  id_ruta: number;
  fecha: string;
  distancia_total_km: number;
  costo_total: number;
  estado: EstadoRuta;
  id_vehiculo: number;
  id_centro: number;
}

export interface Carga {
  id_carga: number;
  cantidad_kg: number;
  fecha_disponible: string;
  estado: EstadoCarga;
  id_productor: number;
  id_temporada: number;
  id_ruta: number | null;
}

export interface Visita {
  id_ruta: number;
  id_comunidad: number;
  orden: number;
}
