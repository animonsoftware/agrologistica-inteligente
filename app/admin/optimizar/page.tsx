import { createClient } from "@/lib/supabase/server";
import { EncabezadoPagina } from "@/components/ui/EncabezadoPagina";
import { PanelOptimizar } from "@/components/optimizacion/PanelOptimizar";
import { AlertaEstado } from "@/components/ui/AlertaEstado";

export default async function OptimizarPage() {
  const supabase = await createClient();

  const [
    { data: temporadas },
    { data: centros },
    { data: vehiculos },
    { data: cargas },
    { data: comunidades },
    { data: distancias },
    { data: configuracion },
  ] = await Promise.all([
    supabase.from("temporada").select("id_temporada, nombre, fecha_inicio, fecha_fin").eq("activo", true).order("fecha_inicio", { ascending: false }),
    supabase.from("centro_acopio").select("id_centro, nombre, id_comunidad, comunidad(latitud, longitud)").eq("activo", true),
    supabase.from("vehiculo").select("id_vehiculo, placa, capacidad_kg, estado, tipo_combustible, consumo_litros_100km, vehiculo_tarifa(combustible_por_km, mantenimiento_por_km, costo_chofer_recorrido, costo_ayudantes_recorrido)").eq("estado", "disponible").eq("activo", true),
    supabase.from("carga").select("id_carga, cantidad_kg, id_productor, id_temporada, estado, productor(id_comunidad)").eq("estado", "pendiente"),
    supabase.from("comunidad").select("id_comunidad, nombre, latitud, longitud").eq("activo", true),
    supabase.from("distancia").select("id_origen, id_destino, distancia_km"),
    supabase.from("configuracion_costos").select("id_config, nombre, precio_diesel_litro, mantenimiento_base_km, costo_chofer_recorrido, costo_ayudante_recorrido, cantidad_ayudantes").eq("activa", true).limit(1).maybeSingle(),
  ]);

  const cargasOptimizables = (cargas ?? []).flatMap((c) => {
    const prod = Array.isArray(c.productor) ? c.productor[0] : c.productor;
    const idComunidad = (prod as { id_comunidad: number | null } | null)
      ?.id_comunidad;
    if (idComunidad === null || idComunidad === undefined) return [];
    return [
      {
        id_carga: c.id_carga,
        cantidad_kg: c.cantidad_kg,
        id_productor: c.id_productor,
        id_temporada: c.id_temporada,
        id_comunidad: idComunidad,
      },
    ];
  });
  const cargasSinComunidad = (cargas ?? []).length - cargasOptimizables.length;

  const sinTemporadas = !temporadas || temporadas.length === 0;
  const sinCentros = !centros || centros.length === 0;
  const sinVehiculos = !vehiculos || vehiculos.length === 0;
  const sinCargas = cargasOptimizables.length === 0;
  const sinConfig = !configuracion;

  const bloqueado = sinTemporadas || sinCentros || sinVehiculos || sinCargas || sinConfig;

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Optimizador CVRP"
        descripcion="Planifica rutas con solver MILP (HiGHS) y baseline heurístico (Clarke-Wright + 2-opt). Guarda borradores sin modificar las cargas hasta su aprobación."
      />

      {sinConfig ? (
        <AlertaEstado
          tipo="error"
          titulo="Sin configuración de costos activa"
          mensaje="Ve al módulo Costos y asegúrate de que haya una configuración con activa = true."
        />
      ) : null}
      {sinVehiculos ? (
        <AlertaEstado
          tipo="advertencia"
          titulo="Sin vehículos disponibles"
          mensaje="Registra vehículos con estado 'disponible' antes de ejecutar el optimizador."
        />
      ) : null}
      {cargasSinComunidad > 0 ? (
        <AlertaEstado
          tipo="advertencia"
          titulo="Cargas excluidas del optimizador"
          mensaje={`${cargasSinComunidad} carga(s) pendiente(s) no se incluyen porque su productor aún no tiene comunidad asignada. El productor debe completar su perfil en /usuario/perfil.`}
        />
      ) : null}
      {sinCargas ? (
        <AlertaEstado
          tipo="info"
          titulo="Sin cargas pendientes"
          mensaje="No hay cargas en estado 'pendiente' con comunidad de productor definida. Añade cargas antes de optimizar."
        />
      ) : null}

      <PanelOptimizar
        temporadas={temporadas ?? []}
        centros={(centros ?? []).map((c) => ({
          id_centro: c.id_centro,
          nombre: c.nombre,
          id_comunidad: c.id_comunidad,
        }))}
        vehiculos={(vehiculos ?? []).map((v) => {
          const t = Array.isArray(v.vehiculo_tarifa) ? v.vehiculo_tarifa[0] : v.vehiculo_tarifa;
          return {
            id_vehiculo: v.id_vehiculo,
            placa: v.placa,
            capacidad_kg: v.capacidad_kg,
            combustible_por_km: (t as { combustible_por_km: number } | null)?.combustible_por_km ?? 0,
            mantenimiento_por_km: (t as { mantenimiento_por_km: number } | null)?.mantenimiento_por_km ?? 0,
            costo_chofer_recorrido: (t as { costo_chofer_recorrido: number } | null)?.costo_chofer_recorrido ?? 0,
            costo_ayudantes_recorrido: (t as { costo_ayudantes_recorrido: number } | null)?.costo_ayudantes_recorrido ?? 0,
          };
        })}
        cargas={cargasOptimizables}
        comunidades={comunidades ?? []}
        distancias={(distancias ?? []).map((d) => ({
          id_origen: d.id_origen,
          id_destino: d.id_destino,
          distancia_km: d.distancia_km,
        }))}
        idConfigActiva={configuracion?.id_config ?? null}
        bloqueado={bloqueado}
      />
    </div>
  );
}
