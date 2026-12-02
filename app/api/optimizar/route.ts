import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { resolverCVRP } from "@/lib/optimizer/solver";
import { resolverMILP, type VehiculoMILP, type ConfigCostosMILP } from "@/lib/optimizer/milp";
import {
  costoCombustiblePorKm,
  desgloseAyudantesRecorrido,
} from "@/lib/optimizer/costos";
import { validarPlanAntesDePersistir } from "@/lib/optimizer/validar";
import type { EntradaSolver, VehiculoSolver } from "@/lib/validations/optimizer";

const esquemaSolicitudOptimizar = z.object({
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida (YYYY-MM-DD)."),
  id_temporada: z.number().int().positive(),
  id_centro: z.number().int().positive(),
  semilla: z.number().int().default(42),
  persistir: z.boolean().default(false),
  reemplazar_planificadas: z.boolean().default(false),
  /** "milp" (default) usa HiGHS con fallback a heurística si falla. "heuristica" fuerza Clarke-Wright. */
  modo: z.enum(["milp", "heuristica"]).default("milp"),
  /** Tiempo máximo en segundos para el solver MILP (acotado a 55s para respetar maxDuration=60s en Vercel). */
  time_limit_seg: z.number().int().min(5).max(55).default(55),
});

export async function POST(request: Request) {
  const auth = await requireRole("administrador");
  if (!auth.autorizado) {
    return NextResponse.json(
      { error: "No autorizado para ejecutar la optimización." },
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

  const solicitud = esquemaSolicitudOptimizar.safeParse(body);
  if (!solicitud.success) {
    return NextResponse.json(
      {
        error: "Parámetros de optimización inválidos.",
        detalles: solicitud.error.issues.map((i) => i.message),
      },
      { status: 400 }
    );
  }

  const {
    fecha,
    id_temporada,
    id_centro,
    semilla,
    persistir,
    modo,
    time_limit_seg,
  } = solicitud.data;

  const supabase = await createClient();

  // 1. Leer temporada y validar vigencia
  const { data: temporada, error: errTemporada } = await supabase
    .from("temporada")
    .select("id_temporada, nombre, fecha_inicio, fecha_fin, activo")
    .eq("id_temporada", id_temporada)
    .maybeSingle();

  if (errTemporada) {
    return NextResponse.json(
      { error: "No se pudo consultar la temporada solicitada." },
      { status: 500 }
    );
  }
  if (!temporada) {
    return NextResponse.json(
      { error: "Temporada no encontrada." },
      { status: 404 }
    );
  }
  if (!temporada.activo) {
    return NextResponse.json(
      { error: "La temporada seleccionada no está activa." },
      { status: 422 }
    );
  }
  const fechaInicio = String(temporada.fecha_inicio);
  const fechaFin = String(temporada.fecha_fin);
  if (fecha < fechaInicio || fecha > fechaFin) {
    return NextResponse.json(
      {
        error: `La fecha ${fecha} está fuera del periodo de la temporada (${fechaInicio} a ${fechaFin}).`,
      },
      { status: 422 }
    );
  }

  // 2. Leer centro de acopio (nodo DEPOT)
  const { data: centro, error: errCentro } = await supabase
    .from("centro_acopio")
    .select(
      "id_centro, nombre, id_comunidad, activo, comunidad:id_comunidad(id_comunidad, activo)"
    )
    .eq("id_centro", id_centro)
    .maybeSingle();

  if (errCentro || !centro) {
    return NextResponse.json(
      { error: "Centro de acopio no encontrado." },
      { status: 404 }
    );
  }
  if (!centro.activo) {
    return NextResponse.json(
      { error: "El centro de acopio seleccionado no está activo." },
      { status: 422 }
    );
  }
  const comunidadCentro = Array.isArray(centro.comunidad)
    ? centro.comunidad[0]
    : centro.comunidad;
  if (!comunidadCentro || !comunidadCentro.activo) {
    return NextResponse.json(
      { error: "La comunidad asociada al centro de acopio no está activa." },
      { status: 422 }
    );
  }

  // 3. Leer configuracion_costos activa (ordenada por actualizado_en)
  const { data: configCostosRaw, error: errConfig } = await supabase
    .from("configuracion_costos")
    .select(
      "id_config, precio_diesel_litro, precio_gasolina_litro, precio_gnv_m3, mantenimiento_base_km, costo_chofer_recorrido, costo_ayudante_recorrido, cantidad_ayudantes"
    )
    .eq("activa", true)
    .order("actualizado_en", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (errConfig) {
    return NextResponse.json(
      { error: "No se pudo consultar la configuración de costos activa." },
      { status: 500 }
    );
  }

  if (!configCostosRaw) {
    return NextResponse.json(
      { error: "No existe una configuración de costos activa en la base de datos." },
      { status: 422 }
    );
  }

  const configCostos: ConfigCostosMILP = {
    precio_diesel_litro: Number(configCostosRaw.precio_diesel_litro),
    precio_gasolina_litro: Number(configCostosRaw.precio_gasolina_litro),
    precio_gnv_m3: Number(configCostosRaw.precio_gnv_m3),
    mantenimiento_base_km: Number(configCostosRaw.mantenimiento_base_km),
    costo_chofer_recorrido: Number(configCostosRaw.costo_chofer_recorrido),
    costo_ayudante_recorrido: Number(configCostosRaw.costo_ayudante_recorrido),
    cantidad_ayudantes: Number(configCostosRaw.cantidad_ayudantes),
    consumo_litros_100km_defecto: 0,
  };

  // 4. Leer cargas pendientes de la temporada con su comunidad
  const { data: cargasRaw, error: errCargas } = await supabase
    .from("carga")
    .select(
      "id_carga, cantidad_kg, productor:id_productor(activo, id_comunidad, comunidad:id_comunidad(id_comunidad, nombre, activo))"
    )
    .eq("id_temporada", id_temporada)
    .eq("estado", "pendiente")
    .is("id_ruta", null)
    .lte("fecha_disponible", fecha);

  if (errCargas) {
    return NextResponse.json(
      { error: "No se pudieron consultar las cargas pendientes." },
      { status: 500 }
    );
  }

  const mapaComunidades = new Map<
    number,
    { id_comunidad: number; nombre: string; demanda_kg: number; ids_carga: number[] }
  >();

  for (const fila of cargasRaw ?? []) {
    const prod = Array.isArray(fila.productor)
      ? fila.productor[0]
      : fila.productor;
    if (!prod || !prod.activo) continue;
    const com = Array.isArray(prod.comunidad)
      ? prod.comunidad[0]
      : prod.comunidad;
    if (!com || !com.activo) continue;

    const kg = Number(fila.cantidad_kg);
    if (!Number.isFinite(kg) || kg <= 0) continue;

    const existente = mapaComunidades.get(com.id_comunidad);
    if (existente) {
      existente.demanda_kg += kg;
      existente.ids_carga.push(fila.id_carga);
    } else {
      mapaComunidades.set(com.id_comunidad, {
        id_comunidad: com.id_comunidad,
        nombre: String(com.nombre),
        demanda_kg: kg,
        ids_carga: [fila.id_carga],
      });
    }
  }

  if (mapaComunidades.size === 0) {
    return NextResponse.json(
      {
        error:
          "No hay cargas pendientes elegibles para la temporada y fecha seleccionadas.",
      },
      { status: 422 }
    );
  }

  // 5. Leer vehículos disponibles y activos con campos extendidos (tipo_combustible, consumo, ayudantes)
  const { data: rutasExistentes, error: errRutas } = await supabase
    .from("ruta")
    .select("id_vehiculo")
    .eq("fecha", fecha);

  if (errRutas) {
    return NextResponse.json(
      { error: "No se pudieron consultar las rutas existentes para la fecha solicitada." },
      { status: 500 }
    );
  }

  const idsVehiculosConRuta = new Set(
    (rutasExistentes ?? [])
      .map((r) => Number(r.id_vehiculo))
      .filter((id) => Number.isFinite(id))
  );

  const { data: vehiculosRaw, error: errVeh } = await supabase
    .from("vehiculo")
    .select(
      "id_vehiculo, placa, capacidad_kg, estado, activo, tipo_combustible, consumo_litros_100km, costo_por_km, vehiculo_tarifa(combustible_por_km, mantenimiento_por_km, costo_chofer_recorrido, costo_ayudantes_recorrido, cantidad_ayudantes)"
    )
    .eq("estado", "disponible")
    .eq("activo", true);

  if (errVeh) {
    return NextResponse.json(
      { error: "No se pudo consultar la flota vehicular." },
      { status: 500 }
    );
  }

  const vehiculos: VehiculoMILP[] = [];
  const vehiculosEntrada: VehiculoSolver[] = [];

  for (const v of vehiculosRaw ?? []) {
    const idVehiculo = Number(v.id_vehiculo);
    if (idsVehiculosConRuta.has(idVehiculo)) continue;

    const tarifa = Array.isArray(v.vehiculo_tarifa)
      ? v.vehiculo_tarifa[0]
      : v.vehiculo_tarifa;
    const tipoCombustible = v.tipo_combustible
      ? String(v.tipo_combustible)
      : "gasolina";
    const consumoRaw = v.consumo_litros_100km;
    const consumo =
      consumoRaw !== null && consumoRaw !== undefined && Number(consumoRaw) > 0
        ? Number(consumoRaw)
        : undefined;
    const combustibleDeclarado = tarifa
      ? Number(tarifa.combustible_por_km)
      : Number(v.costo_por_km ?? 0);
    const combustibleValido =
      Number.isFinite(combustibleDeclarado) && combustibleDeclarado > 0
        ? combustibleDeclarado
        : undefined;
    if (combustibleValido === undefined && consumo === undefined) {
      return NextResponse.json(
        {
          error: `El vehículo ${String(v.placa)} no tiene consumo de combustible ni costo por km declarado.`,
        },
        { status: 422 }
      );
    }
    const mantenimientoTarifa = tarifa ? Number(tarifa.mantenimiento_por_km) : 0;
    const choferTarifa = tarifa ? Number(tarifa.costo_chofer_recorrido) : 0;
    const ayudantesTarifa = tarifa ? Number(tarifa.costo_ayudantes_recorrido) : 0;
    const cantidadTarifa =
      tarifa && tarifa.cantidad_ayudantes !== null &&
      tarifa.cantidad_ayudantes !== undefined
        ? Number(tarifa.cantidad_ayudantes)
        : undefined;

    const { costo_por_km: combustiblePorKmEfectivo } = costoCombustiblePorKm(
      {
        combustible_por_km: combustibleValido,
        tipo_combustible: tipoCombustible,
        consumo_litros_100km: consumo,
      },
      configCostos
    );
    const ayudantes = desgloseAyudantesRecorrido(
      {
        costo_ayudantes_recorrido: ayudantesTarifa,
        cantidad_ayudantes: cantidadTarifa,
      },
      configCostos
    );

    vehiculos.push({
      id_vehiculo: idVehiculo,
      placa: String(v.placa),
      capacidad_kg: Number(v.capacidad_kg),
      combustible_por_km: combustibleValido,
      mantenimiento_por_km:
        Number.isFinite(mantenimientoTarifa) && mantenimientoTarifa > 0
          ? mantenimientoTarifa
          : 0,
      costo_chofer_recorrido:
        Number.isFinite(choferTarifa) && choferTarifa > 0 ? choferTarifa : 0,
      costo_ayudantes_recorrido:
        Number.isFinite(ayudantesTarifa) && ayudantesTarifa > 0
          ? ayudantesTarifa
          : 0,
      cantidad_ayudantes:
        cantidadTarifa !== undefined &&
        Number.isFinite(cantidadTarifa) &&
        cantidadTarifa >= 0
          ? Math.trunc(cantidadTarifa)
          : undefined,
      estado: String(v.estado ?? "disponible"),
      tipo_combustible: tipoCombustible,
      consumo_litros_100km: consumo,
    });

    vehiculosEntrada.push({
      id_vehiculo: idVehiculo,
      placa: String(v.placa),
      capacidad_kg: Number(v.capacidad_kg),
      combustible_por_km: combustiblePorKmEfectivo,
      mantenimiento_por_km:
        Number.isFinite(mantenimientoTarifa) && mantenimientoTarifa > 0
          ? mantenimientoTarifa
          : configCostos.mantenimiento_base_km,
      costo_chofer_recorrido:
        Number.isFinite(choferTarifa) && choferTarifa > 0
          ? choferTarifa
          : configCostos.costo_chofer_recorrido,
      costo_ayudantes_recorrido: ayudantes.total,
      cantidad_ayudantes: ayudantes.cantidad,
      tipo_combustible: tipoCombustible,
      consumo_litros_100km: consumo,
    });
  }

  if (vehiculos.length === 0) {
    return NextResponse.json(
      {
        error:
          "No hay vehículos disponibles para la fecha seleccionada (pueden estar asignados a rutas existentes).",
      },
      { status: 422 }
    );
  }

  // 6. Leer matriz de distancias dirigida
  const { data: distanciasRaw, error: errDist } = await supabase
    .from("distancia")
    .select("id_origen, id_destino, distancia_km, tiempo_min");

  if (errDist) {
    return NextResponse.json(
      { error: "No se pudo consultar la matriz de distancias." },
      { status: 500 }
    );
  }

  const deposito = {
    nodo_id: `DEPOT:${centro.id_centro}`,
    tipo: "DEPOT" as const,
    id_centro: Number(centro.id_centro),
    id_comunidad: Number(centro.id_comunidad),
    nombre: String(centro.nombre),
  };
  const comunidadesEntrada = [...mapaComunidades.values()].map((c) => ({
    nodo_id: `COMMUNITY:${c.id_comunidad}`,
    tipo: "COMMUNITY" as const,
    id_comunidad: c.id_comunidad,
    nombre: c.nombre,
    demanda_kg: c.demanda_kg,
    ids_carga: c.ids_carga,
  }));
  const distanciasEntrada = (distanciasRaw ?? []).map((d) => ({
    id_origen: d.id_origen,
    id_destino: d.id_destino,
    distancia_km: Number(d.distancia_km),
    tiempo_min: d.tiempo_min !== null ? Number(d.tiempo_min) : null,
  }));

  const entrada: EntradaSolver = {
    fecha,
    id_temporada,
    semilla,
    deposito,
    comunidades: comunidadesEntrada,
    vehiculos: vehiculosEntrada,
    distancias: distanciasEntrada,
  };

  // 7. Ejecutar solver según modo solicitado
  // Siempre ejecutamos la heurística: sirve como baseline y fallback.
  const salidaHeuristica = resolverCVRP(entrada);
  const costoBaseline = salidaHeuristica.factible
    ? salidaHeuristica.rutas.reduce((s, r) => s + r.desglose_costo.total, 0)
    : null;

  let salidaFinal = salidaHeuristica;
  let salidaMilp = null;

  if (modo === "milp") {
    try {
      const milpResult = await resolverMILP(
        deposito,
        comunidadesEntrada,
        vehiculos,
        distanciasEntrada,
        configCostos,
        fecha,
        time_limit_seg,
        costoBaseline
      );
      salidaMilp = milpResult;

      // Usar MILP solo si encontró solución factible
      if (
        milpResult.factible &&
        (milpResult.estado_milp === "OPTIMAL" || milpResult.estado_milp === "FEASIBLE")
      ) {
        salidaFinal = milpResult;
      }
      // Si MILP falla, se usa la heurística como fallback (ya asignada)
    } catch {
      // Fallback silencioso a heurística
    }
  }

  const validacionPlan = validarPlanAntesDePersistir(entrada, salidaFinal);

  if (!validacionPlan.valido) {
    return NextResponse.json(
      {
        error: "El plan generado no superó las validaciones de integridad.",
        detalles: validacionPlan.errores,
      },
      { status: 422 }
    );
  }

  // 8. Guardar plan en estado 'borrador' SIN modificar las cargas hasta la aprobación
  let id_plan: number | null = null;
  let estado_plan: "borrador" | null = null;
  if (persistir && salidaFinal.rutas.length > 0) {
    const esOptimaBool = salidaFinal.es_optima === "probada";
    const { data: planId, error: errRpc } = await supabase.rpc(
      "rpc_guardar_plan_borrador",
      {
        p_fecha: fecha,
        p_id_temporada: id_temporada,
        p_id_centro: id_centro,
        p_algoritmo: salidaFinal.algoritmo,
        p_es_optima: esOptimaBool,
        p_entrada_json: entrada,
        p_salida_json: salidaFinal,
      }
    );

    if (errRpc) {
      return NextResponse.json(
        { error: "No se pudo guardar el borrador del plan de rutas en la base de datos." },
        { status: 409 }
      );
    }
    id_plan = typeof planId === "number" ? planId : null;
    if (id_plan !== null) {
      estado_plan = "borrador";
    }
  }

  return NextResponse.json({
    id_plan,
    estado_plan,
    modo,
    entrada,
    salida: salidaFinal,
    salida_milp: salidaMilp,
    salida_heuristica: modo === "milp" ? salidaHeuristica : undefined,
  });
}
