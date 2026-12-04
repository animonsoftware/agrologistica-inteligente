"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { esquemaOptimizacionProductor } from "@/lib/validations/modulos";
import { asignarCargasProductor } from "@/lib/optimizer/productor";
import { redondear2 } from "@/lib/optimizer/costos";
import type { VehiculoSolver } from "@/lib/validations/optimizer";

interface TarifaVehiculo {
  combustible_por_km: number | null;
  mantenimiento_por_km: number | null;
  costo_chofer_recorrido: number | null;
  costo_ayudantes_recorrido: number | null;
  cantidad_ayudantes: number | null;
}

export interface RutaOptimizadaProductor {
  id_ruta: number;
  id_vehiculo: number;
  placa: string;
  ids_carga: number[];
  demanda_kg: number;
  distancia_km: number;
  costo_total: number;
  id_comunidad_recogida: number;
  comunidad_recogida_nombre: string;
}

export interface CargaNoAsignadaProductor {
  id_carga: number;
  cantidad_kg: number;
}

export interface RespuestaOptimizacionProductor {
  ok: boolean;
  mensaje: string;
  rutas?: RutaOptimizadaProductor[];
  total_kg?: number;
  total_costo?: number;
  total_km?: number;
  cargas_no_asignadas?: CargaNoAsignadaProductor[];
}

function fallo(mensaje: string): RespuestaOptimizacionProductor {
  return { ok: false, mensaje };
}

export async function optimizarMisRutas(entrada: {
  id_temporada: number;
  id_centro: number;
  fecha: string;
}): Promise<RespuestaOptimizacionProductor> {
  const auth = await requireRole("usuario");
  if (!auth.autorizado) {
    return fallo("No autorizado para optimizar rutas.");
  }

  const perfil = auth.perfil;
  if (perfil.id_productor === null) {
    return fallo(
      "Tu cuenta no tiene un productor asignado. Contacta al administrador."
    );
  }

  const parsed = esquemaOptimizacionProductor.safeParse(entrada);
  if (!parsed.success) {
    return fallo(
      parsed.error.issues[0]?.message ?? "Datos de optimización inválidos."
    );
  }

  const { id_temporada, id_centro, fecha } = parsed.data;
  const supabase = await createClient();

  const { data: productor, error: errorProductor } = await supabase
    .from("productor")
    .select("id_productor, id_comunidad, activo")
    .eq("id_productor", perfil.id_productor)
    .eq("owner_id", perfil.id)
    .maybeSingle();

  if (errorProductor) {
    return fallo("No se pudo consultar tu productor.");
  }
  if (!productor) {
    return fallo("Tu cuenta no tiene un productor vinculado válido.");
  }
  if (!productor.activo) {
    return fallo("Tu productor está inactivo. Contacta al administrador.");
  }

  const idComunidad =
    typeof productor.id_comunidad === "number"
      ? productor.id_comunidad
      : null;
  if (idComunidad === null) {
    return fallo("Completa tu comunidad en Mi perfil antes de optimizar rutas.");
  }

  const { data: comunidad, error: errorComunidad } = await supabase
    .from("comunidad")
    .select("id_comunidad, nombre, activo")
    .eq("id_comunidad", idComunidad)
    .maybeSingle();

  if (errorComunidad) {
    return fallo("No se pudo consultar tu comunidad.");
  }
  if (!comunidad) {
    return fallo("Tu comunidad no existe.");
  }
  if (!comunidad.activo) {
    return fallo("Tu comunidad está inactiva. Contacta al administrador.");
  }

  const { data: temporada, error: errorTemporada } = await supabase
    .from("temporada")
    .select("id_temporada, nombre, fecha_inicio, fecha_fin, activo")
    .eq("id_temporada", id_temporada)
    .maybeSingle();

  if (errorTemporada) {
    return fallo("No se pudo consultar la temporada.");
  }
  if (!temporada) {
    return fallo("Temporada no encontrada.");
  }
  if (!temporada.activo) {
    return fallo("La temporada seleccionada no está activa.");
  }

  const fechaInicio = String(temporada.fecha_inicio);
  const fechaFin = String(temporada.fecha_fin);
  if (fecha < fechaInicio || fecha > fechaFin) {
    return fallo(
      `La fecha ${fecha} está fuera del periodo de la temporada (${fechaInicio} a ${fechaFin}).`
    );
  }

  const { data: centro, error: errorCentro } = await supabase
    .from("centro_acopio")
    .select(
      "id_centro, nombre, id_comunidad, activo, comunidad:id_comunidad(activo)"
    )
    .eq("id_centro", id_centro)
    .maybeSingle();

  if (errorCentro) {
    return fallo("No se pudo consultar el centro de acopio.");
  }
  if (!centro) {
    return fallo("Centro de acopio no encontrado.");
  }
  if (!centro.activo) {
    return fallo("El centro de acopio seleccionado no está activo.");
  }

  const comunidadCentro = Array.isArray(centro.comunidad)
    ? centro.comunidad[0]
    : centro.comunidad;
  if (!comunidadCentro || !comunidadCentro.activo) {
    return fallo(
      "La comunidad asociada al centro de acopio no está activa."
    );
  }

  const idComunidadCentro = Number(centro.id_comunidad);

  const { data: cargasRaw, error: errorCargas } = await supabase
    .from("carga")
    .select(
      "id_carga, cantidad_kg, fecha_disponible, id_temporada, id_comunidad_recogida"
    )
    .eq("id_productor", perfil.id_productor)
    .eq("owner_id", perfil.id)
    .eq("id_temporada", id_temporada)
    .eq("estado", "pendiente")
    .is("id_ruta", null)
    .lte("fecha_disponible", fecha)
    .order("id_carga");

  if (errorCargas) {
    if (
      errorCargas.code === "42703" ||
      errorCargas.message.includes("id_comunidad_recogida")
    ) {
      return fallo(
        "Falta aplicar la migración del lugar de recogida. Contacta al administrador."
      );
    }
    return fallo("No se pudieron consultar tus cargas pendientes.");
  }

  const cargas = (cargasRaw ?? [])
    .map((c) => ({
      id_carga: Number(c.id_carga),
      cantidad_kg: Number(c.cantidad_kg),
      id_comunidad_recogida: Number(
        c.id_comunidad_recogida ?? idComunidad
      ),
    }))
    .filter(
      (c) =>
        Number.isFinite(c.cantidad_kg) &&
        c.cantidad_kg > 0 &&
        Number.isFinite(c.id_comunidad_recogida)
    );

  if (cargas.length === 0) {
    return fallo(
      "No tienes cargas pendientes disponibles para la temporada y fecha seleccionadas."
    );
  }

  const { data: vehiculosRaw, error: errorVehiculos } = await supabase
    .from("vehiculo")
    .select(
      "id_vehiculo, placa, capacidad_kg, costo_por_km, estado, activo, vehiculo_tarifa(combustible_por_km, mantenimiento_por_km, costo_chofer_recorrido, costo_ayudantes_recorrido, cantidad_ayudantes)"
    )
    .eq("owner_id", perfil.id)
    .eq("estado", "disponible")
    .eq("activo", true)
    .order("id_vehiculo");

  if (errorVehiculos) {
    return fallo("No se pudieron consultar tus vehículos.");
  }

  const idsVehiculos = (vehiculosRaw ?? []).map((v) =>
    Number(v.id_vehiculo)
  );

  const { data: rutasFecha, error: errorRutas } = idsVehiculos.length
    ? await supabase
        .from("ruta")
        .select("id_vehiculo")
        .eq("fecha", fecha)
        .in("id_vehiculo", idsVehiculos)
    : { data: [], error: null };

  if (errorRutas) {
    return fallo(
      "No se pudieron consultar las rutas existentes para la fecha seleccionada."
    );
  }

  const vehiculosOcupados = new Set(
    (rutasFecha ?? []).map((r) => Number(r.id_vehiculo))
  );

  const vehiculos: VehiculoSolver[] = [];

  for (const v of vehiculosRaw ?? []) {
    const idVehiculo = Number(v.id_vehiculo);
    if (vehiculosOcupados.has(idVehiculo)) continue;

    const capacidad = Number(v.capacidad_kg);
    if (!Number.isFinite(capacidad) || capacidad <= 0) {
      return fallo(
        `El vehículo ${String(v.placa)} no tiene una capacidad válida.`
      );
    }

    const tarifa = (
      Array.isArray(v.vehiculo_tarifa)
        ? v.vehiculo_tarifa[0]
        : v.vehiculo_tarifa
    ) as TarifaVehiculo | null;

    const combustible = tarifa
      ? Number(tarifa.combustible_por_km ?? 0)
      : Number(v.costo_por_km ?? 0);

    if (!Number.isFinite(combustible) || combustible <= 0) {
      return fallo(
        `Completa el costo por combustible del vehículo ${String(v.placa)} en Mis vehículos antes de optimizar.`
      );
    }

    const mantenimiento = tarifa
      ? Number(tarifa.mantenimiento_por_km ?? 0)
      : 0;
    const chofer = tarifa
      ? Number(tarifa.costo_chofer_recorrido ?? 0)
      : 0;
    const costoAyudante = tarifa
      ? Number(tarifa.costo_ayudantes_recorrido ?? 0)
      : 0;
    const cantidadAyudantes =
      tarifa &&
      tarifa.cantidad_ayudantes !== null &&
      tarifa.cantidad_ayudantes !== undefined
        ? Math.trunc(Number(tarifa.cantidad_ayudantes))
        : 0;

    const ayudantesTotal = redondear2(
      Math.max(0, costoAyudante) * Math.max(0, cantidadAyudantes)
    );

    vehiculos.push({
      id_vehiculo: idVehiculo,
      placa: String(v.placa),
      capacidad_kg: capacidad,
      combustible_por_km: Math.max(0, combustible),
      mantenimiento_por_km: Math.max(0, mantenimiento),
      costo_chofer_recorrido: Math.max(0, chofer),
      costo_ayudantes_recorrido: ayudantesTotal,
      cantidad_ayudantes: Math.max(0, cantidadAyudantes),
    });
  }

  if (vehiculos.length === 0) {
    return fallo(
      "No tienes vehículos disponibles para la fecha seleccionada (pueden estar asignados a otras rutas)."
    );
  }

  const idsComunidadesRecogida = Array.from(
    new Set(cargas.map((c) => c.id_comunidad_recogida))
  );

  const { data: comunidadesRecogida, error: errorComunidadesRecogida } =
    await supabase
      .from("comunidad")
      .select("id_comunidad, nombre, activo")
      .in("id_comunidad", idsComunidadesRecogida);

  if (errorComunidadesRecogida) {
    return fallo("No se pudieron consultar los lugares de recogida.");
  }

  const mapaComunidades = new Map(
    (comunidadesRecogida ?? []).map(
      (c) =>
        [
          Number(c.id_comunidad),
          { nombre: String(c.nombre), activo: c.activo === true },
        ] as const
    )
  );

  for (const idComunidadRecogida of idsComunidadesRecogida) {
    const info = mapaComunidades.get(idComunidadRecogida);
    if (!info) {
      return fallo(`El lugar de recogida ${idComunidadRecogida} no existe.`);
    }
    if (!info.activo) {
      return fallo(`El lugar de recogida ${info.nombre} está inactivo.`);
    }
  }

  const distanciasPorComunidad = new Map<number, number>();

  for (const idComunidadRecogida of idsComunidadesRecogida) {
    if (idComunidadRecogida === idComunidadCentro) {
      distanciasPorComunidad.set(idComunidadRecogida, 0);
      continue;
    }

    const [idaRes, vueltaRes] = await Promise.all([
      supabase
        .from("distancia")
        .select("distancia_km")
        .eq("id_origen", idComunidadCentro)
        .eq("id_destino", idComunidadRecogida)
        .maybeSingle(),
      supabase
        .from("distancia")
        .select("distancia_km")
        .eq("id_origen", idComunidadRecogida)
        .eq("id_destino", idComunidadCentro)
        .maybeSingle(),
    ]);

    if (idaRes.error || vueltaRes.error) {
      return fallo("No se pudo consultar la matriz de distancias.");
    }
    if (!idaRes.data || !vueltaRes.data) {
      const nombre =
        mapaComunidades.get(idComunidadRecogida)?.nombre ?? idComunidadRecogida;
      return fallo(
        `Falta la distancia manual entre el centro de acopio y el lugar de recogida ${nombre} (${idComunidadCentro} ↔ ${idComunidadRecogida}).`
      );
    }

    distanciasPorComunidad.set(
      idComunidadRecogida,
      redondear2(
        Number(idaRes.data.distancia_km) + Number(vueltaRes.data.distancia_km)
      )
    );
  }

  const grupos = new Map<
    number,
    { id_carga: number; cantidad_kg: number }[]
  >();

  for (const carga of cargas) {
    const grupo = grupos.get(carga.id_comunidad_recogida) ?? [];
    grupo.push({ id_carga: carga.id_carga, cantidad_kg: carga.cantidad_kg });
    grupos.set(carga.id_comunidad_recogida, grupo);
  }

  const gruposOrdenados = Array.from(grupos.entries())
    .map(([idComunidadRecogida, cargasGrupo]) => ({
      id_comunidad_recogida: idComunidadRecogida,
      cargas: cargasGrupo,
      demanda_kg: redondear2(
        cargasGrupo.reduce((suma, c) => suma + c.cantidad_kg, 0)
      ),
    }))
    .sort(
      (a, b) =>
        b.demanda_kg - a.demanda_kg ||
        a.id_comunidad_recogida - b.id_comunidad_recogida
    );

  const vehiculosUsados = new Set<number>();
  const rutasAsignadas: {
    id_vehiculo: number;
    placa: string;
    ids_carga: number[];
    demanda_kg: number;
    distancia_km: number;
    costo_total: number;
    id_comunidad_recogida: number;
    comunidad_recogida_nombre: string;
  }[] = [];
  const cargasNoAsignadas: CargaNoAsignadaProductor[] = [];

  for (const grupo of gruposOrdenados) {
    const vehiculosDisponibles = vehiculos.filter(
      (v) => !vehiculosUsados.has(v.id_vehiculo)
    );
    const distanciaKm =
      distanciasPorComunidad.get(grupo.id_comunidad_recogida) ?? 0;
    const asignacionGrupo = asignarCargasProductor(
      grupo.cargas,
      vehiculosDisponibles,
      distanciaKm
    );

    for (const carga of asignacionGrupo.cargas_no_asignadas) {
      cargasNoAsignadas.push({
        id_carga: carga.id_carga,
        cantidad_kg: carga.cantidad_kg,
      });
    }

    const nombreComunidad =
      mapaComunidades.get(grupo.id_comunidad_recogida)?.nombre ?? "—";

    for (const ruta of asignacionGrupo.rutas) {
      vehiculosUsados.add(ruta.id_vehiculo);
      rutasAsignadas.push({
        id_vehiculo: ruta.id_vehiculo,
        placa: ruta.placa,
        ids_carga: ruta.ids_carga,
        demanda_kg: ruta.demanda_kg,
        distancia_km: ruta.distancia_km,
        costo_total: ruta.desglose_costo.total,
        id_comunidad_recogida: grupo.id_comunidad_recogida,
        comunidad_recogida_nombre: nombreComunidad,
      });
    }
  }

  if (cargasNoAsignadas.length > 0) {
    const kgSinAsignar = redondear2(
      cargasNoAsignadas.reduce(
        (suma, c) => suma + (Number.isFinite(c.cantidad_kg) ? c.cantidad_kg : 0),
        0
      )
    );
    return {
      ok: false,
      mensaje: `No se pudieron asignar ${cargasNoAsignadas.length} carga(s) (${kgSinAsignar} kg). Revisa las capacidades, los lugares de recogida y los costos de tus vehículos.`,
      cargas_no_asignadas: cargasNoAsignadas,
    };
  }

  if (rutasAsignadas.length === 0) {
    return fallo("No se generaron rutas para las cargas seleccionadas.");
  }

  const asignaciones = rutasAsignadas.map((r) => ({
    id_vehiculo: r.id_vehiculo,
    ids_carga: r.ids_carga,
  }));

  const { data: rutasCreadas, error: errorRpc } = await supabase.rpc(
    "rpc_crear_rutas_productor",
    {
      p_id_centro: id_centro,
      p_fecha: fecha,
      p_asignaciones: asignaciones,
    }
  );

  if (errorRpc) {
    const mensajeRpc = String(errorRpc.message ?? "");
    const faltaMigracion =
      mensajeRpc.includes("rpc_crear_rutas_productor") ||
      errorRpc.code === "PGRST202";
    return fallo(
      faltaMigracion
        ? "Falta aplicar la migración sql/25_rutas_optimizadas_productor.sql en Supabase."
        : mensajeRpc || "No se pudieron crear las rutas."
    );
  }

  const idsRutas = Array.isArray(rutasCreadas)
    ? rutasCreadas
        .map((id) => Number(id))
        .filter((id) => Number.isFinite(id) && id > 0)
    : [];

  const rutas: RutaOptimizadaProductor[] = rutasAsignadas.map((r, i) => ({
    id_ruta: idsRutas[i] ?? 0,
    id_vehiculo: r.id_vehiculo,
    placa: r.placa,
    ids_carga: r.ids_carga,
    demanda_kg: r.demanda_kg,
    distancia_km: r.distancia_km,
    costo_total: r.costo_total,
    id_comunidad_recogida: r.id_comunidad_recogida,
    comunidad_recogida_nombre: r.comunidad_recogida_nombre,
  }));

  const totalKg = redondear2(
    rutas.reduce((suma, r) => suma + r.demanda_kg, 0)
  );
  const totalCosto = redondear2(
    rutas.reduce((suma, r) => suma + r.costo_total, 0)
  );
  const totalKm = redondear2(
    rutas.reduce((suma, r) => suma + r.distancia_km, 0)
  );

  revalidatePath("/usuario/optimizar");
  revalidatePath("/usuario/rutas");
  revalidatePath("/usuario/cargas");
  revalidatePath("/usuario/dashboard");
  revalidatePath("/admin/rutas");
  revalidatePath("/admin/cargas");
  revalidatePath("/admin/dashboard");

  const totalCargas = rutas.reduce((suma, r) => suma + r.ids_carga.length, 0);
  return {
    ok: true,
    mensaje: `Se crearon ${rutas.length} ruta(s) y se asignaron ${totalCargas} carga(s).`,
    rutas,
    total_kg: totalKg,
    total_costo: totalCosto,
    total_km: totalKm,
    cargas_no_asignadas: [],
  };
}
