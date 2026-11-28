"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileSpreadsheet, Globe, Loader2 } from "lucide-react";
import { AlertaEstado } from "@/components/ui/AlertaEstado";

export function PanelSincronizacionDistancias() {
  const router = useRouter();
  const [cargando, setCargando] = useState(false);
  const [mostrarCsv, setMostrarCsv] = useState(false);
  const [csvTexto, setCsvTexto] = useState(
    "id_origen,id_destino,distancia_km,tiempo_min\n"
  );
  const [mensaje, setMensaje] = useState<{
    tipo: "exito" | "error" | "advertencia";
    titulo: string;
    texto: string;
  } | null>(null);

  async function sincronizarORS() {
    setCargando(true);
    setMensaje(null);
    try {
      const res = await fetch("/api/distancias/sincronizar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modo: "ors" }),
      });
      const json: unknown = await res.json();
      const data = json as {
        ok?: boolean;
        error?: string;
        arcos?: unknown[];
        sin_cobertura?: unknown[];
        requiere_fallback?: boolean;
      };

      if (!res.ok || !data.ok) {
        setMensaje({
          tipo: "advertencia",
          titulo: "OpenRouteService requiere fallback",
          texto:
            data.error ??
            "No fue posible calcular todos los arcos viales. Usa carga CSV o registro manual.",
        });
        setMostrarCsv(true);
        return;
      }

      const sinCob = data.sin_cobertura?.length ?? 0;
      setMensaje({
        tipo: sinCob > 0 ? "advertencia" : "exito",
        titulo: "Matriz vial actualizada (openrouteservice)",
        texto: `Se guardaron ${data.arcos?.length ?? 0} arcos dirigidos.${
          sinCob > 0
            ? ` ${sinCob} pares quedaron sin cobertura rural; complétalos vía CSV o manual.`
            : ""
        }`,
      });
      if (sinCob > 0) setMostrarCsv(true);
      router.refresh();
    } catch {
      setMensaje({
        tipo: "error",
        titulo: "Error de conexión",
        texto: "No se pudo contactar al servidor. Utiliza el fallback CSV o manual.",
      });
      setMostrarCsv(true);
    } finally {
      setCargando(false);
    }
  }

  async function importarCsv() {
    setCargando(true);
    setMensaje(null);
    try {
      const res = await fetch("/api/distancias/sincronizar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modo: "csv", csv: csvTexto }),
      });
      const json: unknown = await res.json();
      const data = json as { ok?: boolean; error?: string; detalles?: string[]; guardados?: number };

      if (!res.ok || !data.ok) {
        setMensaje({
          tipo: "error",
          titulo: "Error en formato CSV",
          texto: data.detalles?.join(" ") || data.error || "Revisa las líneas ingresadas.",
        });
        return;
      }

      setMensaje({
        tipo: "exito",
        titulo: "Fallback CSV aplicado",
        texto: `Se registraron ${data.guardados ?? 0} arcos con fuente 'csv'.`,
      });
      router.refresh();
    } catch {
      setMensaje({
        tipo: "error",
        titulo: "Error al importar CSV",
        texto: "No se pudo completar la importación.",
      });
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-forest/15 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-forest-dark">
            Cálculo de matriz vial dirigida
          </h3>
          <p className="text-xs text-forest/70">
            Consulta OpenRouteService en servidor o usa carga CSV si hay baja cobertura rural o límite de API.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={sincronizarORS}
            disabled={cargando}
            className="inline-flex items-center gap-1.5 rounded-lg bg-forest-dark px-3.5 py-2 text-xs font-semibold text-white hover:bg-forest disabled:opacity-50"
          >
            {cargando ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Consultar OpenRouteService</span>
          </button>
          <button
            type="button"
            onClick={() => setMostrarCsv((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-castana/30 bg-cream px-3.5 py-2 text-xs font-semibold text-castana hover:bg-castana/10"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{mostrarCsv ? "Ocultar fallback CSV" : "Modo fallback CSV"}</span>
          </button>
        </div>
      </div>

      {mensaje ? (
        <AlertaEstado tipo={mensaje.tipo} titulo={mensaje.titulo} mensaje={mensaje.texto} />
      ) : null}

      {mostrarCsv ? (
        <div className="space-y-2 border-t border-forest/10 pt-3">
          <label htmlFor="csv-distancias" className="block text-xs font-medium text-forest-dark">
            Formato: <code>id_origen,id_destino,distancia_km,tiempo_min</code>
          </label>
          <textarea
            id="csv-distancias"
            rows={4}
            value={csvTexto}
            onChange={(e) => setCsvTexto(e.target.value)}
            className="w-full rounded-lg border border-forest/20 bg-white p-2.5 font-mono text-xs text-forest-dark focus:outline-2 focus:outline-leaf"
          />
          <div className="flex justify-end">
            <button
              type="button"
              onClick={importarCsv}
              disabled={cargando}
              className="rounded-lg bg-castana px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              Importar arcos CSV
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
