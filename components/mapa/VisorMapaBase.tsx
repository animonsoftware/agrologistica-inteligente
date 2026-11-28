"use client";

import dynamic from "next/dynamic";
import { Map as MapIcon } from "lucide-react";
import { EstadoVacio } from "@/components/ui/EstadoVacio";
import { EstadoCarga } from "@/components/ui/EstadoCarga";

export interface NodoMapa {
  id: number;
  nombre: string;
  tipo: "DEPOT" | "COMMUNITY";
  latitud: number;
  longitud: number;
}

export interface ParadaRutaMapa {
  orden: number;
  id_comunidad: number;
  kg?: number;
  tramo_km?: number;
  acumulado_km?: number;
}

export interface RutaMapa {
  id_ruta: number;
  etiqueta: string;
  distancia_total_km: number;
  secuencia_comunidades: number[];
  paradas?: ParadaRutaMapa[];
  geometria_latlng?: Array<[number, number]>;
}

interface VisorMapaBaseProps {
  nodos?: NodoMapa[];
  rutas?: RutaMapa[];
  totalNodos?: number;
  totalRutas?: number;
}

const MapaLeafletDinamico = dynamic(
  () => import("@/components/mapa/MapaLeafletCliente").then((m) => m.MapaLeafletCliente),
  {
    ssr: false,
    loading: () => <EstadoCarga mensaje="Cargando visor geográfico Leaflet..." />,
  }
);

export function VisorMapaBase({
  nodos = [],
  rutas = [],
  totalNodos,
  totalRutas,
}: VisorMapaBaseProps) {
  const countNodos = totalNodos ?? nodos.length;
  const countRutas = totalRutas ?? rutas.length;

  return (
    <section
      aria-label="Visualización geográfica de rutas"
      className="rounded-xl border border-forest/15 bg-white p-5 shadow-sm"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-forest-dark">
            Mapa vial de nodos y recorridos (Leaflet)
          </h2>
          <p className="text-xs text-forest/75">
            Nodos registrados: {countNodos} · Rutas activas: {countRutas}
          </p>
        </div>
        <span className="rounded-full bg-forest/10 px-2.5 py-1 text-xs font-medium text-forest-dark">
          Fuente vial: tabla distancia / OpenRouteService
        </span>
      </div>

      {nodos.length === 0 ? (
        <EstadoVacio
          icono={<MapIcon className="h-6 w-6" />}
          titulo="Visor geográfico sin datos cargados"
          mensaje="Cuando existan comunidades o rutas registradas en la base de datos, se representarán aquí los nodos DEPOT, COMMUNITY y sus secuencias de visita."
        />
      ) : (
        <div className="space-y-3">
          <MapaLeafletDinamico nodos={nodos} rutas={rutas} />

          <div className="flex flex-wrap items-center gap-4 text-xs text-forest/80">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-forest-dark text-[10px] font-bold text-white">
                D
              </span>
              Centro de acopio (DEPOT)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-castana text-[10px] font-bold text-white">
                1
              </span>
              Comunidad productora (COMMUNITY, orden de visita)
            </span>
            <span className="text-forest/65">
              Atribución: © OpenStreetMap contributors · Datos viales: openrouteservice.org / tabla distancia.
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
