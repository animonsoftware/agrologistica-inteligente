import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { EncabezadoPagina } from "@/components/ui/EncabezadoPagina";
import { TarjetaEstadistica } from "@/components/ui/TarjetaEstadistica";
import { EstadoVacio } from "@/components/ui/EstadoVacio";
import {
  ResultadoPlanDetallado,
  type EstadoPlanPersistido,
} from "@/components/optimizacion/ResultadoPlanDetallado";
import type { EntradaSolver, SalidaSolver } from "@/lib/validations/optimizer";
import { MapPin, Package, Route, Truck } from "lucide-react";

export default async function AdminDashboardPage() {
  const supabase = await createClient();

  const [
    { count: totalCargas },
    { count: totalVehiculos },
    { count: totalComunidades },
    { count: totalRutas },
    { data: kgData },
    { data: ultimoPlan },
    { data: comunidades },
  ] = await Promise.all([
    supabase.from("carga").select("*", { count: "exact", head: true }).eq("estado", "pendiente"),
    supabase.from("vehiculo").select("*", { count: "exact", head: true }).eq("estado", "disponible"),
    supabase.from("comunidad").select("*", { count: "exact", head: true }),
    supabase.from("ruta").select("*", { count: "exact", head: true }).eq("estado", "planificada"),
    supabase.from("carga").select("cantidad_kg").eq("estado", "pendiente"),
    supabase
      .from("plan_optimizacion")
      .select("id_plan, fecha_plan, algoritmo, es_optima, estado, entrada_json, salida_json, creado_en")
      .order("creado_en", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from("comunidad").select("id_comunidad, nombre, latitud, longitud"),
  ]);

  const totalKg = (kgData ?? []).reduce((s, c) => s + c.cantidad_kg, 0);

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Panel de administración"
        descripcion="Resumen operativo de recolección, flota, cargas pendientes y último plan del optimizador."
        accion={
          <Link
            href="/admin/optimizar"
            className="rounded-lg bg-forest px-4 py-2 text-sm font-semibold text-white hover:bg-forest-dark"
          >
            Ir al optimizador
          </Link>
        }
      />

      <section aria-label="Indicadores generales" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <TarjetaEstadistica
          titulo="Cargas pendientes"
          valor={totalKg}
          unidad="kg"
          descripcion={`${totalCargas ?? 0} declaraciones sin asignar`}
          icono={<Package className="h-5 w-5" />}
        />
        <TarjetaEstadistica
          titulo="Vehículos disponibles"
          valor={totalVehiculos ?? 0}
          descripcion="Flota habilitada para ruta"
          icono={<Truck className="h-5 w-5" />}
        />
        <TarjetaEstadistica
          titulo="Comunidades activas"
          valor={totalComunidades ?? 0}
          descripcion="Con registro geográfico"
          icono={<MapPin className="h-5 w-5" />}
        />
        <TarjetaEstadistica
          titulo="Rutas planificadas"
          valor={totalRutas ?? 0}
          descripcion="Pendientes de cierre"
          icono={<Route className="h-5 w-5" />}
        />
      </section>

      {ultimoPlan && ultimoPlan.entrada_json && ultimoPlan.salida_json ? (
        <ResultadoPlanDetallado
          entrada={ultimoPlan.entrada_json as unknown as EntradaSolver}
          salida={ultimoPlan.salida_json as unknown as SalidaSolver}
          coordenadas={(comunidades ?? []).map((c) => ({
            id_comunidad: c.id_comunidad,
            nombre: c.nombre,
            latitud: Number(c.latitud),
            longitud: Number(c.longitud),
          }))}
          idPlan={ultimoPlan.id_plan}
          estadoPlan={
            (ultimoPlan.estado as EstadoPlanPersistido | undefined) ?? "borrador"
          }
        />
      ) : (
        <EstadoVacio
          icono={<Route className="h-6 w-6" />}
          titulo="Sin planes de optimización guardados"
          mensaje="Ejecuta el optimizador CVRP y guarda un borrador para revisar aquí la explicación técnica, comparación heurística, mapa secuencial y aprobación."
        />
      )}
    </div>
  );
}
