import { createClient } from "@/lib/supabase/server";
import { EncabezadoPagina } from "@/components/ui/EncabezadoPagina";
import { AlertaEstado } from "@/components/ui/AlertaEstado";
import { ModuloVehiculos } from "@/components/modulos/ModuloVehiculos";

export default async function VehiculosPage() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vehiculo")
    .select("id_vehiculo, placa, capacidad_kg, costo_por_km, estado, tipo_combustible, consumo_litros_100km, activo")
    .order("placa");

  const registros = error
    ? []
    : (data ?? []).map((v) => ({
        id_vehiculo: v.id_vehiculo,
        placa: v.placa,
        capacidad_kg: Number(v.capacidad_kg),
        costo_por_km: Number(v.costo_por_km),
        estado: v.estado as "disponible" | "en_ruta" | "mantenimiento",
        tipo_combustible: (v.tipo_combustible ?? "diesel") as "diesel" | "gasolina" | "gnv" | "electrico",
        consumo_litros_100km: Number(v.consumo_litros_100km ?? 12),
        activo: v.activo ?? true,
      }));

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Flota vehicular"
        descripcion="Gestión de vehículos, capacidad en kg, consumo L/100km y estado operativo."
      />
      {error ? (
        <AlertaEstado tipo="error" titulo="Error al cargar vehículos" mensaje="No se pudo consultar public.vehiculo." />
      ) : null}
      <ModuloVehiculos registros={registros} />
    </div>
  );
}
