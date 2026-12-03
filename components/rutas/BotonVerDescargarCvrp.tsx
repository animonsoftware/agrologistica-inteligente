"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

interface Props {
  idRuta: number;
}

export function BotonVerDescargarCvrp({ idRuta }: Props) {
  const [abierto, setAbierto] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [contenido, setContenido] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cerrarRef = useRef<HTMLButtonElement>(null);

  const urlReporte = `/api/mis-rutas/${idRuta}/cvrp?formato=txt`;

  async function abrir() {
    setAbierto(true);
    setError(null);
    setContenido(null);
    setCargando(true);
    try {
      const respuesta = await fetch(urlReporte, { cache: "no-store" });
      if (!respuesta.ok) {
        const datos = (await respuesta.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(datos?.error ?? "No se pudo cargar el reporte CVRP.");
      }
      const texto = await respuesta.text();
      setContenido(texto.replace(/^\uFEFF/, ""));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo cargar el reporte CVRP."
      );
    } finally {
      setCargando(false);
    }
  }

  function cerrar() {
    setAbierto(false);
  }

  useEffect(() => {
    if (!abierto) return;

    const alPresionarTecla = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAbierto(false);
    };
    document.addEventListener("keydown", alPresionarTecla);

    const overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    cerrarRef.current?.focus();

    return () => {
      document.removeEventListener("keydown", alPresionarTecla);
      document.body.style.overflow = overflowPrevio;
    };
  }, [abierto]);

  return (
    <>
      <button
        type="button"
        onClick={abrir}
        className="rounded-md border border-forest/25 bg-white px-2.5 py-1 text-xs font-medium text-forest-dark hover:bg-forest/5"
      >
        Ver / Descargar CVRP
      </button>

      {abierto
        ? createPortal(
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-forest-dark/60 p-4"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) cerrar();
              }}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby={`titulo-cvrp-${idRuta}`}
                className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-forest/15 bg-white shadow-xl"
              >
                <header className="flex items-start justify-between gap-4 border-b border-forest/10 px-6 py-4">
                  <div className="min-w-0">
                    <h2
                      id={`titulo-cvrp-${idRuta}`}
                      className="text-lg font-bold text-forest-dark"
                    >
                      Reporte CVRP — Ruta #{idRuta}
                    </h2>
                    <p className="mt-0.5 text-xs text-forest/70">
                      Vista previa del documento que se descargará en formato TXT.
                    </p>
                  </div>
                  <button
                    ref={cerrarRef}
                    type="button"
                    onClick={cerrar}
                    aria-label="Cerrar vista previa"
                    className="rounded-lg border border-forest/20 p-1.5 text-forest-dark hover:bg-forest/5"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </header>

                <div className="flex-1 overflow-auto bg-cream/40 px-6 py-4">
                  {cargando ? (
                    <p className="py-10 text-center text-sm text-forest/70">
                      Cargando reporte…
                    </p>
                  ) : error ? (
                    <p
                      role="alert"
                      className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                    >
                      {error}
                    </p>
                  ) : (
                    <pre className="whitespace-pre font-mono text-[11px] leading-relaxed text-forest-dark">
                      {contenido}
                    </pre>
                  )}
                </div>

                <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-forest/10 px-6 py-4">
                  <button
                    type="button"
                    onClick={cerrar}
                    className="rounded-md border border-forest/25 bg-white px-3 py-1.5 text-sm font-medium text-forest-dark hover:bg-forest/5"
                  >
                    Cerrar
                  </button>
                  <a
                    href={urlReporte}
                    download={`cvrp-ruta-${idRuta}.txt`}
                    className={`rounded-md bg-forest px-3 py-1.5 text-sm font-semibold text-white hover:bg-forest-dark ${
                      cargando ? "pointer-events-none opacity-50" : ""
                    }`}
                  >
                    Descargar TXT
                  </a>
                </footer>
              </div>
            </div>,
            document.body
          )
        : null}
    </>
  );
}
