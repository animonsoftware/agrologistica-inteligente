import { createClient } from "@/lib/supabase/server";
import { EncabezadoPagina } from "@/components/ui/EncabezadoPagina";
import { EstadoVacio } from "@/components/ui/EstadoVacio";
import { AlertaEstado } from "@/components/ui/AlertaEstado";
import { PanelProductoresYComunidades } from "@/components/admin/PanelProductoresYComunidades";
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
import type {
  CargaDashboardCruda,
  ComunidadDashboardCruda,
} from "@/lib/admin/resumen_operativo";
import { Route } from "lucide-react";

export default async function AdminDashboardPage() {
  const supabase = await createClient();

  const [
    cargasRes,
    vehiculosCountRes,
    comunidadesRes,
    rutasCountRes,
    ultimoPlanRes,
  ] = await Promise.all([
    supabase
      .from("carga")
      .select(
        "id_carga, cantidad_kg, fecha_disponible, estado, id_productor, productor(id_productor, nombre, id_comunidad, comunidad(id_comunidad, nombre)), temporada(nombre), ruta(id_ruta, vehiculo(placa))"
      )
      .in("estado", ["pendiente", "asignada"])
      .order("cantidad_kg", { ascending: false }),
    supabase
      .from("vehiculo")
      .select("*", { count: "exact", head: true })
      .eq("estado", "disponible")
      .eq("activo", true),
    supabase
      .from("comunidad")
      .select("id_comunidad, nombre, latitud, longitud")
      .eq("activo", true)
      .order("nombre"),
    supabase
      .from("ruta")
      .select("*", { count: "exact", head: true })
      .in("estado", ["planificada", "en_curso"]),
    supabase
      .from("plan_optimizacion")
      .select(
        "id_plan, fecha_plan, algoritmo, es_optima, estado, entrada_json, salida_json, creado_en"
      )
      .order("creado_en", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const cargasNormalizadas: CargaDashboardCruda[] = (cargasRes.data ?? []).map(
    (fila) => {
      const prod = Array.isArray(fila.productor)
        ? fila.productor[0]
        : fila.productor;
      const comObj = prod
        ? Array.isArray(prod.comunidad)
          ? prod.comunidad[0]
          : prod.comunidad
        : null;
      const tempObj = Array.isArray(fila.temporada)
        ? fila.temporada[0]
        : fila.temporada;
      const rutaObj = Array.isArray(fila.ruta) ? fila.ruta[0] : fila.ruta;
      const vehObj = rutaObj
        ? Array.isArray(rutaObj.vehiculo)
          ? rutaObj.vehiculo[0]
          : rutaObj.vehiculo
        : null;

      return {
        id_carga: Number(fila.id_carga),
        cantidad_kg: Number(fila.cantidad_kg),
        fecha_disponible: String(fila.fecha_disponible),
        estado: fila.estado as "pendiente" | "asignada" | "recogida",
        id_productor: Number(prod?.id_productor ?? fila.id_productor),
        productor_nombre: String(
          prod?.nombre ?? `Productor #${fila.id_productor}`
        ),
        id_comunidad: Number(comObj?.id_comunidad ?? prod?.id_comunidad ?? 0),
        comunidad_nombre: String(comObj?.nombre ?? "Sin comunidad"),
        temporada_nombre: tempObj?.nombre ? String(tempObj.nombre) : null,
        vehiculo_placa: vehObj?.placa ? String(vehObj.placa) : null,
      };
    }
  );

  const declaracionesSinAsignar = cargasNormalizadas.filter(
    (c) => c.estado === "pendiente"
  ).length;

  const comunidadesLista: ComunidadDashboardCruda[] = (
    comunidadesRes.data ?? []
  ).map((c) => ({
    id_comunidad: Number(c.id_comunidad),
    nombre: String(c.nombre),
  }));

  const erroresFranja = [
    cargasRes.error ? `Cargas: ${cargasRes.error.message}` : null,
    vehiculosCountRes.error
      ? `Vehículos disponibles: ${vehiculosCountRes.error.message}`
      : null,
    comunidadesRes.error
      ? `Comunidades: ${comunidadesRes.error.message}`
      : null,
    rutasCountRes.error
      ? `Rutas pendientes: ${rutasCountRes.error.message}`
      : null,
  ].filter((e): e is string => Boolean(e));

  const ultimoPlan = ultimoPlanRes.data;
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
        descripcion="Resumen operativo de recolección, flota y cargas pendientes (solo lectura)"
      />

      {erroresFranja.length > 0 ? (
        <AlertaEstado
          tipo="error"
          titulo="Error al cargar indicadores operativos"
          mensaje={erroresFranja.join(" ")}
        />
      ) : null}

      {/* Franja resumen compacta (4 celdas pequeñas, solo lectura) */}
      <section
        aria-label="Resumen operativo compacto"
        className="grid grid-cols-2 divide-y divide-forest/10 rounded-xl border border-forest/15 bg-white text-xs shadow-sm sm:grid-cols-4 sm:divide-x sm:divide-y-0"
      >
        <div className="flex items-center justify-between gap-2 px-4 py-2.5">
          <span className="text-forest/75">Declaraciones sin asignar</span>
          <strong className="text-sm font-bold text-forest-dark">
            {declaracionesSinAsignar}
          </strong>
        </div>
        <div className="flex items-center justify-between gap-2 px-4 py-2.5">
          <span className="text-forest/75">Vehículos disponibles</span>
          <strong className="text-sm font-bold text-forest-dark">
            {vehiculosCountRes.count ?? 0}
          </strong>
        </div>
        <div className="flex items-center justify-between gap-2 px-4 py-2.5">
          <span className="text-forest/75">
            Comunidades con registro geográfico
          </span>
          <strong className="text-sm font-bold text-forest-dark">
            {comunidadesLista.length}
          </strong>
        </div>
        <div className="flex items-center justify-between gap-2 px-4 py-2.5">
          <span className="text-forest/75">Rutas pendientes de cierre</span>
          <strong className="text-sm font-bold text-forest-dark">
            {rutasCountRes.count ?? 0}
          </strong>
        </div>
      </section>

      {/* Secciones operativas por productor y comunidad */}
      <PanelProductoresYComunidades
        cargas={cargasNormalizadas}
        comunidades={comunidadesLista}
        errorCargas={cargasRes.error?.message ?? null}
        errorComunidades={comunidadesRes.error?.message ?? null}
      />

      {/* Último plan de optimización o estado vacío */}
      {ultimoPlanRes.error ? (
        <AlertaEstado
          tipo="error"
          titulo="Error al consultar el último plan de optimización"
          mensaje={ultimoPlanRes.error.message}
        />
      ) : null}

      {erroresPlan.length > 0 ? (
        <AlertaEstado
          tipo="advertencia"
          titulo="Último plan con datos inválidos"
          mensaje={`${erroresPlan.join(" ")} No se puede mostrar el detalle hasta corregir los datos.`}
        />
      ) : null}

      {planValido && entradaParseada?.success && salidaParseada?.success ? (
        <ResultadoPlanDetallado
          entrada={entradaParseada.data as EntradaSolver}
          salida={salidaParseada.data as SalidaSolver}
          coordenadas={(comunidadesRes.data ?? []).map((c) => ({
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
      ) : !ultimoPlan && !ultimoPlanRes.error ? (
        <EstadoVacio
          icono={<Route className="h-6 w-6" />}
          titulo="Sin planes de optimización guardados"
          mensaje="Cuando un productor cree sus rutas optimizadas o se registre un plan histórico, podrás revisar aquí la explicación técnica, la comparación heurística y el mapa secuencial."
        />
      ) : null}
    </div>
  );
}
