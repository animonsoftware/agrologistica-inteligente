import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { EncabezadoPagina } from "@/components/ui/EncabezadoPagina";
import { AlertaEstado } from "@/components/ui/AlertaEstado";
import { TablaDatos, type ColumnaTabla } from "@/components/ui/TablaDatos";
import type { Ruta } from "@/lib/types/dominio";
import { filtroCargasPropias } from "@/lib/supabase/filtros";

type FilaRuta = Ruta & { vehiculo_placa: string; centro_nombre: string };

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
  { clave: "estado", encabezado: "Estado", renderizar: (r) => r.estado },
];

export default async function UsuarioRutasPage() {
  const perfil = await getCurrentProfile();
  if (!perfil) redirect("/login?next=/usuario/rutas");

  const supabase = await createClient();

  // Rutas donde el usuario tiene cargas asignadas (a través de carga.id_ruta)
  const { data: cargasUsuario, error: errorCargas } = await supabase
    .from("carga")
    .select("id_ruta")
    .or(filtroCargasPropias(perfil))
    .not("id_ruta", "is", null);

  const idsRuta = Array.from(
    new Set(
      (cargasUsuario ?? [])
        .map((c) => c.id_ruta)
        .filter((id): id is number => typeof id === "number")
    )
  );

  const { data, error } = idsRuta.length
    ? await supabase
        .from("ruta")
        .select(
          "id_ruta, fecha, distancia_total_km, costo_total, estado, id_vehiculo, id_centro, vehiculo(placa), centro_acopio(nombre)"
        )
        .in("id_ruta", idsRuta)
        .order("fecha", { ascending: false })
    : { data: [], error: null };

  const rutas: FilaRuta[] = error || errorCargas
    ? []
    : (data ?? []).map((r) => ({
        id_ruta: r.id_ruta,
        fecha: r.fecha,
        distancia_total_km: r.distancia_total_km,
        costo_total: r.costo_total,
        estado: r.estado,
        id_vehiculo: r.id_vehiculo,
        id_centro: r.id_centro,
        vehiculo_placa:
          (Array.isArray(r.vehiculo) ? r.vehiculo[0]?.placa : (r.vehiculo as { placa: string } | null)?.placa) ?? "—",
        centro_nombre:
          (Array.isArray(r.centro_acopio)
            ? r.centro_acopio[0]?.nombre
            : (r.centro_acopio as { nombre: string } | null)?.nombre) ?? "—",
      }));

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Mis rutas"
        descripcion="Rutas generadas por el sistema que incluyen tus cargas declaradas."
      />

      {error || errorCargas ? (
        <AlertaEstado
          tipo="error"
          titulo="Error al cargar tus rutas"
          mensaje="No se pudieron consultar las rutas asociadas a tus cargas."
        />
      ) : null}

      <TablaDatos
        columnas={COLUMNAS}
        datos={rutas}
        claveFila={(r) => r.id_ruta}
        tituloVacio="Sin rutas asignadas"
        mensajeVacio="Cuando el administrador genere una ruta con tus cargas, aparecerá aquí."
      />
    </div>
  );
}
