import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { EncabezadoPagina } from "@/components/ui/EncabezadoPagina";
import { AlertaEstado } from "@/components/ui/AlertaEstado";
import {
  ModuloMisVehiculos,
  type VehiculoPropio,
} from "@/components/modulos/ModuloMisVehiculos";

type TarifaVehiculo = {
  precio_combustible_litro: number | string | null;
  mantenimiento_por_km: number | string | null;
  costo_chofer_recorrido: number | string | null;
  costo_ayudantes_recorrido: number | string | null;
  cantidad_ayudantes: number | string | null;
};

export default async function MisVehiculosPage() {
  const perfil = await getCurrentProfile();
  if (!perfil) redirect("/login?next=/usuario/vehiculos");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vehiculo")
    .select(
      "id_vehiculo, placa, capacidad_kg, costo_por_km, estado, tipo_vehiculo, tipo_combustible, consumo_litros_100km, activo, vehiculo_tarifa(precio_combustible_litro, mantenimiento_por_km, costo_chofer_recorrido, costo_ayudantes_recorrido, cantidad_ayudantes)"
    )
    .eq("owner_id", perfil.id)
    .order("placa");

  const registros: VehiculoPropio[] = error
    ? []
    : (data ?? []).map((v) => {
        const relacion = v.vehiculo_tarifa as TarifaVehiculo | TarifaVehiculo[] | null;
        const tarifa = Array.isArray(relacion) ? (relacion[0] ?? null) : relacion;

        return {
          id_vehiculo: v.id_vehiculo,
          placa: v.placa,
          capacidad_kg: Number(v.capacidad_kg),
          costo_por_km: Number(v.costo_por_km),
          estado: v.estado as VehiculoPropio["estado"],
          tipo_vehiculo: (v.tipo_vehiculo ?? "camion") as VehiculoPropio["tipo_vehiculo"],
          tipo_combustible: (v.tipo_combustible ??
            "diesel") as VehiculoPropio["tipo_combustible"],
          consumo_litros_100km: Number(v.consumo_litros_100km ?? 12),
          activo: v.activo ?? true,
          precio_combustible_litro:
            tarifa?.precio_combustible_litro !== null &&
            tarifa?.precio_combustible_litro !== undefined
              ? Number(tarifa.precio_combustible_litro)
              : null,
          mantenimiento_por_km: Number(tarifa?.mantenimiento_por_km ?? 0),
          costo_chofer_recorrido: Number(tarifa?.costo_chofer_recorrido ?? 0),
          costo_ayudantes_recorrido: Number(tarifa?.costo_ayudantes_recorrido ?? 0),
          cantidad_ayudantes: Number(tarifa?.cantidad_ayudantes ?? 0),
        };
      });

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Mis vehículos"
        descripcion="Registra tus vehículos y sus costos variables. Los vehículos disponibles y activos entran a la flota que usa el optimizador de rutas."
      />

      <AlertaEstado
        tipo="info"
        titulo="Cómo se usan tus costos"
        mensaje="Solo tú registras y ajustas tus vehículos y sus costos; el administrador los consulta para planificar. El costo de combustible se calcula como precio por litro × consumo (L/100km). El mantenimiento se cobra por km recorrido. El pago de chofer y de cada ayudante se suma por viaje."
      />

      {error ? (
        <AlertaEstado
          tipo="error"
          titulo="Error al cargar tus vehículos"
          mensaje="No se pudo consultar tu flota. Verifica que la migración 19 esté ejecutada y que la sesión siga activa."
        />
      ) : null}

      <ModuloMisVehiculos registros={registros} />
    </div>
  );
}
