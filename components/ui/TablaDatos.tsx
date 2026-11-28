import type { ReactNode } from "react";
import { EstadoVacio } from "@/components/ui/EstadoVacio";
import { EstadoCarga } from "@/components/ui/EstadoCarga";

export interface ColumnaTabla<T> {
  clave: string;
  encabezado: string;
  alineacion?: "izquierda" | "derecha" | "centro";
  renderizar: (fila: T) => ReactNode;
}

interface TablaDatosProps<T> {
  columnas: ColumnaTabla<T>[];
  datos: T[];
  claveFila: (fila: T) => string | number;
  tituloVacio?: string;
  mensajeVacio?: string;
  cargando?: boolean;
}

export function TablaDatos<T>({
  columnas,
  datos,
  claveFila,
  tituloVacio = "Sin registros disponibles",
  mensajeVacio = "No existen registros para mostrar en este momento.",
  cargando = false,
}: TablaDatosProps<T>) {
  if (cargando) {
    return <EstadoCarga />;
  }

  if (datos.length === 0) {
    return <EstadoVacio titulo={tituloVacio} mensaje={mensajeVacio} />;
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-forest/15 bg-white shadow-sm">
      <table className="min-w-full divide-y divide-forest/10 text-left text-sm">
        <thead className="bg-forest/5 text-xs font-semibold uppercase tracking-wide text-forest-dark">
          <tr>
            {columnas.map((col) => (
              <th
                key={col.clave}
                scope="col"
                className={`px-4 py-3 ${
                  col.alineacion === "derecha"
                    ? "text-right"
                    : col.alineacion === "centro"
                      ? "text-center"
                      : "text-left"
                }`}
              >
                {col.encabezado}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-forest/10 bg-white">
          {datos.map((fila) => (
            <tr key={claveFila(fila)} className="hover:bg-cream/60">
              {columnas.map((col) => (
                <td
                  key={col.clave}
                  className={`whitespace-nowrap px-4 py-3 text-forest-dark ${
                    col.alineacion === "derecha"
                      ? "text-right"
                      : col.alineacion === "centro"
                        ? "text-center"
                        : "text-left"
                  }`}
                >
                  {col.renderizar(fila)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
