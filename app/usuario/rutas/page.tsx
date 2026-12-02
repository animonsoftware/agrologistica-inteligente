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
import type { Ruta } from "@/lib/types/dominio";
import { filtroCargasPropias } from "@/lib/supabase/filtros";

type FilaRuta = Ruta & {
  vehiculo_placa: string;
  centro_nombre: string;
  puede_gestionar: boolean;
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
    encabezado: "Costo (Bs)",
    alineacion: "derecha",
    renderizar: (r) =>
      r.costo_total.toLocaleString("es-BO", { minimumFractionDigits: 2 }),
  },
  { clave: "estado", encabezado: "Estado", renderizar: (r) => r.estado },
  {
    clave: "acciones",
    encabezado: "Acciones",
    alineacion: "centro",
    renderizar: (r) => {
      if (!r.puede_gestionar) {
        return <span className="text-xs text-forest/60">Solo lectura</span>;
      }

      return (
        <div className="flex flex-col items-center gap-1.5">
          <a
            href={`/api/mis-rutas/${r.id_ruta}/cvrp?formato=txt`}
            className="rounded-md border border-forest/25 bg-white px-2.5 py-1 text-xs font-medium text-forest-dark hover:bg-forest/5"
          >
            Descargar CVRP
          </a>
          {r.estado !== "completada" ? (
            <BotonCerrarRutaProductor idRuta={r.id_ruta} />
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
      .select("id_ruta")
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
      .select("id_carga, cantidad_kg, fecha_disponible")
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
      : (rutasRaw ?? []).map((r) => ({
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
        }));

  const vehiculos: VehiculoRutaOpcion[] = (vehiculosRes.data ?? []).map((v) => ({
    id_vehiculo: v.id_vehiculo,
    placa: v.placa,
    capacidad_kg: Number(v.capacidad_kg),
  }));

  const centros: CentroRutaOpcion[] = (centrosRes.data ?? []).map((c) => ({
    id_centro: c.id_centro,
    nombre: c.nombre,
  }));

  const cargas: CargaRutaOpcion[] = (cargasPendientesRes.data ?? []).map((c) => ({
    id_carga: c.id_carga,
    cantidad_kg: Number(c.cantidad_kg),
    fecha_disponible: c.fecha_disponible,
  }));

  const productor = productorRes.data;
  const comunidadOrigen =
    comunidadesRes.data?.find((c) => c.id_comunidad === productor?.id_comunidad)
      ?.nombre ?? null;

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
        descripcion="Crea tu propia ruta de recolección con tu vehículo y tus cargas pendientes, consulta las rutas que incluyen tus cargas y descarga el CVRP de tus rutas propias."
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
