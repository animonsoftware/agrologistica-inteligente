"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { separarNodosCoincidentes } from "@/lib/geo/coordenadas";
import type { NodoMapa, RutaMapa } from "@/components/mapa/VisorMapaBase";

interface MapaLeafletClienteProps {
  nodos: NodoMapa[];
  rutas: RutaMapa[];
}

const COLORES_RUTA = ["#132a1e", "#7c3f1d", "#2563eb", "#9333ea", "#b45309"];

function crearIconoNumerado(texto: string, esDepot: boolean): L.DivIcon {
  const bg = esDepot ? "#132A1E" : "#7C3F1D";
  const border = esDepot ? "#C68B59" : "#FFFFFF";
  return L.divIcon({
    className: "agro-marker-custom",
    html: `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9999px;background:${bg};color:#ffffff;font-weight:700;font-size:12px;border:2px solid ${border};box-shadow:0 2px 6px rgba(0,0,0,0.35);">${texto}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
  });
}

export function MapaLeafletCliente({ nodos, rutas }: MapaLeafletClienteProps) {
  const contenedorRef = useRef<HTMLDivElement | null>(null);
  const mapaRef = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!contenedorRef.current) return;

    if (mapaRef.current) {
      mapaRef.current.remove();
      mapaRef.current = null;
    }

    const nodosSeparados = separarNodosCoincidentes(nodos);
    const centroInicial: [number, number] =
      nodosSeparados.length > 0
        ? [nodosSeparados[0].latVisual, nodosSeparados[0].lngVisual]
        : [-11.006, -66.063];

    const mapa = L.map(contenedorRef.current, {
      center: centroInicial,
      zoom: 11,
      scrollWheelZoom: false,
    });
    mapaRef.current = mapa;

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors · Datos viales: openrouteservice.org / BD local',
      maxZoom: 18,
    }).addTo(mapa);

    const bounds = L.latLngBounds([]);
    const mapaPorTipoYId = new Map<string, (typeof nodosSeparados)[number]>();
    for (const n of nodosSeparados) {
      mapaPorTipoYId.set(`${n.tipo}:${n.id}`, n);
    }

    // Índice de orden por comunidad si aparece en la primera ruta activa para numerar paradas
    const ordenPorComunidad = new Map<number, { orden: number; kg?: number; tramoKm?: number; acumuladoKm?: number }>();
    for (const ruta of rutas) {
      ruta.paradas?.forEach((p) => {
        if (!ordenPorComunidad.has(p.id_comunidad)) {
          ordenPorComunidad.set(p.id_comunidad, {
            orden: p.orden,
            kg: p.kg,
            tramoKm: p.tramo_km,
            acumuladoKm: p.acumulado_km,
          });
        }
      });
    }

    // Dibujar marcadores separados DEPOT vs COMMUNITY
    for (const nodo of nodosSeparados) {
      const esDepot = nodo.tipo === "DEPOT";
      const infoParada = !esDepot ? ordenPorComunidad.get(nodo.id) : undefined;
      const etiquetaIcono = esDepot ? "D" : infoParada ? String(infoParada.orden) : "C";

      const marcador = L.marker([nodo.latVisual, nodo.lngVisual], {
        icon: crearIconoNumerado(etiquetaIcono, esDepot),
      }).addTo(mapa);

      const detalleParada = infoParada
        ? `<br/><strong>Parada #${infoParada.orden}</strong>` +
          (typeof infoParada.kg === "number" ? `<br/>Carga: ${infoParada.kg.toLocaleString("es-BO")} kg` : "") +
          (typeof infoParada.tramoKm === "number" ? `<br/>Tramo anterior: ${infoParada.tramoKm.toFixed(2)} km` : "") +
          (typeof infoParada.acumuladoKm === "number" ? `<br/>Acumulado: ${infoParada.acumuladoKm.toFixed(2)} km` : "")
        : "";

      marcador.bindPopup(
        `<div style="font-size:12px;line-height:1.4;">
          <strong>${esDepot ? "[DEPOT]" : "[COMUNIDAD]"} ${nodo.nombre}</strong>
          <br/>Coord: ${nodo.latitud.toFixed(5)}, ${nodo.longitud.toFixed(5)}
          ${nodo.desplazado ? "<br/><em>Marcador separado visualmente (misma ubicación base)</em>" : ""}
          ${detalleParada}
        </div>`
      );
      bounds.extend([nodo.latVisual, nodo.lngVisual]);
    }

    // Dibujar rutas exactamente DEPOT -> C1 -> C2 -> ... -> DEPOT
    rutas.forEach((ruta, idx) => {
      const color = COLORES_RUTA[idx % COLORES_RUTA.length];
      let puntosLinea: Array<[number, number]> = [];

      if (ruta.geometria_latlng && ruta.geometria_latlng.length >= 2) {
        puntosLinea = ruta.geometria_latlng;
      } else {
        const seq = ruta.secuencia_comunidades;
        puntosLinea = seq
          .map((idCom, i) => {
            const esExtremoDepot = i === 0 || i === seq.length - 1;
            const nodo =
              (esExtremoDepot ? mapaPorTipoYId.get(`DEPOT:${idCom}`) : undefined) ??
              mapaPorTipoYId.get(`COMMUNITY:${idCom}`) ??
              mapaPorTipoYId.get(`DEPOT:${idCom}`);
            return nodo ? ([nodo.latVisual, nodo.lngVisual] as [number, number]) : null;
          })
          .filter((p): p is [number, number] => p !== null);
      }

      if (puntosLinea.length >= 2) {
        const poli = L.polyline(puntosLinea, {
          color,
          weight: 3.5,
          opacity: 0.9,
          dashArray: ruta.geometria_latlng?.length ? undefined : "6 4",
        }).addTo(mapa);

        poli.bindPopup(
          `<div style="font-size:12px;">
            <strong>${ruta.etiqueta}</strong><br/>
            Distancia total: ${ruta.distancia_total_km.toFixed(2)} km<br/>
            Fuente: ${ruta.geometria_latlng?.length ? "Geometría vial ORS" : "Secuencia de visitas (distancia BD)"}
          </div>`
        );
        puntosLinea.forEach((pt) => bounds.extend(pt));
      }
    });

    if (bounds.isValid()) {
      mapa.fitBounds(bounds, { padding: [32, 32], maxZoom: 14 });
    }

    return () => {
      mapa.remove();
      mapaRef.current = null;
    };
  }, [nodos, rutas]);

  return (
    <div
      ref={contenedorRef}
      role="region"
      aria-label="Mapa interactivo Leaflet de rutas de recolección"
      className="h-[360px] w-full rounded-lg border border-forest/15 sm:h-[420px]"
    />
  );
}
