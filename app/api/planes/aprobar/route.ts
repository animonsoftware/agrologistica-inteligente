import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const esquemaAprobarPlan = z.object({
  id_plan: z.number().int().positive("ID de plan inválido."),
  reemplazar_planificadas: z.boolean().default(false),
});

export async function POST(request: Request) {
  const auth = await requireRole("administrador");
  if (!auth.autorizado) {
    return NextResponse.json(
      { error: "No autorizado para aprobar planes de rutas." },
      { status: auth.motivo === "no_autenticado" ? 401 : 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "El cuerpo de la solicitud no es JSON válido." },
      { status: 400 }
    );
  }

  const parsed = esquemaAprobarPlan.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Parámetros inválidos para aprobar el plan.",
        detalles: parsed.error.issues.map((i) => i.message),
      },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("rpc_aprobar_plan_rutas", {
    p_id_plan: parsed.data.id_plan,
    p_reemplazar_planificadas: parsed.data.reemplazar_planificadas,
  });

  if (error) {
    return NextResponse.json(
      { error: error.message || "No se pudo aprobar el plan de rutas." },
      { status: 409 }
    );
  }

  return NextResponse.json({
    ok: true,
    id_plan: typeof data === "number" ? data : parsed.data.id_plan,
    estado: "aprobado",
    mensaje:
      "Plan aprobado correctamente. Se crearon las rutas planificadas y se asignaron las cargas.",
  });
}
