import { createClient } from "@/lib/supabase/server";
import { EncabezadoPagina } from "@/components/ui/EncabezadoPagina";
import { TarjetaEstadistica } from "@/components/ui/TarjetaEstadistica";
import { TablaDatos, type ColumnaTabla } from "@/components/ui/TablaDatos";
import { AlertaEstado } from "@/components/ui/AlertaEstado";
import { BarChart3, Package, Route, Truck } from "lucide-react";

type FilaComunidadReporte = {
  nombre: string;
  total_kg: number;
  cantidad_cargas: number;
};

type FilaCostoVehiculo = {
  placa: string;
  rutas: number;
  km_total: number;
  costo_total: number;
};

const COLUMNAS_COMUNIDAD: ColumnaTabla<FilaComunidadReporte>[] = [
  { clave: "nombre", encabezado: "Comunidad", renderizar: (r) => r.nombre },
  {
    clave: "cargas",
    encabezado: "Cargas",
    alineacion: "derecha",
    renderizar: (r) => r.cantidad_cargas,
  },
  {
    clave: "kg",
    encabezado: "Total (kg)",
    alineacion: "derecha",
    renderizar: (r) => r.total_kg.toLocaleString("es-BO"),
  },
];

const COLUMNAS_VEHICULO: ColumnaTabla<FilaCostoVehiculo>[] = [
  { clave: "placa", encabezado: "Vehículo", renderizar: (r) => r.placa },
  { clave: "rutas", encabezado: "Rutas", alineacion: "derecha", renderizar: (r) => r.rutas },
  {
    clave: "km",
    encabezado: "km total",
    alineacion: "derecha",
    renderizar: (r) => r.km_total.toFixed(1),
  },
  {
    clave: "costo",
    encabezado: "Costo (Bs)",
    alineacion: "derecha",
    renderizar: (r) => r.costo_total.toLocaleString("es-BO", { minimumFractionDigits: 2 }),
  },
];

export default async function ReportesPage() {
  const supabase = await createClient();

  const [cargasRes, rutasRes] = await Promise.all([
    supabase.from("carga").select("cantidad_kg, estado, id_productor, productor(id_comunidad, comunidad(nombre))"),
    supabase.from("ruta").select("distancia_total_km, costo_total, id_vehiculo, vehiculo(placa)"),
  ]);

  const erroresConsulta = [
    cargasRes.error ? `Cargas: ${cargasRes.error.message}` : null,
    rutasRes.error ? `Rutas: ${rutasRes.error.message}` : null,
  ].filter((e): e is string => Boolean(e));

  const cargas = cargasRes.data;
  const rutas = rutasRes.data;

  const totalKgPendientes = (cargas ?? [])
    .filter((c) => c.estado === "pendiente")
    .reduce((s, c) => s + Number(c.cantidad_kg), 0);
  const totalRutas = (rutas ?? []).length;
  const costoTotal = (rutas ?? []).reduce((s, r) => s + Number(r.costo_total), 0);
  const kmTotal = (rutas ?? []).reduce((s, r) => s + Number(r.distancia_total_km), 0);

  // Cargas por comunidad
  const mapaComunidad = new Map<string, FilaComunidadReporte>();
  for (const c of cargas ?? []) {
    const prod = Array.isArray(c.productor) ? c.productor[0] : c.productor;
    const com = prod ? (Array.isArray(prod.comunidad) ? prod.comunidad[0] : prod.comunidad) : null;
    const nombre: string = (com as { nombre: string } | null)?.nombre ?? "Sin comunidad";
    const actual = mapaComunidad.get(nombre) ?? { nombre, total_kg: 0, cantidad_cargas: 0 };
    actual.total_kg += Number(c.cantidad_kg);
    actual.cantidad_cargas += 1;
    mapaComunidad.set(nombre, actual);
  }
  const reporteComunidades = Array.from(mapaComunidad.values()).sort((a, b) => b.total_kg - a.total_kg);

  // Costos por vehículo
  const mapaVehiculo = new Map<string, FilaCostoVehiculo>();
  for (const r of rutas ?? []) {
    const veh = Array.isArray(r.vehiculo) ? r.vehiculo[0] : r.vehiculo;
    const placa: string = (veh as { placa: string } | null)?.placa ?? "—";
    const actual = mapaVehiculo.get(placa) ?? { placa, rutas: 0, km_total: 0, costo_total: 0 };
    actual.rutas += 1;
    actual.km_total += Number(r.distancia_total_km);
    actual.costo_total += Number(r.costo_total);
    mapaVehiculo.set(placa, actual);
  }
  const reporteVehiculos = Array.from(mapaVehiculo.values()).sort((a, b) => b.costo_total - a.costo_total);

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Reportes operativos"
        descripcion="Resumen de cargas, rutas y costos por comunidad y vehículo."
      />

      {erroresConsulta.length > 0 ? (
        <AlertaEstado
          tipo="error"
          titulo="Error al cargar reportes"
          mensaje={erroresConsulta.join(" ")}
        />
      ) : null}

      <section aria-label="Indicadores globales" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <TarjetaEstadistica
          titulo="Kg pendientes"
          valor={totalKgPendientes}
          unidad="kg"
          descripcion="Suma en cargas pendientes"
          icono={<Package className="h-5 w-5" />}
        />
        <TarjetaEstadistica
          titulo="Rutas generadas"
          valor={totalRutas}
          descripcion="Rutas registradas en el sistema"
          icono={<Route className="h-5 w-5" />}
        />
        <TarjetaEstadistica
          titulo="Km recorridos"
          valor={kmTotal}
          unidad="km"
          descripcion="Suma de distancias viales"
          icono={<Truck className="h-5 w-5" />}
        />
        <TarjetaEstadistica
          titulo="Costo total"
          valor={costoTotal}
          unidad="Bs"
          descripcion="Suma de costos de rutas"
          icono={<BarChart3 className="h-5 w-5" />}
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-forest-dark">Cargas por comunidad</h2>
          <TablaDatos
            columnas={COLUMNAS_COMUNIDAD}
            datos={reporteComunidades}
            claveFila={(r) => r.nombre}
            tituloVacio="Sin datos de cargas"
            mensajeVacio="No hay cargas registradas para mostrar."
          />
        </div>
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-forest-dark">Costos por vehículo</h2>
          <TablaDatos
            columnas={COLUMNAS_VEHICULO}
            datos={reporteVehiculos}
            claveFila={(r) => r.placa}
            tituloVacio="Sin rutas generadas"
            mensajeVacio="No hay rutas para calcular costos."
          />
        </div>
      </div>
    </div>
  );
}
