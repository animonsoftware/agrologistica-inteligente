import { createClient } from "@/lib/supabase/server";
import { EncabezadoPagina } from "@/components/ui/EncabezadoPagina";
import { AlertaEstado } from "@/components/ui/AlertaEstado";
import { ModuloDistancias } from "@/components/modulos/ModuloDistancias";
import { PanelSincronizacionDistancias } from "@/components/geo/PanelSincronizacionDistancias";

export default async function DistanciasPage() {
  const supabase = await createClient();
  const [{ data: distanciasRaw, error }, { data: comunidades }] = await Promise.all([
    supabase
      .from("distancia")
      .select(
        "id_distancia, id_origen, id_destino, distancia_km, tiempo_min, fuente, actualizado_en, origen:comunidad!distancia_id_origen_fkey(nombre), destino:comunidad!distancia_id_destino_fkey(nombre)"
      )
      .order("id_origen"),
    supabase.from("comunidad").select("id_comunidad, nombre").order("nombre"),
  ]);

  const mapaNames = new Map<number, string>(
    (comunidades ?? []).map((c) => [c.id_comunidad, c.nombre])
  );

  const registros = error
    ? []
    : (distanciasRaw ?? []).map((d) => ({
        id_distancia: d.id_distancia,
        id_origen: d.id_origen,
        id_destino: d.id_destino,
        distancia_km: Number(d.distancia_km),
        tiempo_min: d.tiempo_min ?? null,
        fuente: d.fuente ?? "manual",
        actualizado_en: d.actualizado_en ?? "",
        nombre_origen:
          (Array.isArray(d.origen) ? d.origen[0]?.nombre : (d.origen as { nombre: string } | null)?.nombre) ??
          mapaNames.get(d.id_origen) ??
          String(d.id_origen),
        nombre_destino:
          (Array.isArray(d.destino) ? d.destino[0]?.nombre : (d.destino as { nombre: string } | null)?.nombre) ??
          mapaNames.get(d.id_destino) ??
          String(d.id_destino),
      }));

  const opcionesComunidades = (comunidades ?? []).map((c) => ({
    valor: c.id_comunidad,
    etiqueta: c.nombre,
  }));

  const totalComunidades = (comunidades ?? []).length;
  const paresNecesarios = totalComunidades > 1 ? totalComunidades * (totalComunidades - 1) : 0;
  const completitud =
    paresNecesarios > 0 ? Math.min(100, Math.round((registros.length / paresNecesarios) * 100)) : 0;

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Matriz de distancias viales"
        descripcion="Arcos dirigidos reales entre comunidades con fuente, fecha y dirección. Nunca se sustituyen por distancia en línea recta."
      />
      {error ? (
        <AlertaEstado tipo="error" titulo="Error al cargar distancias" mensaje="No se pudo consultar public.distancia." />
      ) : null}

      <PanelSincronizacionDistancias />

      <div className="rounded-xl border border-forest/15 bg-white p-4 text-sm text-forest-dark shadow-sm">
        Arcos dirigidos registrados: <strong>{registros.length}</strong> de{" "}
        <strong>{paresNecesarios}</strong> posibles ({completitud}% completo).
      </div>

      <ModuloDistancias registros={registros} comunidades={opcionesComunidades} />
    </div>
  );
}
