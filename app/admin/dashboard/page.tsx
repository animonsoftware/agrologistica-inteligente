import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { EncabezadoPagina } from "@/components/ui/EncabezadoPagina";
import { TarjetaEstadistica } from "@/components/ui/TarjetaEstadistica";
import { EstadoVacio } from "@/components/ui/EstadoVacio";
import { AlertaEstado } from "@/components/ui/AlertaEstado";
import {
  ResultadoPlanDetallado,
  type EstadoPlanPersistido,
} from "@/components/optimizacion/ResultadoPlanDetallado";
import {
  esquemaEntradaSolver,
  esquemaSalidaSolver,
  type EntradaSolver,
  type SalidaSolver,
} from "@/lib/validations/optimizer";
import { MapPin, Package, Route, Truck } from "lucide-react";

export default async function AdminDashboardPage() {
  const supabase = await createClient();

  const [
    cargasCountRes,
    vehiculosCountRes,
    comunidadesCountRes,
    rutasCountRes,
    kgRes,
    ultimoPlanRes,
    comunidadesRes,
  ] = await Promise.all([
    supabase.from("carga").select("*", { count: "exact", head: true }).eq("estado", "pendiente"),
    supabase
      .from("vehiculo")
      .select("*", { count: "exact", head: true })
      .eq("estado", "disponible")
      .eq("activo", true),
    supabase
      .from("comunidad")
      .select("*", { count: "exact", head: true })
      .eq("activo", true),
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

  const erroresConsulta = [
    cargasCountRes.error ? `Cargas pendientes: ${cargasCountRes.error.message}` : null,
    vehiculosCountRes.error ? `Vehículos disponibles: ${vehiculosCountRes.error.message}` : null,
    comunidadesCountRes.error ? `Comunidades: ${comunidadesCountRes.error.message}` : null,
    rutasCountRes.error ? `Rutas planificadas: ${rutasCountRes.error.message}` : null,
    kgRes.error ? `Cantidad pendiente: ${kgRes.error.message}` : null,
    ultimoPlanRes.error ? `Último plan: ${ultimoPlanRes.error.message}` : null,
    comunidadesRes.error ? `Coordenadas de comunidades: ${comunidadesRes.error.message}` : null,
  ].filter((e): e is string => Boolean(e));

  const totalCargas = cargasCountRes.count;
  const totalVehiculos = vehiculosCountRes.count;
  const totalComunidades = comunidadesCountRes.count;
  const totalRutas = rutasCountRes.count;
  const kgData = kgRes.data;
  const ultimoPlan = ultimoPlanRes.data;
  const comunidades = comunidadesRes.data;

  const totalKg = (kgData ?? []).reduce((s, c) => s + Number(c.cantidad_kg), 0);

  const entradaParseada = ultimoPlan?.entrada_json
    ? esquemaEntradaSolver.safeParse(ultimoPlan.entrada_json)
    : null;
  const salidaParseada = ultimoPlan?.salida_json
    ? esquemaSalidaSolver.safeParse(ultimoPlan.salida_json)
    : null;
  const planValido = Boolean(
    ultimoPlan && entradaParseada?.success && salidaParseada?.success
  );
  const erroresPlan: string[] = [];
  if (ultimoPlan && !entradaParseada?.success) {
    erroresPlan.push("El formato de entrada del último plan no es válido.");
  }
  if (ultimoPlan && !salidaParseada?.success) {
    erroresPlan.push("El formato de salida del último plan no es válido.");
  }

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

      {erroresConsulta.length > 0 ? (
        <AlertaEstado
          tipo="error"
          titulo="Error al cargar datos del panel"
          mensaje={erroresConsulta.join(" ")}
        />
      ) : null}

      {erroresPlan.length > 0 ? (
        <AlertaEstado
          tipo="advertencia"
          titulo="Último plan con datos inválidos"
          mensaje={`${erroresPlan.join(" ")} No se puede mostrar el detalle hasta corregir los datos.`}
        />
      ) : null}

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

      {planValido && entradaParseada?.success && salidaParseada?.success ? (
        <ResultadoPlanDetallado
          entrada={entradaParseada.data as EntradaSolver}
          salida={salidaParseada.data as SalidaSolver}
          coordenadas={(comunidades ?? []).map((c) => ({
            id_comunidad: c.id_comunidad,
            nombre: c.nombre,
            latitud: Number(c.latitud),
            longitud: Number(c.longitud),
          }))}
          idPlan={ultimoPlan!.id_plan}
          estadoPlan={
            (ultimoPlan!.estado as EstadoPlanPersistido | undefined) ?? "borrador"
          }
        />
      ) : !ultimoPlan ? (
        <EstadoVacio
          icono={<Route className="h-6 w-6" />}
          titulo="Sin planes de optimización guardados"
          mensaje="Ejecuta el optimizador CVRP y guarda un borrador para revisar aquí la explicación técnica, comparación heurística, mapa secuencial y aprobación."
        />
      ) : null}
    </div>
  );
}
