import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { EncabezadoPagina } from "@/components/ui/EncabezadoPagina";
import { AlertaEstado } from "@/components/ui/AlertaEstado";
import { filtroCargasPropias } from "@/lib/supabase/filtros";
import {
  PanelOptimizarProductor,
  type CargaOptimizarOpcion,
  type CentroOptimizarOpcion,
  type TemporadaOptimizarOpcion,
  type VehiculoOptimizarOpcion,
} from "@/components/optimizacion/PanelOptimizarProductor";

function valorRelacion<T>(relacion: T | T[] | null): T | null {
  if (!relacion) return null;
  return Array.isArray(relacion) ? (relacion[0] ?? null) : relacion;
}

export default async function UsuarioOptimizarPage() {
  const perfil = await getCurrentProfile();
  if (!perfil) redirect("/login?next=/usuario/optimizar");

  const supabase = await createClient();

  const [
    productorRes,
    temporadasRes,
    centrosRes,
    vehiculosRes,
    cargasRes,
  ] = await Promise.all([
    supabase
      .from("productor")
      .select(
        "id_productor, id_comunidad, activo, comunidad:id_comunidad(nombre, activo)"
      )
      .eq("id_productor", perfil.id_productor ?? 0)
      .eq("owner_id", perfil.id)
      .maybeSingle(),
    supabase
      .from("temporada")
      .select("id_temporada, nombre, fecha_inicio, fecha_fin")
      .eq("activo", true)
      .order("fecha_inicio"),
    supabase
      .from("centro_acopio")
      .select(
        "id_centro, nombre, id_comunidad, comunidad:id_comunidad(activo)"
      )
      .eq("activo", true)
      .order("nombre"),
    supabase
      .from("vehiculo")
      .select("id_vehiculo, placa, capacidad_kg")
      .eq("owner_id", perfil.id)
      .eq("estado", "disponible")
      .eq("activo", true)
      .order("placa"),
    supabase
      .from("carga")
      .select("id_carga, cantidad_kg, fecha_disponible, id_temporada")
      .or(filtroCargasPropias(perfil))
      .eq("estado", "pendiente")
      .is("id_ruta", null)
      .not("id_temporada", "is", null)
      .order("fecha_disponible", { ascending: true }),
  ]);

  const errorDatos =
    Boolean(productorRes.error) ||
    Boolean(temporadasRes.error) ||
    Boolean(centrosRes.error) ||
    Boolean(vehiculosRes.error) ||
    Boolean(cargasRes.error);

  const productor = productorRes.data;
  const comunidadProductor = productor
    ? valorRelacion(
        productor.comunidad as
          | { nombre: string; activo: boolean }
          | { nombre: string; activo: boolean }[]
          | null
      )
    : null;

  const comunidadActiva = comunidadProductor?.activo === true;
  const comunidadOrigen = comunidadProductor?.nombre ?? null;

  const temporadas: TemporadaOptimizarOpcion[] = (temporadasRes.data ?? []).map(
    (t) => ({
      id_temporada: t.id_temporada,
      nombre: t.nombre,
      fecha_inicio: String(t.fecha_inicio),
      fecha_fin: String(t.fecha_fin),
    })
  );

  const centros: CentroOptimizarOpcion[] = (centrosRes.data ?? [])
    .filter((c) => {
      const comunidad = valorRelacion(
        c.comunidad as { activo: boolean } | { activo: boolean }[] | null
      );
      return comunidad?.activo === true;
    })
    .map((c) => ({ id_centro: c.id_centro, nombre: c.nombre }));

  const vehiculos: VehiculoOptimizarOpcion[] = (vehiculosRes.data ?? []).map(
    (v) => ({
      id_vehiculo: v.id_vehiculo,
      placa: v.placa,
      capacidad_kg: Number(v.capacidad_kg),
    })
  );

  const cargas: CargaOptimizarOpcion[] = (cargasRes.data ?? []).map((c) => ({
    id_carga: c.id_carga,
    cantidad_kg: Number(c.cantidad_kg),
    fecha_disponible: String(c.fecha_disponible),
    id_temporada: Number(c.id_temporada),
  }));

  const sinProductor = perfil.id_productor === null;
  const productorNoEncontrado =
    !errorDatos && !sinProductor && !productor;
  const productorInactivo = Boolean(productor) && productor?.activo !== true;
  const perfilIncompleto =
    Boolean(productor) &&
    productor?.activo === true &&
    (productor?.id_comunidad === null ||
      productor?.id_comunidad === undefined);
  const comunidadInactiva =
    Boolean(productor) &&
    productor?.activo === true &&
    productor?.id_comunidad !== null &&
    productor?.id_comunidad !== undefined &&
    !comunidadActiva;

  const puedeOptimizar =
    !errorDatos &&
    !sinProductor &&
    Boolean(productor) &&
    productor?.activo === true &&
    comunidadActiva &&
    temporadas.length > 0 &&
    centros.length > 0 &&
    vehiculos.length > 0 &&
    cargas.length > 0;

  const fechaSugerida = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Optimizar rutas"
        descripcion="Calcula una asignación de bajo costo para repartir tus cargas pendientes entre tus propios vehículos y crea las rutas de una vez."
      />

      {errorDatos ? (
        <AlertaEstado
          tipo="error"
          titulo="Error al preparar la optimización"
          mensaje="No se pudieron consultar tus datos, temporadas o centros de acopio. Verifica tu sesión y la conexión con Supabase."
        />
      ) : null}

      {sinProductor ? (
        <AlertaEstado
          tipo="advertencia"
          titulo="Perfil sin productor vinculado"
          mensaje="Tu cuenta aún no tiene un productor asignado. Cierra sesión y vuelve a entrar para generarlo automáticamente; si persiste, contacta al administrador."
        />
      ) : null}

      {productorNoEncontrado ? (
        <AlertaEstado
          tipo="advertencia"
          titulo="Productor no encontrado"
          mensaje="Tu perfil apunta a un productor que no existe, no te pertenece o está inactivo. Contacta al administrador para revisar tu registro."
        />
      ) : null}

      {productorInactivo ? (
        <AlertaEstado
          tipo="advertencia"
          titulo="Productor inactivo"
          mensaje="El productor asociado a tu cuenta está inactivo. Contacta al administrador para revisar tu registro."
        />
      ) : null}

      {perfilIncompleto ? (
        <AlertaEstado
          tipo="advertencia"
          titulo="Perfil de productor incompleto"
          mensaje="Completa tu CI y tu comunidad en Mi perfil antes de optimizar rutas."
        />
      ) : null}

      {comunidadInactiva ? (
        <AlertaEstado
          tipo="advertencia"
          titulo="Comunidad inactiva"
          mensaje="La comunidad asociada a tu productor está inactiva. Contacta al administrador."
        />
      ) : null}

      {!errorDatos && temporadas.length === 0 ? (
        <AlertaEstado
          tipo="info"
          titulo="Sin temporadas activas"
          mensaje="No hay temporadas activas para planificar. Solicita al administrador que habilite una."
        />
      ) : null}

      {!errorDatos && centros.length === 0 ? (
        <AlertaEstado
          tipo="info"
          titulo="Sin centros de acopio activos"
          mensaje="No hay centros de acopio activos con comunidad habilitada. Solicita al administrador que habilite uno."
        />
      ) : null}

      {!errorDatos && vehiculos.length === 0 ? (
        <AlertaEstado
          tipo="advertencia"
          titulo="Sin vehículos disponibles"
          mensaje="Registra un vehículo disponible en Mis vehículos para poder optimizar tus rutas."
        />
      ) : null}

      {!errorDatos && cargas.length === 0 ? (
        <AlertaEstado
          tipo="info"
          titulo="Sin cargas pendientes"
          mensaje="Declara una carga pendiente en Mis cargas para que el optimizador pueda asignarla."
        />
      ) : null}

      <p className="flex flex-wrap gap-4 text-sm">
        <Link
          href="/usuario/vehiculos"
          className="font-semibold text-castana hover:underline"
        >
          Administrar mis vehículos
        </Link>
        <Link
          href="/usuario/cargas"
          className="font-semibold text-castana hover:underline"
        >
          Declarar mis cargas
        </Link>
      </p>

      {puedeOptimizar ? (
        <PanelOptimizarProductor
          temporadas={temporadas}
          centros={centros}
          vehiculos={vehiculos}
          cargas={cargas}
          comunidadOrigen={comunidadOrigen}
          fechaSugerida={fechaSugerida}
        />
      ) : null}
    </div>
  );
}
