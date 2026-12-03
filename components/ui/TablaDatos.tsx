import type { ReactNode } from "react";
import { EstadoVacio } from "@/components/ui/EstadoVacio";
import { EstadoCarga } from "@/components/ui/EstadoCarga";

export interface ColumnaTabla<T> {
  clave: string;
  encabezado: string;
  alineacion?: "izquierda" | "derecha" | "centro";
  destacada?: boolean;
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
    <div className="min-w-0">
      <div className="grid gap-3 sm:hidden">
        {datos.map((fila) => (
          <article
            key={claveFila(fila)}
            className="min-w-0 rounded-xl border border-forest/15 bg-white p-4 shadow-sm"
          >
            <dl className="space-y-2 text-sm">
              {columnas.map((col) => (
                <div
                  key={col.clave}
                  className={`flex min-w-0 items-start justify-between gap-3 ${
                    col.destacada
                      ? "rounded-lg bg-leaf/10 px-2 py-1.5"
                      : ""
                  }`}
                >
                  <dt className="min-w-0 text-xs font-medium text-forest/65">
                    {col.encabezado}
                  </dt>
                  <dd
                    className={`min-w-0 break-words text-right font-medium text-forest-dark ${
                      col.destacada ? "text-base font-semibold" : ""
                    }`}
                  >
                    {col.renderizar(fila)}
                  </dd>
                </div>
              ))}
            </dl>
          </article>
        ))}
      </div>

      <div className="hidden max-w-full overflow-x-auto rounded-xl border border-forest/15 bg-white shadow-sm sm:block">
        <table className="min-w-full divide-y divide-forest/10 text-left text-sm">
          <thead className="bg-forest/5 text-xs font-semibold uppercase tracking-wide text-forest-dark">
            <tr>
              {columnas.map((col) => (
                <th
                  key={col.clave}
                  scope="col"
                  className={`whitespace-nowrap px-4 py-3 ${
                    col.alineacion === "derecha"
                      ? "text-right"
                      : col.alineacion === "centro"
                        ? "text-center"
                        : "text-left"
                  } ${col.destacada ? "bg-leaf/10 text-forest-dark" : ""}`}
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
                    className={`px-4 py-3 align-top text-forest-dark ${
                      col.alineacion === "derecha"
                        ? "text-right"
                        : col.alineacion === "centro"
                          ? "text-center"
                          : "text-left"
                    } ${col.destacada ? "bg-leaf/5" : ""}`}
                  >
                    {col.renderizar(fila)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
