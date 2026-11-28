import { createClient } from "@/lib/supabase/server";
import { EncabezadoPagina } from "@/components/ui/EncabezadoPagina";
import { AlertaEstado } from "@/components/ui/AlertaEstado";
import { ModuloCostos, type ConfigCostosFila } from "@/components/modulos/ModuloCostos";

export default async function CostosPage() {
  const supabase = await createClient();
  const [{ data, error }, { data: vehiculos }] = await Promise.all([
    supabase
      .from("configuracion_costos")
      .select(
        "id_config, nombre, precio_diesel_litro, precio_gasolina_litro, precio_gnv_m3, mantenimiento_base_km, costo_chofer_recorrido, costo_ayudante_recorrido, cantidad_ayudantes, activa"
      )
      .order("activa", { ascending: false }),
    supabase
      .from("vehiculo")
      .select("placa, tipo_combustible, consumo_litros_100km")
      .eq("activo", true)
      .order("placa"),
  ]);

  const registros: ConfigCostosFila[] = error
    ? []
    : (data ?? []).map((c) => ({
        id_config: c.id_config,
        nombre: c.nombre,
        precio_diesel_litro: Number(c.precio_diesel_litro),
        precio_gasolina_litro: Number(c.precio_gasolina_litro),
        precio_gnv_m3: Number(c.precio_gnv_m3),
        mantenimiento_base_km: Number(c.mantenimiento_base_km),
        costo_chofer_recorrido: Number(c.costo_chofer_recorrido),
        costo_ayudante_recorrido: Number(c.costo_ayudante_recorrido),
        cantidad_ayudantes: Number(c.cantidad_ayudantes ?? 1),
        activa: Boolean(c.activa),
      }));

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Configuración de costos"
        descripcion="Parámetros económicos en Bolivianos (Bs): combustible (Bs/litro), consumo (L/100km), mantenimiento (Bs/km), chofer (Bs/viaje), ayudante (Bs/viaje) y cantidad de ayudantes."
      />

      {error ? (
        <AlertaEstado
          tipo="error"
          titulo="Error al cargar configuracion_costos"
          mensaje="Verifica que ejecutaste las migraciones 07 y 10 en Supabase."
        />
      ) : null}

      <section
        aria-label="Consumo de combustible por vehículo"
        className="rounded-xl border border-forest/15 bg-white p-4 text-sm text-forest-dark shadow-sm"
      >
        <p className="font-semibold">Consumo declarado de flota activa (L/100km)</p>
        {(vehiculos ?? []).length === 0 ? (
          <p className="mt-1 text-xs text-forest/70">
            No hay vehículos activos registrados para mostrar su consumo L/100km.
          </p>
        ) : (
          <ul className="mt-2 flex flex-wrap gap-2">
            {(vehiculos ?? []).map((v) => (
              <li
                key={v.placa}
                className="rounded-lg border border-forest/15 bg-cream/60 px-3 py-1.5 text-xs"
              >
                <strong>{v.placa}</strong> ({v.tipo_combustible}):{" "}
                {Number(v.consumo_litros_100km).toFixed(2)} L/100km
              </li>
            ))}
          </ul>
        )}
      </section>

      <ModuloCostos registros={registros} />
    </div>
  );
}
