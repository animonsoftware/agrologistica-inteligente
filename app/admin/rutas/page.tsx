import { createClient } from "@/lib/supabase/server";
import { EncabezadoPagina } from "@/components/ui/EncabezadoPagina";
import { TablaDatos, type ColumnaTabla } from "@/components/ui/TablaDatos";
import { VisorMapaBase, type NodoMapa, type ParadaRutaMapa, type RutaMapa } from "@/components/mapa/VisorMapaBase";
import { BotonCerrarRuta } from "@/components/rutas/BotonCerrarRuta";
import type { Ruta } from "@/lib/types/dominio";

type FilaRuta = Ruta & {
  vehiculo_placa: string;
  centro_nombre: string;
  visitas: number;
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
    renderizar: (r) => r.costo_total.toLocaleString("es-BO", { minimumFractionDigits: 2 }),
  },
  { clave: "estado", encabezado: "Estado", renderizar: (r) => r.estado },
  {
    clave: "visitas",
    encabezado: "Paradas",
    alineacion: "centro",
    renderizar: (r) => r.visitas,
  },
  {
    clave: "acciones",
    encabezado: "Acciones",
    alineacion: "centro",
    renderizar: (r) =>
      r.estado !== "completada" ? <BotonCerrarRuta idRuta={r.id_ruta} /> : "Cerrada",
  },
];

export default async function RutasAdminPage() {
  const supabase = await createClient();

  const [{ data, error }, { data: comunidades }, { data: centros }, { data: distancias }, { data: cargas }] =
    await Promise.all([
      supabase
        .from("ruta")
        .select(
          "id_ruta, fecha, distancia_total_km, costo_total, estado, id_vehiculo, id_centro, vehiculo(placa), centro_acopio(nombre, id_comunidad), visita(id_comunidad, orden)"
        )
        .order("fecha", { ascending: false }),
      supabase.from("comunidad").select("id_comunidad, nombre, latitud, longitud"),
      supabase.from("centro_acopio").select("id_centro, nombre, id_comunidad"),
      supabase.from("distancia").select("id_origen, id_destino, distancia_km"),
      supabase.from("carga").select("id_ruta, cantidad_kg, productor(id_comunidad)").not("id_ruta", "is", null),
    ]);

  const mapaDistancias = new Map<string, number>();
  for (const d of distancias ?? []) {
    mapaDistancias.set(`${d.id_origen}->${d.id_destino}`, Number(d.distancia_km));
  }

  // kg asignados por (id_ruta, id_comunidad)
  const mapaKgRutaComunidad = new Map<string, number>();
  for (const c of cargas ?? []) {
    const prod = Array.isArray(c.productor) ? c.productor[0] : c.productor;
    const idCom = (prod as { id_comunidad?: number } | null)?.id_comunidad;
    if (c.id_ruta && idCom) {
      const clave = `${c.id_ruta}:${idCom}`;
      mapaKgRutaComunidad.set(clave, (mapaKgRutaComunidad.get(clave) ?? 0) + Number(c.cantidad_kg));
    }
  }

  const mapaComunidadPorId = new Map(
    (comunidades ?? []).map((c) => [c.id_comunidad, c])
  );

  // Mantener nodos COMMUNITY y nodos DEPOT como entidades separadas aun si comparten latitud/longitud
  const nodos: NodoMapa[] = [
    ...(centros ?? [])
      .map((ce) => {
        const sede = mapaComunidadPorId.get(ce.id_comunidad);
        if (!sede) return null;
        return {
          id: ce.id_comunidad,
          nombre: ce.nombre,
          tipo: "DEPOT" as const,
          latitud: Number(sede.latitud),
          longitud: Number(sede.longitud),
        };
      })
      .filter((n): n is NonNullable<typeof n> => n !== null),
    ...(comunidades ?? []).map((c) => ({
      id: c.id_comunidad,
      nombre: c.nombre,
      tipo: "COMMUNITY" as const,
      latitud: Number(c.latitud),
      longitud: Number(c.longitud),
    })),
  ];

  const rutasMapa: RutaMapa[] = [];
  const rutas: FilaRuta[] = error
    ? []
    : (data ?? []).map((r) => {
        const visitasRaw = Array.isArray(r.visita) ? r.visita : [];
        const visitasOrdenadas = [...visitasRaw].sort(
          (a: { orden: number }, b: { orden: number }) => a.orden - b.orden
        );
        const centroObj = Array.isArray(r.centro_acopio)
          ? r.centro_acopio[0]
          : r.centro_acopio;
        const idComDepot = (centroObj as { id_comunidad?: number } | null)?.id_comunidad;

        const secuencia = [
          ...(idComDepot ? [idComDepot] : []),
          ...visitasOrdenadas.map((v: { id_comunidad: number }) => v.id_comunidad),
          ...(idComDepot ? [idComDepot] : []),
        ];

        let acumulado = 0;
        let previo = idComDepot ?? 0;
        const paradas: ParadaRutaMapa[] = visitasOrdenadas.map(
          (v: { id_comunidad: number; orden: number }) => {
            const tramo =
              previo === v.id_comunidad
                ? 0
                : (mapaDistancias.get(`${previo}->${v.id_comunidad}`) ?? 0);
            acumulado = Math.round((acumulado + tramo) * 100) / 100;
            previo = v.id_comunidad;
            return {
              orden: v.orden,
              id_comunidad: v.id_comunidad,
              kg: mapaKgRutaComunidad.get(`${r.id_ruta}:${v.id_comunidad}`) ?? 0,
              tramo_km: tramo,
              acumulado_km: acumulado,
            };
          }
        );

        const vehiculoPlaca =
          (Array.isArray(r.vehiculo)
            ? r.vehiculo[0]?.placa
            : (r.vehiculo as { placa: string } | null)?.placa) ?? "—";

        rutasMapa.push({
          id_ruta: r.id_ruta,
          etiqueta: `${vehiculoPlaca} (${r.fecha})`,
          distancia_total_km: Number(r.distancia_total_km),
          secuencia_comunidades: secuencia,
          paradas,
        });

        return {
          id_ruta: r.id_ruta,
          fecha: r.fecha,
          distancia_total_km: Number(r.distancia_total_km),
          costo_total: Number(r.costo_total),
          estado: r.estado,
          id_vehiculo: r.id_vehiculo,
          id_centro: r.id_centro,
          vehiculo_placa: vehiculoPlaca,
          centro_nombre: (centroObj as { nombre?: string } | null)?.nombre ?? "—",
          visitas: visitasRaw.length,
        };
      });

  const costoTotal = rutas.reduce((acc, r) => acc + r.costo_total, 0);

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Rutas planificadas"
        descripcion={`Historial de rutas generadas por el solver CVRP. Costo acumulado: Bs ${costoTotal.toLocaleString("es-BO", { minimumFractionDigits: 2 })}`}
      />

      <VisorMapaBase nodos={nodos} rutas={rutasMapa} />

      <TablaDatos
        columnas={COLUMNAS}
        datos={rutas}
        claveFila={(r) => r.id_ruta}
        tituloVacio="Sin rutas generadas"
        mensajeVacio="Las rutas las genera el productor desde su panel de optimización; aquí se supervisan."
      />
    </div>
  );
}
