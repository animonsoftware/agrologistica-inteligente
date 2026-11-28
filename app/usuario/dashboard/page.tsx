import { redirect } from "next/navigation";
import Link from "next/link";
import {
  CalendarCheck,
  Coins,
  MapPin,
  Package,
  Route,
  Truck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { EncabezadoPagina } from "@/components/ui/EncabezadoPagina";
import { TarjetaEstadistica } from "@/components/ui/TarjetaEstadistica";
import { AlertaEstado } from "@/components/ui/AlertaEstado";
import { EstadoVacio } from "@/components/ui/EstadoVacio";

function formatearBs(valor: number): string {
  return valor.toLocaleString("es-BO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export default async function UsuarioDashboardPage() {
  const perfil = await getCurrentProfile();
  if (!perfil) redirect("/login?next=/usuario/dashboard");

  const supabase = await createClient();

  const [
    { data: cargas, error: errCargas },
    { data: comunidadesConProd, error: errProd },
    { count: vehiculosDisponibles, error: errVeh },
    { data: ultimoPlan },
    { data: rutasRecientes, error: errRutas },
    { count: totalTemporadas },
    { count: totalDistancias },
    { count: totalComunidades },
  ] = await Promise.all([
    supabase
      .from("carga")
      .select("id_carga, cantidad_kg, estado, id_productor, fecha_disponible")
      .order("fecha_disponible", { ascending: false }),
    supabase
      .from("carga")
      .select("productor(id_comunidad)")
      .eq("estado", "pendiente"),
    supabase
      .from("vehiculo")
      .select("*", { count: "exact", head: true })
      .eq("estado", "disponible"),
    supabase
      .from("plan_optimizacion")
      .select("id_plan, fecha_generacion, algoritmo, costo_total, distancia_total_km")
      .order("fecha_generacion", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("ruta")
      .select("id_ruta, fecha, distancia_total_km, costo_total, estado")
      .order("fecha", { ascending: false })
      .limit(5),
    supabase.from("temporada").select("*", { count: "exact", head: true }),
    supabase.from("distancia").select("*", { count: "exact", head: true }),
    supabase.from("comunidad").select("*", { count: "exact", head: true }),
  ]);

  const hayErrorLectura = Boolean(errCargas || errProd || errVeh || errRutas);

  const totalKgPendientes = (cargas ?? [])
    .filter((c) => c.estado === "pendiente")
    .reduce((sum, c) => sum + Number(c.cantidad_kg), 0);

  const idsComunidadesActivas = new Set<number>();
  for (const fila of comunidadesConProd ?? []) {
    const prod = Array.isArray(fila.productor)
      ? fila.productor[0]
      : fila.productor;
    if (prod && typeof prod.id_comunidad === "number") {
      idsComunidadesActivas.add(prod.id_comunidad);
    }
  }

  const fechaUltimoPlan = ultimoPlan?.fecha_generacion
    ? new Date(ultimoPlan.fecha_generacion).toLocaleDateString("es-BO")
    : (rutasRecientes?.[0]?.fecha ?? null);

  const costoEstimado: number | null =
    typeof ultimoPlan?.costo_total === "number"
      ? Number(ultimoPlan.costo_total)
      : typeof rutasRecientes?.[0]?.costo_total === "number"
        ? Number(rutasRecientes[0].costo_total)
        : null;

  // Alertas de datos incompletos reales
  const alertasIncompletas: string[] = [];
  if (perfil.id_productor === null) {
    alertasIncompletas.push(
      "Tu perfil aún no está vinculado a un registro de productor; solicita al administrador asociar tu CI/comunidad."
    );
  }
  if ((totalTemporadas ?? 0) === 0) {
    alertasIncompletas.push("No existe una temporada de zafra registrada.");
  }
  if ((vehiculosDisponibles ?? 0) === 0) {
    alertasIncompletas.push("No hay vehículos disponibles en flota actualmente.");
  }
  if ((totalComunidades ?? 0) > 1 && (totalDistancias ?? 0) === 0) {
    alertasIncompletas.push(
      "La matriz de distancias viales está vacía; aún no es posible planificar rutas."
    );
  }

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo={`Panel de productor${perfil.nombre ? ` — ${perfil.nombre}` : ""}`}
        descripcion="Resumen de tus cargas de castaña amazónica, estado de la flota regional y último plan calculado."
        accion={
          <Link
            href="/usuario/cargas"
            className="inline-flex items-center justify-center rounded-lg bg-forest-dark px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-forest"
          >
            Declarar nueva carga
          </Link>
        }
      />

      {hayErrorLectura ? (
        <AlertaEstado
          tipo="error"
          titulo="Error parcial al consultar datos"
          mensaje="No se pudieron cargar algunos indicadores desde Supabase. Verifica la conexión o permisos RLS."
        />
      ) : null}

      {alertasIncompletas.length > 0 ? (
        <AlertaEstado
          tipo="advertencia"
          titulo="Datos incompletos detectados"
          mensaje={alertasIncompletas.join(" ")}
        />
      ) : null}

      <section
        aria-label="Indicadores del productor"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5"
      >
        <TarjetaEstadistica
          titulo="Kg pendientes"
          valor={totalKgPendientes.toLocaleString("es-BO")}
          unidad="kg"
          descripcion={`${(cargas ?? []).length} declaraciones registradas`}
          icono={<Package className="h-5 w-5" />}
        />
        <TarjetaEstadistica
          titulo="Comunidades con producción"
          valor={idsComunidadesActivas.size}
          descripcion="Con carga pendiente"
          icono={<MapPin className="h-5 w-5" />}
        />
        <TarjetaEstadistica
          titulo="Vehículos disponibles"
          valor={vehiculosDisponibles ?? 0}
          descripcion="Flota habilitada en región"
          icono={<Truck className="h-5 w-5" />}
        />
        <TarjetaEstadistica
          titulo="Último plan"
          valor={fechaUltimoPlan}
          descripcion={
            ultimoPlan?.algoritmo
              ? ultimoPlan.algoritmo
              : "Sin planes generados"
          }
          icono={<CalendarCheck className="h-5 w-5" />}
        />
        <TarjetaEstadistica
          titulo="Costo estimado"
          valor={costoEstimado !== null ? formatearBs(costoEstimado) : null}
          unidad={costoEstimado !== null ? "Bs" : undefined}
          descripcion={
            ultimoPlan
              ? `${Number(ultimoPlan.distancia_total_km).toFixed(1)} km totales`
              : "Calculado al optimizar"
          }
          icono={<Coins className="h-5 w-5" />}
        />
      </section>

      {(rutasRecientes ?? []).length === 0 ? (
        <EstadoVacio
          icono={<Route className="h-6 w-6" />}
          titulo="Sin rutas asignadas por el momento"
          mensaje="Cuando el administrador genere un plan de recolección que incluya tus cargas declaradas, podrás seguir su estado aquí."
        />
      ) : (
        <section aria-label="Rutas recientes" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-forest-dark">
              Rutas recientes del sistema
            </h2>
            <Link
              href="/usuario/rutas"
              className="text-xs font-semibold text-castana hover:underline"
            >
              Ver todas
            </Link>
          </div>
          <ul className="grid gap-2 sm:grid-cols-2">
            {(rutasRecientes ?? []).map((r) => (
              <li
                key={r.id_ruta}
                className="flex items-center justify-between gap-3 rounded-xl border border-castana/15 bg-white px-4 py-3 text-sm shadow-sm"
              >
                <div>
                  <p className="font-semibold text-forest-dark">{r.fecha}</p>
                  <p className="text-xs text-forest-dark/70">
                    {Number(r.distancia_total_km).toFixed(1)} km · Bs{" "}
                    {formatearBs(Number(r.costo_total))}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    r.estado === "completada"
                      ? "bg-leaf/15 text-forest-dark"
                      : r.estado === "en_curso"
                        ? "bg-blue-100 text-blue-900"
                        : "bg-amber-100 text-amber-900"
                  }`}
                >
                  {r.estado}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
