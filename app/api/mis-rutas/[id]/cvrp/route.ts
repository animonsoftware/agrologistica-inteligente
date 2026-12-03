import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  generarCvrpJson,
  generarCvrpTxt,
  type CvrpNodo,
  type CvrpRuta,
  type CvrpTramo,
} from "@/lib/optimizer/cvrp";

const esquemaParams = z.object({
  id: z.coerce.number().int().positive("ID de ruta inválido."),
});

const esquemaQuery = z.object({
  formato: z.enum(["txt", "json"]).default("txt"),
});

interface VehiculoCvrp {
  placa: string | null;
  capacidad_kg: number | string | null;
  costo_por_km: number | string | null;
  owner_id: string | null;
}

interface ComunidadCvrp {
  nombre: string | null;
}

interface CentroCvrp {
  nombre: string | null;
  id_comunidad: number | string | null;
  comunidad: ComunidadCvrp | ComunidadCvrp[] | null;
}

interface VisitaCvrp {
  id_comunidad: number | string;
  orden: number | string;
  comunidad: ComunidadCvrp | ComunidadCvrp[] | null;
}

interface ProductorCvrp {
  id_comunidad: number | string | null;
}

interface CargaCvrp {
  id_carga: number | string;
  cantidad_kg: number | string;
  fecha_disponible: string;
  estado: string;
  productor: ProductorCvrp | ProductorCvrp[] | null;
}

function uno<T>(valor: T | T[] | null | undefined): T | null {
  if (Array.isArray(valor)) {
    return valor[0] ?? null;
  }
  return valor ?? null;
}

function numeroSeguro(valor: unknown): number {
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : 0;
}

function nombreComunidad(
  valor: ComunidadCvrp | ComunidadCvrp[] | null | undefined
): string {
  return String(uno(valor)?.nombre ?? "—");
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const perfil = await getCurrentProfile();
  if (!perfil) {
    return NextResponse.json(
      { error: "Debe iniciar sesión para descargar el CVRP." },
      { status: 401 }
    );
  }

  const rawParams = await context.params;
  const parsedParams = esquemaParams.safeParse(rawParams);
  if (!parsedParams.success) {
    return NextResponse.json({ error: "ID de ruta inválido." }, { status: 400 });
  }

  const url = new URL(request.url);
  const parsedQuery = esquemaQuery.safeParse({
    formato: url.searchParams.get("formato") ?? "txt",
  });
  if (!parsedQuery.success) {
    return NextResponse.json(
      { error: "Formato inválido. Use 'txt' o 'json'." },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data: ruta, error: errorRuta } = await supabase
    .from("ruta")
    .select(
      "id_ruta, fecha, distancia_total_km, costo_total, estado, id_vehiculo, id_centro, vehiculo(placa, capacidad_kg, owner_id, costo_por_km), centro_acopio(nombre, id_comunidad, comunidad:id_comunidad(nombre))"
    )
    .eq("id_ruta", parsedParams.data.id)
    .maybeSingle();

  if (errorRuta || !ruta) {
    return NextResponse.json(
      { error: "Ruta no encontrada." },
      { status: 404 }
    );
  }

  if (perfil.rol !== "administrador") {
    const { data: gestionables, error: errorGestion } = await supabase.rpc(
      "rpc_mis_rutas_gestionables"
    );

    if (errorGestion) {
      return NextResponse.json(
        { error: "No se pudo verificar el acceso a la ruta." },
        { status: 500 }
      );
    }

    const puedeGestionar = (gestionables ?? []).some(
      (fila: { id_ruta: number | string }) =>
        Number(fila.id_ruta) === parsedParams.data.id
    );
    if (!puedeGestionar) {
      return NextResponse.json(
        { error: "No autorizado para descargar el CVRP de esta ruta." },
        { status: 403 }
      );
    }
  }

  const [visitasRes, cargasRes] = await Promise.all([
    supabase
      .from("visita")
      .select("id_comunidad, orden, comunidad(nombre)")
      .eq("id_ruta", parsedParams.data.id)
      .order("orden"),
    supabase
      .from("carga")
      .select(
        "id_carga, cantidad_kg, fecha_disponible, estado, productor:id_productor(id_comunidad)"
      )
      .eq("id_ruta", parsedParams.data.id)
      .order("id_carga"),
  ]);

  if (visitasRes.error || cargasRes.error) {
    return NextResponse.json(
      { error: "No se pudieron consultar los datos completos de la ruta." },
      { status: 500 }
    );
  }

  const vehiculo = uno(ruta.vehiculo as VehiculoCvrp | VehiculoCvrp[] | null);
  const centro = uno(ruta.centro_acopio as CentroCvrp | CentroCvrp[] | null);

  const visitas = (visitasRes.data ?? []).map((visita) => {
    const fila = visita as VisitaCvrp;
    return {
      id_comunidad: numeroSeguro(fila.id_comunidad),
      comunidad: nombreComunidad(fila.comunidad),
      orden: numeroSeguro(fila.orden),
    };
  });

  const cargas = (cargasRes.data ?? []).map((carga) => ({
    id_carga: numeroSeguro(carga.id_carga),
    cantidad_kg: numeroSeguro(carga.cantidad_kg),
    fecha_disponible: String(carga.fecha_disponible),
    estado: String(carga.estado),
  }));

  const idDeposito = numeroSeguro(centro?.id_comunidad);
  const secuencia: number[] = [];
  if (idDeposito > 0) secuencia.push(idDeposito);
  for (const visita of visitas) {
    if (visita.id_comunidad > 0) secuencia.push(visita.id_comunidad);
  }
  if (idDeposito > 0) secuencia.push(idDeposito);

  const idsNodos = Array.from(new Set(secuencia));
  const mapaDistancias = new Map<string, number>();

  if (idsNodos.length > 1) {
    const { data: distanciasData } = await supabase
      .from("distancia")
      .select("id_origen, id_destino, distancia_km")
      .in("id_origen", idsNodos)
      .in("id_destino", idsNodos);

    for (const distancia of distanciasData ?? []) {
      mapaDistancias.set(
        `${distancia.id_origen}-${distancia.id_destino}`,
        numeroSeguro(distancia.distancia_km)
      );
    }
  }

  const demandaPorComunidad = new Map<number, number>();
  for (const carga of cargasRes.data ?? []) {
    const fila = carga as CargaCvrp;
    const productor = uno(fila.productor);
    const idComunidad = numeroSeguro(productor?.id_comunidad);
    if (idComunidad > 0) {
      demandaPorComunidad.set(
        idComunidad,
        (demandaPorComunidad.get(idComunidad) ?? 0) +
          numeroSeguro(fila.cantidad_kg)
      );
    }
  }

  const nodos: CvrpNodo[] = [];
  if (idDeposito > 0) {
    nodos.push({
      id_comunidad: idDeposito,
      nombre: nombreComunidad(centro?.comunidad),
      orden: 0,
      demanda_kg: 0,
    });
  }
  for (const visita of visitas) {
    nodos.push({
      id_comunidad: visita.id_comunidad,
      nombre: visita.comunidad,
      orden: visita.orden,
      demanda_kg: demandaPorComunidad.get(visita.id_comunidad) ?? 0,
    });
  }

  const nombrePorId = new Map<number, string>(
    nodos.map((nodo) => [nodo.id_comunidad, nodo.nombre] as const)
  );
  const tramos: CvrpTramo[] = [];
  for (let i = 0; i < secuencia.length - 1; i += 1) {
    const desde = secuencia[i];
    const hasta = secuencia[i + 1];
    if (desde === hasta) continue;
    tramos.push({
      desde_id: desde,
      desde: nombrePorId.get(desde) ?? "—",
      hasta_id: hasta,
      hasta: nombrePorId.get(hasta) ?? "—",
      distancia_km: mapaDistancias.get(`${desde}-${hasta}`) ?? 0,
    });
  }

  const cvrp: CvrpRuta = {
    id_ruta: numeroSeguro(ruta.id_ruta),
    fecha: String(ruta.fecha),
    estado: String(ruta.estado),
    distancia_total_km: numeroSeguro(ruta.distancia_total_km),
    costo_total: numeroSeguro(ruta.costo_total),
    vehiculo: {
      placa: String(vehiculo?.placa ?? "—"),
      capacidad_kg: numeroSeguro(vehiculo?.capacidad_kg),
      costo_por_km: numeroSeguro(vehiculo?.costo_por_km),
    },
    centro: {
      nombre: String(centro?.nombre ?? "—"),
      comunidad: nombreComunidad(centro?.comunidad),
      id_comunidad: idDeposito,
    },
    visitas,
    cargas,
    nodos,
    tramos,
  };

  if (parsedQuery.data.formato === "json") {
    return new NextResponse(generarCvrpJson(cvrp), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="cvrp-ruta-${cvrp.id_ruta}.json"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const bomUtf8 = "\uFEFF";
  const bytes = Buffer.from(bomUtf8 + generarCvrpTxt(cvrp), "utf8");
  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="cvrp-ruta-${cvrp.id_ruta}.txt"`,
      "Cache-Control": "no-store",
    },
  });
}
