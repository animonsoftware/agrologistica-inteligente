import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  CalendarCheck,
  MapPin,
  Package,
  PackageCheck,
  Route,
  Truck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { EncabezadoPagina } from "@/components/ui/EncabezadoPagina";
import { TarjetaEstadistica } from "@/components/ui/TarjetaEstadistica";
import { AlertaEstado } from "@/components/ui/AlertaEstado";
import { EstadoVacio } from "@/components/ui/EstadoVacio";

const esquemaResumen = z.object({
  perfil: z.object({
    nombre: z.string().nullable(),
    id_productor: z.number().int().nullable(),
  }),
  productor: z
    .object({
      nombre: z.string(),
      comunidad: z.string().nullable(),
      ci: z.string().nullable().optional().default(null),
      telefono: z.string().nullable().optional().default(null),
      region: z.string().nullable().optional().default(null),
      zona: z.string().nullable().optional().default(null),
      activo: z.boolean().optional().default(true),
    })
    .nullable(),
  temporada_activa: z
    .object({
      nombre: z.string(),
    })
    .nullable(),
  cargas: z.object({
    pendientes: z.coerce.number(),
    asignadas: z.coerce.number(),
    recogidas: z.coerce.number(),
    kg_pendientes: z.coerce.number(),
    kg_asignadas: z.coerce.number(),
    kg_recogidas: z.coerce.number(),
    kg_totales: z.coerce.number(),
    totales: z.coerce.number(),
  }),
  rutas: z.object({
    asignadas: z.coerce.number(),
    ultima: z
      .object({
        id_ruta: z.number().int(),
        fecha: z.string(),
        estado: z.string(),
        distancia_total_km: z.coerce.number(),
        costo_total: z.coerce.number(),
      })
      .nullable(),
  }),
  flota: z.object({
    disponibles: z.coerce.number(),
  }),
  matriz: z.object({
    distancias: z.coerce.number(),
  }),
});

type ResumenProductor = z.infer<typeof esquemaResumen>;

function formatearBs(valor: number): string {
  return valor.toLocaleString("es-BO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function fechaLegible(fecha: string): string {
  const fechaDate = new Date(`${fecha}T00:00:00`);
  return Number.isNaN(fechaDate.getTime())
    ? fecha
    : fechaDate.toLocaleDateString("es-BO");
}

export default async function UsuarioDashboardPage() {
  const perfilSesion = await getCurrentProfile();
  if (!perfilSesion) redirect("/login?next=/usuario/dashboard");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("resumen_productor");

  let resumen: ResumenProductor | null = null;
  if (!error) {
    const validado = esquemaResumen.safeParse(data);
    if (validado.success) {
      resumen = validado.data;
    }
  }

  const alertasIncompletas: string[] = [];
  if (resumen && (resumen.perfil.id_productor === null || !resumen.productor)) {
    alertasIncompletas.push(
      "Tu perfil aún no tiene un registro de productor; completa tu CI y comunidad en Mi perfil."
    );
  } else if (
    resumen?.productor &&
    (resumen.productor.ci === null || resumen.productor.comunidad === null)
  ) {
    alertasIncompletas.push(
      "Completa tu CI y tu comunidad en Mi perfil para declarar cargas y entrar en la planificación de rutas."
    );
  }
  if (resumen && !resumen.temporada_activa) {
    alertasIncompletas.push("No existe una temporada de zafra activa registrada.");
  }
  if (resumen && resumen.flota.disponibles === 0) {
    alertasIncompletas.push("No hay vehículos disponibles en flota actualmente.");
  }
  if (resumen && resumen.matriz.distancias === 0) {
    alertasIncompletas.push(
      "La matriz de distancias viales está vacía; aún no es posible planificar rutas."
    );
  }

  const ultimaRuta = resumen?.rutas.ultima ?? null;

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo={`Panel de productor${resumen?.perfil.nombre ? ` — ${resumen.perfil.nombre}` : ""}`}
        descripcion="Resumen de tus cargas de castaña amazónica, temporada activa y últimas rutas."
        accion={
          <Link
            href="/usuario/cargas"
            className="inline-flex items-center justify-center rounded-lg bg-forest-dark px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-forest"
          >
            Declarar nueva carga
          </Link>
        }
      />

      <AlertaEstado
        tipo="info"
        titulo="Tus datos, tus decisiones"
        mensaje="Tú declaras tus cargas, registras tus vehículos con sus costos y puedes optimizar tus propias rutas. El administrador supervisa la operación, pero no puede modificar tus cantidades, tus datos personales ni tus tarifas."
      />

      {error || (data && !resumen) ? (
        <AlertaEstado
          tipo="error"
          titulo={error ? "Error al consultar tu resumen" : "Resumen con formato inesperado"}
          mensaje={
            error
              ? "No se pudo obtener tu información desde Supabase. Verifica la conexión o la migración 17."
              : "Supabase devolvió un resumen que no cumple el formato esperado. Vuelve a ejecutar sql/17_gestion_usuarios_administrador.sql para actualizar resumen_productor()."
          }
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
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
      >
        <TarjetaEstadistica
          titulo="Kg declarados"
          valor={resumen ? resumen.cargas.kg_totales.toLocaleString("es-BO") : null}
          unidad="kg"
          descripcion={
            resumen
              ? `${resumen.cargas.totales} declaraciones registradas`
              : "Sin datos"
          }
          icono={<Package className="h-5 w-5" />}
        />
        <TarjetaEstadistica
          titulo="Kg pendientes"
          valor={resumen ? resumen.cargas.kg_pendientes.toLocaleString("es-BO") : null}
          unidad="kg"
          descripcion={
            resumen
              ? `${resumen.cargas.pendientes} cargas sin asignar`
              : "Sin datos"
          }
          icono={<Package className="h-5 w-5" />}
        />
        <TarjetaEstadistica
          titulo="Kg recolectados"
          valor={resumen ? resumen.cargas.kg_recogidas.toLocaleString("es-BO") : null}
          unidad="kg"
          descripcion={
            resumen
              ? `${resumen.cargas.recogidas} cargas recogidas`
              : "Sin datos"
          }
          icono={<PackageCheck className="h-5 w-5" />}
        />
        <TarjetaEstadistica
          titulo="Comunidad asignada"
          valor={resumen?.productor?.comunidad ?? null}
          descripcion={
            resumen?.productor
              ? [resumen.productor.region, resumen.productor.zona]
                  .filter(Boolean)
                  .join(" · ") || resumen.productor.nombre
              : "Sin vincular"
          }
          icono={<MapPin className="h-5 w-5" />}
        />
        <TarjetaEstadistica
          titulo="Cargas asignadas"
          valor={resumen?.cargas.asignadas ?? null}
          descripcion={
            resumen
              ? `${resumen.cargas.kg_asignadas.toLocaleString("es-BO")} kg en rutas planificadas`
              : "Sin datos"
          }
          icono={<Truck className="h-5 w-5" />}
        />
        <TarjetaEstadistica
          titulo="Última ruta"
          valor={ultimaRuta ? fechaLegible(ultimaRuta.fecha) : null}
          descripcion={
            ultimaRuta
              ? `${ultimaRuta.estado} · Bs ${formatearBs(ultimaRuta.costo_total)} · ${ultimaRuta.distancia_total_km.toFixed(1)} km`
              : "Sin rutas asignadas"
          }
          icono={<CalendarCheck className="h-5 w-5" />}
        />
      </section>

      {!ultimaRuta ? (
        <EstadoVacio
          icono={<Route className="h-6 w-6" />}
          titulo="Sin rutas asignadas por el momento"
          mensaje="Optimiza tus cargas pendientes con tus vehículos o espera a que se registre una ruta que incluya tus cargas declaradas."
          accion={
            <Link
              href="/usuario/optimizar"
              className="inline-flex items-center justify-center rounded-lg bg-forest-dark px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-forest"
            >
              Optimizar mis rutas
            </Link>
          }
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
            <li
              key={ultimaRuta.id_ruta}
              className="flex items-center justify-between gap-3 rounded-xl border border-castana/15 bg-white px-4 py-3 text-sm shadow-sm"
            >
              <div>
                <p className="font-semibold text-forest-dark">
                  {fechaLegible(ultimaRuta.fecha)}
                </p>
                <p className="text-xs text-forest-dark/70">
                  {ultimaRuta.distancia_total_km.toFixed(1)} km · Bs{" "}
                  {formatearBs(ultimaRuta.costo_total)}
                </p>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  ultimaRuta.estado === "completada"
                    ? "bg-leaf/15 text-forest-dark"
                    : ultimaRuta.estado === "en_curso"
                      ? "bg-blue-100 text-blue-900"
                      : "bg-amber-100 text-amber-900"
                }`}
              >
                {ultimaRuta.estado}
              </span>
            </li>
          </ul>
        </section>
      )}
    </div>
  );
}
