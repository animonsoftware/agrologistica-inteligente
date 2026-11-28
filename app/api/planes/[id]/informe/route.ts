import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  generarInformeDocx,
  generarInformeTxt,
  type PlanHistoricoInforme,
} from "@/lib/optimizer/informes";

const esquemaParams = z.object({
  id: z.coerce.number().int().positive("ID de plan inválido."),
});

const esquemaQuery = z.object({
  formato: z.enum(["docx", "txt"]).default("docx"),
});

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const perfil = await getCurrentProfile();
  if (!perfil) {
    return NextResponse.json(
      { error: "Debe iniciar sesión para descargar informes." },
      { status: 401 }
    );
  }

  const rawParams = await context.params;
  const parsedParams = esquemaParams.safeParse(rawParams);
  if (!parsedParams.success) {
    return NextResponse.json(
      { error: "ID de plan inválido." },
      { status: 400 }
    );
  }

  const url = new URL(request.url);
  const parsedQuery = esquemaQuery.safeParse({
    formato: url.searchParams.get("formato") ?? "docx",
  });
  if (!parsedQuery.success) {
    return NextResponse.json(
      { error: "Formato inválido. Use 'docx' o 'txt'." },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data: plan, error } = await supabase
    .from("plan_optimizacion")
    .select(
      "id_plan, fecha_plan, algoritmo, es_optima, estado, creado_por, creado_en, aprobado_en, entrada_json, salida_json"
    )
    .eq("id_plan", parsedParams.data.id)
    .maybeSingle();

  if (error || !plan) {
    return NextResponse.json(
      { error: "Plan de optimización no encontrado." },
      { status: 404 }
    );
  }

  const esAdmin = perfil.rol === "administrador";
  const esDueno = plan.creado_por !== null && plan.creado_por === perfil.id;
  if (!esAdmin && !esDueno) {
    return NextResponse.json(
      { error: "No autorizado para descargar este plan." },
      { status: 403 }
    );
  }

  const planHistorico = plan as unknown as PlanHistoricoInforme;
  const formato = parsedQuery.data.formato;

  if (formato === "txt") {
    const contenidoTxt = generarInformeTxt(planHistorico);
    const bomUtf8 = "\uFEFF";
    const bytes = Buffer.from(bomUtf8 + contenidoTxt, "utf8");
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="informe-plan-${planHistorico.id_plan}.txt"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const bufferDocx = await generarInformeDocx(planHistorico);
  return new NextResponse(new Uint8Array(bufferDocx), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="informe-plan-${planHistorico.id_plan}.docx"`,
      "Cache-Control": "no-store",
    },
  });
}
