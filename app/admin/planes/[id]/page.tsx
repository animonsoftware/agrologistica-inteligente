import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { EncabezadoPagina } from "@/components/ui/EncabezadoPagina";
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

const esquemaParams = z.object({
  id: z.coerce.number().int().positive("ID de plan inválido."),
});

const ESTADOS_PLAN: EstadoPlanPersistido[] = ["borrador", "aprobado", "rechazado"];

function normalizarEstado(valor: unknown): EstadoPlanPersistido {
  const estado = String(valor ?? "borrador");
  return ESTADOS_PLAN.includes(estado as EstadoPlanPersistido)
    ? (estado as EstadoPlanPersistido)
    : "borrador";
}

export default async function DetallePlanPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const rawParams = await params;
  const parsedParams = esquemaParams.safeParse(rawParams);
  if (!parsedParams.success) notFound();

  const supabase = await createClient();
  const [{ data: plan, error: errorPlan }, { data: comunidades }] = await Promise.all([
    supabase
      .from("plan_optimizacion")
      .select(
        "id_plan, fecha_plan, algoritmo, es_optima, estado, entrada_json, salida_json, creado_en"
      )
      .eq("id_plan", parsedParams.data.id)
      .maybeSingle(),
    supabase.from("comunidad").select("id_comunidad, nombre, latitud, longitud"),
  ]);

  if (!errorPlan && !plan) notFound();

  const entradaParseada = plan?.entrada_json
    ? esquemaEntradaSolver.safeParse(plan.entrada_json)
    : null;
  const salidaParseada = plan?.salida_json
    ? esquemaSalidaSolver.safeParse(plan.salida_json)
    : null;
  const planValido = Boolean(
    plan && entradaParseada?.success && salidaParseada?.success
  );

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo={plan ? `Plan #${plan.id_plan}` : "Detalle de plan"}
        descripcion="Consulta el snapshot completo del plan en modo lectura. La planificación y asignación de rutas la realiza el productor desde su panel."
        accion={
          <Link
            href="/admin/planes"
            className="inline-flex items-center justify-center rounded-lg border border-forest/20 bg-white px-4 py-2 text-sm font-semibold text-forest-dark hover:bg-forest/5"
          >
            Volver al historial
          </Link>
        }
      />

      {errorPlan ? (
        <AlertaEstado
          tipo="error"
          titulo="Error al cargar el plan"
          mensaje="No se pudo consultar public.plan_optimizacion. Verifica las migraciones y la sesión del administrador."
        />
      ) : null}

      {!errorPlan && plan && !planValido ? (
        <AlertaEstado
          tipo="advertencia"
          titulo="Plan con datos inválidos"
          mensaje="El snapshot de entrada o salida no cumple el formato esperado y no puede mostrarse ni aprobarse desde aquí."
        />
      ) : null}

      {plan && planValido && entradaParseada?.success && salidaParseada?.success ? (
        <ResultadoPlanDetallado
          entrada={entradaParseada.data as EntradaSolver}
          salida={salidaParseada.data as SalidaSolver}
          coordenadas={(comunidades ?? []).map((c) => ({
            id_comunidad: c.id_comunidad,
            nombre: c.nombre,
            latitud: Number(c.latitud),
            longitud: Number(c.longitud),
          }))}
          idPlan={plan.id_plan}
          estadoPlan={normalizarEstado(plan.estado)}
        />
      ) : null}
    </div>
  );
}
