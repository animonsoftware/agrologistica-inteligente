import Link from "next/link";
import { FileText, History, Route, ShieldCheck, Timer } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { EncabezadoPagina } from "@/components/ui/EncabezadoPagina";
import { TarjetaEstadistica } from "@/components/ui/TarjetaEstadistica";
import { TablaDatos, type ColumnaTabla } from "@/components/ui/TablaDatos";
import { AlertaEstado } from "@/components/ui/AlertaEstado";

type FilaPlan = {
  id_plan: number;
  fecha_plan: string;
  algoritmo: string;
  es_optima: boolean;
  estado: string;
  creado_en: string;
  temporada_nombre: string;
  centro_nombre: string;
};

function valorRelacion<T extends { nombre: string }>(
  relacion: T | T[] | null
): string {
  if (!relacion) return "—";
  return Array.isArray(relacion) ? (relacion[0]?.nombre ?? "—") : relacion.nombre;
}

function fechaLegible(fecha: string | null): string {
  if (!fecha) return "—";
  const valor = new Date(fecha.includes("T") ? fecha : `${fecha}T00:00:00`);
  return Number.isNaN(valor.getTime()) ? fecha : valor.toLocaleString("es-BO");
}

const COLUMNAS: ColumnaTabla<FilaPlan>[] = [
  {
    clave: "id_plan",
    encabezado: "Plan",
    renderizar: (p) => (
      <Link
        href={`/admin/planes/${p.id_plan}`}
        className="font-semibold text-castana hover:underline"
      >
        #{p.id_plan}
      </Link>
    ),
  },
  {
    clave: "fecha_plan",
    encabezado: "Fecha de plan",
    renderizar: (p) => fechaLegible(p.fecha_plan),
  },
  {
    clave: "temporada",
    encabezado: "Temporada",
    renderizar: (p) => p.temporada_nombre,
  },
  {
    clave: "centro",
    encabezado: "Centro de acopio",
    renderizar: (p) => p.centro_nombre,
  },
  {
    clave: "algoritmo",
    encabezado: "Algoritmo",
    renderizar: (p) => p.algoritmo,
  },
  {
    clave: "estado",
    encabezado: "Estado",
    renderizar: (p) => (
      <span
        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
          p.estado === "aprobado"
            ? "bg-emerald-100 text-emerald-900"
            : p.estado === "rechazado"
              ? "bg-red-100 text-red-900"
              : "bg-amber-100 text-amber-900"
        }`}
      >
        {p.estado.toUpperCase()}
      </span>
    ),
  },
  {
    clave: "optima",
    encabezado: "Optimalidad",
    renderizar: (p) =>
      p.es_optima ? (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Certificada
        </span>
      ) : (
        <span className="text-xs text-amber-700">Heurística</span>
      ),
  },
  {
    clave: "creado_en",
    encabezado: "Guardado",
    renderizar: (p) => fechaLegible(p.creado_en),
  },
  {
    clave: "informe",
    encabezado: "Informe",
    renderizar: (p) => (
      <span className="inline-flex flex-wrap gap-1.5">
        <a
          href={`/api/planes/${p.id_plan}/informe?formato=docx`}
          className="inline-flex items-center gap-1 rounded-md border border-forest/20 px-2 py-1 text-xs font-semibold text-forest-dark hover:bg-forest/5"
        >
          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
          DOCX
        </a>
        <a
          href={`/api/planes/${p.id_plan}/informe?formato=txt`}
          className="inline-flex items-center gap-1 rounded-md border border-forest/20 px-2 py-1 text-xs font-semibold text-forest-dark hover:bg-forest/5"
        >
          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
          TXT
        </a>
      </span>
    ),
  },
];

export default async function PlanesPage() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("plan_optimizacion")
    .select(
      "id_plan, fecha_plan, algoritmo, es_optima, estado, creado_en, temporada(nombre), centro_acopio(nombre)"
    )
    .order("creado_en", { ascending: false });

  const planes: FilaPlan[] = error
    ? []
    : (data ?? []).map((p) => ({
        id_plan: p.id_plan,
        fecha_plan: p.fecha_plan,
        algoritmo: p.algoritmo,
        es_optima: Boolean(p.es_optima),
        estado: String(p.estado ?? "borrador"),
        creado_en: p.creado_en,
        temporada_nombre: valorRelacion(p.temporada),
        centro_nombre: valorRelacion(p.centro_acopio),
      }));

  const borradores = planes.filter((p) => p.estado === "borrador").length;
  const aprobados = planes.filter((p) => p.estado === "aprobado").length;
  const optimos = planes.filter((p) => p.es_optima).length;

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Historial de planes"
        descripcion="Planes guardados por el optimizador CVRP con su estado de aprobación, algoritmo y Certificado de optimalidad cuando el solver lo demuestra."
        accion={
          <a
            href="/admin/optimizar"
            className="inline-flex items-center justify-center rounded-lg bg-forest px-4 py-2 text-sm font-semibold text-white hover:bg-forest-dark"
          >
            Nuevo plan
          </a>
        }
      />

      {error ? (
        <AlertaEstado
          tipo="error"
          titulo="Error al cargar el historial de planes"
          mensaje="No se pudo consultar public.plan_optimizacion. Verifica las migraciones y la sesión del administrador."
        />
      ) : null}

      <section
        aria-label="Indicadores de planes"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <TarjetaEstadistica
          titulo="Planes guardados"
          valor={planes.length}
          descripcion="Ejecuciones registradas en el sistema"
          icono={<History className="h-5 w-5" />}
        />
        <TarjetaEstadistica
          titulo="Borradores"
          valor={borradores}
          descripcion="Pendientes de aprobación"
          icono={<Route className="h-5 w-5" />}
        />
        <TarjetaEstadistica
          titulo="Aprobados"
          valor={aprobados}
          descripcion="Con rutas y cargas asignadas"
          icono={<Timer className="h-5 w-5" />}
        />
        <TarjetaEstadistica
          titulo="Optimalidad certificada"
          valor={optimos}
          descripcion="Planes con prueba del solver"
          icono={<ShieldCheck className="h-5 w-5" />}
        />
      </section>

      <TablaDatos
        columnas={COLUMNAS}
        datos={planes}
        claveFila={(p) => p.id_plan}
        tituloVacio="Sin planes guardados"
        mensajeVacio="Ejecuta el optimizador CVRP y guarda un borrador para verlo en este historial."
      />
    </div>
  );
}
