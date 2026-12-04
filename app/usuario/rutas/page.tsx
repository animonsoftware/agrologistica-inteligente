import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { EncabezadoPagina } from "@/components/ui/EncabezadoPagina";
import { AlertaEstado } from "@/components/ui/AlertaEstado";
import { TablaDatos, type ColumnaTabla } from "@/components/ui/TablaDatos";
import {
  FormularioRutaProductor,
  type CargaRutaOpcion,
  type CentroRutaOpcion,
  type VehiculoRutaOpcion,
} from "@/components/rutas/FormularioRutaProductor";
import { BotonCerrarRutaProductor } from "@/components/rutas/BotonCerrarRutaProductor";
import { BotonMarcarRecogidasRutaProductor } from "@/components/rutas/BotonMarcarRecogidasRutaProductor";
import { BotonVerDescargarCvrp } from "@/components/rutas/BotonVerDescargarCvrp";
import type { Ruta } from "@/lib/types/dominio";
import { filtroCargasPropias } from "@/lib/supabase/filtros";

type FilaRuta = Ruta & {
  vehiculo_placa: string;
  centro_nombre: string;
  puede_gestionar: boolean;
  mis_cargas_total: number;
  mis_cargas_asignadas: number;
  mis_cargas_recogidas: number;
};

const COLUMNAS: ColumnaTabla<FilaRuta>[] = [
  { clave: "fecha", encabezado: "Fecha", renderizar: (r) => r.fecha },
  { clave: "vehiculo", encabezado: "Vehículo", renderizar: (r) => r.vehiculo_placa },
  { clave: "centro", encabezado: "Centro de acopio", renderizar: (r) => r.centro_nombre },
  {
    clave: "km",
    encabezado: "Distancia (km)",
    alineacion: "derecha",
    renderizar: (r) => r.distancia_total_km.toFixed(1),
  },
  {
    clave: "costo",
    encabezado: "Costo total (Bs)",
    alineacion: "derecha",
    destacada: true,
    renderizar: (r) => (
      <span className="inline-flex items-center rounded-md bg-forest px-2.5 py-1 text-sm font-semibold tabular-nums text-cream">
        {r.costo_total.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
      </span>
    ),
  },
  { clave: "estado", encabezado: "Estado", renderizar: (r) => r.estado },
  {
    clave: "mis_cargas",
    encabezado: "Mis cargas",
    alineacion: "centro",
    renderizar: (r) => {
      if (r.mis_cargas_total === 0) return "—";

      return (
        <div className="text-xs">
          <span className="font-semibold text-forest-dark">
            {r.mis_cargas_recogidas}/{r.mis_cargas_total}
          </span>{" "}
          recogidas
          {r.mis_cargas_asignadas > 0 ? (
            <span className="mt-0.5 block text-amber-800">
              {r.mis_cargas_asignadas} por recoger
            </span>
          ) : null}
        </div>
      );
    },
  },
  {
    clave: "acciones",
    encabezado: "Acciones",
    alineacion: "centro",
    renderizar: (r) => {
      const puedeMarcar = r.mis_cargas_asignadas > 0;

      if (!r.puede_gestionar && !puedeMarcar) {
        return <span className="text-xs text-forest/60">Solo lectura</span>;
      }

      return (
        <div className="flex flex-col items-center gap-1.5">
          {r.puede_gestionar ? (
            <BotonVerDescargarCvrp idRuta={r.id_ruta} />
          ) : null}
          {puedeMarcar ? (
            <BotonMarcarRecogidasRutaProductor
              idRuta={r.id_ruta}
              cantidadPendiente={r.mis_cargas_asignadas}
            />
          ) : null}
          {r.puede_gestionar && r.estado !== "completada" ? (
            <BotonCerrarRutaProductor idRuta={r.id_ruta} />
          ) : r.puede_gestionar && r.estado === "completada" ? (
            <span className="text-xs font-medium text-emerald-800">Cerrada</span>
          ) : null}
        </div>
      );
    },
  },
];

export default async function UsuarioRutasPage() {
  const perfil = await getCurrentProfile();
  if (!perfil) redirect("/login?next=/usuario/rutas");

  const supabase = await createClient();

  const [
    cargasAsignadasRes,
    gestionablesRes,
    vehiculosRes,
    centrosRes,
    cargasPendientesRes,
    productorRes,
    comunidadesRes,
  ] = await Promise.all([
    supabase
      .from("carga")
      .select("id_ruta, estado")
      .or(filtroCargasPropias(perfil))
      .not("id_ruta", "is", null),
    supabase.rpc("rpc_mis_rutas_gestionables"),
    supabase
      .from("vehiculo")
      .select("id_vehiculo, placa, capacidad_kg")
      .eq("owner_id", perfil.id)
      .eq("estado", "disponible")
      .eq("activo", true)
      .order("placa"),
    supabase
      .from("centro_acopio")
      .select("id_centro, nombre, id_comunidad")
      .eq("activo", true)
      .order("nombre"),
    supabase
      .from("carga")
      .select(
        "id_carga, cantidad_kg, fecha_disponible, id_comunidad_recogida"
      )
      .or(filtroCargasPropias(perfil))
      .eq("estado", "pendiente")
      .is("id_ruta", null)
      .order("fecha_disponible", { ascending: true }),
    supabase
      .from("productor")
      .select("id_productor, id_comunidad, activo")
      .eq("id_productor", perfil.id_productor ?? 0)
      .maybeSingle(),
    supabase.from("comunidad").select("id_comunidad, nombre"),
  ]);

  const idsRuta = Array.from(
    new Set(
      (cargasAsignadasRes.data ?? [])
        .map((c) => c.id_ruta)
        .filter((id): id is number => typeof id === "number")
    )
  );

  const resumenCargasPorRuta = new Map<
    number,
    { total: number; asignadas: number; recogidas: number }
  >();
  for (const c of cargasAsignadasRes.data ?? []) {
    if (typeof c.id_ruta !== "number") continue;
    const resumen = resumenCargasPorRuta.get(c.id_ruta) ?? {
      total: 0,
      asignadas: 0,
      recogidas: 0,
    };
    resumen.total += 1;
    if (c.estado === "asignada") resumen.asignadas += 1;
    if (c.estado === "recogida") resumen.recogidas += 1;
    resumenCargasPorRuta.set(c.id_ruta, resumen);
  }

  const { data: rutasRaw, error: errorRutas } = idsRuta.length
    ? await supabase
        .from("ruta")
        .select(
          "id_ruta, fecha, distancia_total_km, costo_total, estado, id_vehiculo, id_centro, vehiculo(placa), centro_acopio(nombre)"
        )
        .in("id_ruta", idsRuta)
        .order("fecha", { ascending: false })
    : { data: [], error: null };

  const rutasGestionables = new Set(
    (gestionablesRes.data ?? []).map((fila: { id_ruta: number | string }) =>
      Number(fila.id_ruta)
    )
  );
  const errorGestion = Boolean(gestionablesRes.error);

  const rutas: FilaRuta[] =
    errorRutas || cargasAsignadasRes.error
      ? []
      : (rutasRaw ?? []).map((r) => {
          const resumen = resumenCargasPorRuta.get(r.id_ruta) ?? {
            total: 0,
            asignadas: 0,
            recogidas: 0,
          };

          return {
            id_ruta: r.id_ruta,
            fecha: r.fecha,
            distancia_total_km: Number(r.distancia_total_km),
            costo_total: Number(r.costo_total),
            estado: r.estado,
            id_vehiculo: r.id_vehiculo,
            id_centro: r.id_centro,
            vehiculo_placa:
              (Array.isArray(r.vehiculo)
                ? r.vehiculo[0]?.placa
                : (r.vehiculo as { placa: string } | null)?.placa) ?? "—",
            centro_nombre:
              (Array.isArray(r.centro_acopio)
                ? r.centro_acopio[0]?.nombre
                : (r.centro_acopio as { nombre: string } | null)?.nombre) ?? "—",
            puede_gestionar: rutasGestionables.has(Number(r.id_ruta)),
            mis_cargas_total: resumen.total,
            mis_cargas_asignadas: resumen.asignadas,
            mis_cargas_recogidas: resumen.recogidas,
          };
        });

  const vehiculos: VehiculoRutaOpcion[] = (vehiculosRes.data ?? []).map((v) => ({
    id_vehiculo: v.id_vehiculo,
    placa: v.placa,
    capacidad_kg: Number(v.capacidad_kg),
  }));

  const centros: CentroRutaOpcion[] = (centrosRes.data ?? []).map((c) => ({
    id_centro: c.id_centro,
    nombre: c.nombre,
  }));

  const mapaComunidades = new Map(
    (comunidadesRes.data ?? []).map((c) => [c.id_comunidad, c.nombre] as const)
  );
  const productor = productorRes.data;
  const idComunidadOrigen = productor?.id_comunidad ?? null;
  const comunidadOrigen =
    idComunidadOrigen !== null
      ? (mapaComunidades.get(idComunidadOrigen) ?? null)
      : null;

  const cargas: CargaRutaOpcion[] = (cargasPendientesRes.data ?? []).map((c) => {
    const idComunidadRecogida =
      c.id_comunidad_recogida ?? idComunidadOrigen ?? null;

    return {
      id_carga: c.id_carga,
      cantidad_kg: Number(c.cantidad_kg),
      fecha_disponible: c.fecha_disponible,
      id_comunidad_recogida: idComunidadRecogida,
      comunidad_recogida_nombre:
        idComunidadRecogida !== null
          ? (mapaComunidades.get(idComunidadRecogida) ?? "—")
          : "—",
    };
  });

  const errorFormulario =
    Boolean(vehiculosRes.error) ||
    Boolean(centrosRes.error) ||
    Boolean(cargasPendientesRes.error) ||
    Boolean(productorRes.error) ||
    Boolean(comunidadesRes.error);

  const puedeCrearRuta =
    !errorFormulario &&
    perfil.id_productor !== null &&
    productor !== null &&
    productor.activo &&
    productor.id_comunidad !== null &&
    vehiculos.length > 0 &&
    centros.length > 0 &&
    cargas.length > 0;

  const fechaSugerida = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Mis rutas"
        descripcion="Crea tu propia ruta de recolección con tu vehículo y tus cargas pendientes, consulta las rutas que incluyen tus cargas y revisa o descarga el CVRP de tus rutas propias. El costo total en bolivianos es el indicador clave de tu ruta: mientras menor sea, más eficiente resulta tu plan de recolección."
      />

      <AlertaEstado
        tipo="info"
        titulo="Marcar tus cargas como recogidas"
        mensaje="Usa «Marcar recogidas» en Acciones para confirmar que tus cargas fueron recolectadas. «Cerrar ruta» completa una ruta cuando todas sus cargas son tuyas, aunque el vehículo no sea de tu propiedad. En rutas compartidas, la ruta se completa automáticamente cuando todos los productores han marcado sus cargas como recogidas."
      />

      {errorRutas || cargasAsignadasRes.error || errorGestion ? (
        <AlertaEstado
          tipo="error"
          titulo="Error al cargar tus rutas"
          mensaje="No se pudieron consultar las rutas asociadas a tus cargas o verificar cuáles puedes gestionar."
        />
      ) : null}

      {errorFormulario ? (
        <AlertaEstado
          tipo="error"
          titulo="Error al preparar el formulario de ruta"
          mensaje="No se pudieron consultar tus vehículos, centros de acopio o cargas pendientes."
        />
      ) : null}

      {perfil.id_productor === null ? (
        <AlertaEstado
          tipo="advertencia"
          titulo="Perfil sin productor vinculado"
          mensaje="Tu cuenta aún no tiene un productor asignado. Cierra sesión y vuelve a entrar para generarlo automáticamente; si persiste, contacta al administrador."
        />
      ) : null}

      {productor && !productor.activo ? (
        <AlertaEstado
          tipo="advertencia"
          titulo="Productor inactivo"
          mensaje="El productor asociado a tu cuenta está inactivo. Contacta al administrador para revisar tu registro."
        />
      ) : null}

      {productor && productor.activo && productor.id_comunidad === null ? (
        <AlertaEstado
          tipo="advertencia"
          titulo="Perfil de productor incompleto"
          mensaje="Completa tu CI y tu comunidad en Mi perfil antes de crear una ruta."
        />
      ) : null}

      {!errorFormulario && vehiculos.length === 0 ? (
        <AlertaEstado
          tipo="advertencia"
          titulo="Sin vehículos disponibles"
          mensaje="Registra un vehículo disponible en Mis vehículos para poder armar tu ruta."
        />
      ) : null}

      {!errorFormulario && centros.length === 0 ? (
        <AlertaEstado
          tipo="advertencia"
          titulo="Sin centros de acopio activos"
          mensaje="No hay centros de acopio activos registrados. Solicita al administrador que habilite uno."
        />
      ) : null}

      {!errorFormulario && cargas.length === 0 ? (
        <AlertaEstado
          tipo="info"
          titulo="Sin cargas pendientes"
          mensaje="No tienes cargas pendientes por asignar. Declara una carga en Mis cargas para poder crear una ruta."
        />
      ) : null}

      {!errorFormulario && vehiculos.length === 0 ? (
        <p className="text-sm text-forest/80">
          <Link
            href="/usuario/vehiculos"
            className="font-semibold text-castana hover:underline"
          >
            Ir a Mis vehículos
          </Link>
        </p>
      ) : null}

      {puedeCrearRuta ? (
        <FormularioRutaProductor
          vehiculos={vehiculos}
          centros={centros}
          cargas={cargas}
          comunidadOrigen={comunidadOrigen}
          fechaSugerida={fechaSugerida}
        />
      ) : null}

      <TablaDatos
        columnas={COLUMNAS}
        datos={rutas}
        claveFila={(r) => r.id_ruta}
        tituloVacio="Sin rutas asignadas"
        mensajeVacio="Cuando crees una ruta o el administrador genere un plan con tus cargas, aparecerá aquí."
      />
    </div>
  );
}
