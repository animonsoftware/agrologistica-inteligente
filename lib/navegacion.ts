import type { RolUsuario } from "@/lib/types/dominio";

export interface ItemNavegacion {
  href: string;
  etiqueta: string;
  icono:
    | "dashboard"
    | "comunidades"
    | "centros"
    | "productores"
    | "temporadas"
    | "vehiculos"
    | "distancias"
    | "costos"
    | "cargas"
    | "optimizar"
    | "rutas"
    | "planes"
    | "reportes"
    | "administracion"
    | "historial"
    | "perfil";
}

export const NAVEGACION_ADMIN: ItemNavegacion[] = [
  { href: "/admin/dashboard", etiqueta: "Panel principal", icono: "dashboard" },
  { href: "/admin/comunidades", etiqueta: "Comunidades", icono: "comunidades" },
  { href: "/admin/centros", etiqueta: "Centros de acopio", icono: "centros" },
  { href: "/admin/productores", etiqueta: "Productores", icono: "productores" },
  { href: "/admin/temporadas", etiqueta: "Temporadas", icono: "temporadas" },
  { href: "/admin/vehiculos", etiqueta: "Vehículos", icono: "vehiculos" },
  { href: "/admin/distancias", etiqueta: "Distancias", icono: "distancias" },
  { href: "/admin/cargas", etiqueta: "Cargas", icono: "cargas" },
  { href: "/admin/rutas", etiqueta: "Rutas y mapa", icono: "rutas" },
  { href: "/admin/planes", etiqueta: "Historial de planes", icono: "planes" },
  { href: "/admin/reportes", etiqueta: "Reportes", icono: "reportes" },
  { href: "/admin/administracion", etiqueta: "Administración", icono: "administracion" },
];

export const NAVEGACION_USUARIO: ItemNavegacion[] = [
  { href: "/usuario/dashboard", etiqueta: "Mi panel", icono: "dashboard" },
  { href: "/usuario/cargas", etiqueta: "Mis cargas", icono: "cargas" },
  { href: "/usuario/optimizar", etiqueta: "Optimizar rutas", icono: "optimizar" },
  { href: "/usuario/vehiculos", etiqueta: "Mis vehículos", icono: "vehiculos" },
  { href: "/usuario/rutas", etiqueta: "Rutas asignadas", icono: "rutas" },
  { href: "/usuario/distancias", etiqueta: "Distancias", icono: "distancias" },
  { href: "/usuario/centros", etiqueta: "Centros de acopio", icono: "centros" },
  { href: "/usuario/historial", etiqueta: "Historial", icono: "historial" },
  { href: "/usuario/perfil", etiqueta: "Mi perfil", icono: "perfil" },
];

export function obtenerNavegacionPorRol(rol: RolUsuario): ItemNavegacion[] {
  return rol === "administrador" ? NAVEGACION_ADMIN : NAVEGACION_USUARIO;
}
