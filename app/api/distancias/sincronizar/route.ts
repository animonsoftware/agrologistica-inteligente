import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { consultarMatrizORS } from "@/lib/geo/openrouteservice";
import { parsearCsvDistancias } from "@/lib/geo/fallback_distancias";

const esquemaSincronizar = z.discriminatedUnion("modo", [
  z.object({ modo: z.literal("ors") }),
  z.object({
    modo: z.literal("csv"),
    csv: z.string().trim().min(5, "Ingresa al menos una línea CSV válida."),
  }),
]);

export async function POST(request: Request) {
  const auth = await requireRole("administrador");
  if (!auth.autorizado) {
    return NextResponse.json(
      { error: "No autorizado para sincronizar distancias." },
      { status: auth.motivo === "no_autenticado" ? 401 : 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = esquemaSincronizar.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Parámetros inválidos." },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data: comunidades } = await supabase
    .from("comunidad")
    .select("id_comunidad, nombre, latitud, longitud")
    .eq("activo", true);

  const listaComunidades = (comunidades ?? []).map((c) => ({
    id_comunidad: c.id_comunidad,
    nombre: c.nombre,
    latitud: Number(c.latitud),
    longitud: Number(c.longitud),
  }));

  if (parsed.data.modo === "ors") {
    const resultado = await consultarMatrizORS(listaComunidades);

    if (resultado.arcos.length > 0) {
      const filas = resultado.arcos.map((a) => ({
        id_origen: a.id_origen,
        id_destino: a.id_destino,
        distancia_km: a.distancia_km,
        tiempo_min: a.tiempo_min,
        fuente: a.fuente,
        actualizado_en: a.fecha,
      }));
      const { error: errUpsert } = await supabase
        .from("distancia")
        .upsert(filas, { onConflict: "id_origen,id_destino" });
      if (errUpsert) {
        return NextResponse.json(
          { error: "Error al guardar matriz ORS: " + errUpsert.message },
          { status: 500 }
        );
      }
    }

    return NextResponse.json(resultado, { status: resultado.ok ? 200 : 502 });
  }

  // Modo fallback CSV
  const mapaNombres = new Map(listaComunidades.map((c) => [c.id_comunidad, c.nombre]));
  const parseo = parsearCsvDistancias(parsed.data.csv, mapaNombres);
  if (!parseo.ok) {
    return NextResponse.json(
      {
        error: "El CSV contiene errores de validación.",
        detalles: parseo.errores,
      },
      { status: 400 }
    );
  }

  const filasCsv = parseo.arcos.map((a) => ({
    id_origen: a.id_origen,
    id_destino: a.id_destino,
    distancia_km: a.distancia_km,
    tiempo_min: a.tiempo_min,
    fuente: a.fuente,
    actualizado_en: a.fecha,
  }));

  const { error: errCsv } = await supabase
    .from("distancia")
    .upsert(filasCsv, { onConflict: "id_origen,id_destino" });

  if (errCsv) {
    return NextResponse.json(
      { error: "No se pudo guardar el fallback CSV: " + errCsv.message },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    fuente: "csv",
    guardados: filasCsv.length,
    arcos: parseo.arcos,
  });
}
