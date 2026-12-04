"use client";

import { useMemo, useState, useTransition, type ReactNode } from "react";
import { Eye, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import type { EstadoAccion } from "@/lib/actions/comunidades";
import { AlertaEstado } from "@/components/ui/AlertaEstado";
import { EstadoVacio } from "@/components/ui/EstadoVacio";

export interface OpcionCampo {
  valor: string | number;
  etiqueta: string;
}

export interface DefinicionCampo<T> {
  clave: string;
  etiqueta: string;
  tipo: "text" | "number" | "date" | "select" | "tel";
  requerido?: boolean;
  step?: string;
  min?: string;
  max?: string;
  placeholder?: string;
  opciones?: OpcionCampo[];
  obtenerValorInicial?: (item: T) => string | number;
}

export interface ColumnaModulo<T> {
  clave: string;
  encabezado: string;
  alineacion?: "izquierda" | "derecha" | "centro";
  renderizar: (item: T) => ReactNode;
}

interface GestorCatalogoProps<T> {
  tituloEntidad: string;
  registros: T[];
  columnas: ColumnaModulo<T>[];
  campos: DefinicionCampo<T>[];
  obtenerId: (item: T) => number;
  obtenerTitulo: (item: T) => string;
  obtenerTextoBusqueda: (item: T) => string;
  obtenerActivo?: (item: T) => boolean;
  filtroExtraEtiqueta?: string;
  filtroExtraOpciones?: OpcionCampo[];
  obtenerValorFiltroExtra?: (item: T) => string;
  puedeCrear?: boolean;
  puedeEditar?: (item: T) => boolean;
  puedeEliminar?: (item: T) => boolean;
  mensajeConfirmarEliminar?: (item: T) => string;
  accionCrear: (estado: EstadoAccion, datos: FormData) => Promise<EstadoAccion>;
  accionEditar: (
    id: number,
    estado: EstadoAccion,
    datos: FormData
  ) => Promise<EstadoAccion>;
  accionEliminar: (id: number) => Promise<EstadoAccion>;
}

export function GestorCatalogo<T>({
  tituloEntidad,
  registros,
  columnas,
  campos,
  obtenerId,
  obtenerTitulo,
  obtenerTextoBusqueda,
  obtenerActivo,
  filtroExtraEtiqueta,
  filtroExtraOpciones,
  obtenerValorFiltroExtra,
  puedeCrear = true,
  puedeEditar,
  puedeEliminar,
  mensajeConfirmarEliminar,
  accionCrear,
  accionEditar,
  accionEliminar,
}: GestorCatalogoProps<T>) {
  const [busqueda, setBusqueda] = useState("");
  const [filtroEstado, setFiltroEstado] = useState<"todos" | "activos" | "inactivos">("todos");
  const [filtroExtra, setFiltroExtra] = useState<string>("todos");

  const [modoPanel, setModoPanel] = useState<"cerrado" | "crear" | "editar" | "detalle">("cerrado");
  const [seleccionado, setSeleccionado] = useState<T | null>(null);
  const [feedback, setFeedback] = useState<EstadoAccion | null>(null);
  const [pendiente, startTransition] = useTransition();

  const registrosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return registros.filter((item) => {
      if (q && !obtenerTextoBusqueda(item).toLowerCase().includes(q)) {
        return false;
      }
      if (obtenerActivo && filtroEstado !== "todos") {
        const esActivo = obtenerActivo(item);
        if (filtroEstado === "activos" && !esActivo) return false;
        if (filtroEstado === "inactivos" && esActivo) return false;
      }
      if (obtenerValorFiltroExtra && filtroExtra !== "todos") {
        if (obtenerValorFiltroExtra(item) !== filtroExtra) return false;
      }
      return true;
    });
  }, [
    registros,
    busqueda,
    filtroEstado,
    filtroExtra,
    obtenerTextoBusqueda,
    obtenerActivo,
    obtenerValorFiltroExtra,
  ]);

  function abrirCrear() {
    setSeleccionado(null);
    setFeedback(null);
    setModoPanel("crear");
  }

  function abrirEditar(item: T) {
    setSeleccionado(item);
    setFeedback(null);
    setModoPanel("editar");
  }

  function abrirDetalle(item: T) {
    setSeleccionado(item);
    setFeedback(null);
    setModoPanel("detalle");
  }

  function cerrarPanel() {
    setModoPanel("cerrado");
    setSeleccionado(null);
  }

  function manejarSubmit(formData: FormData) {
    startTransition(async () => {
      const res =
        modoPanel === "editar" && seleccionado
          ? await accionEditar(obtenerId(seleccionado), { ok: false, mensaje: "" }, formData)
          : await accionCrear({ ok: false, mensaje: "" }, formData);

      setFeedback(res);
      if (res.ok) {
        setModoPanel("cerrado");
        setSeleccionado(null);
      }
    });
  }

  function manejarEliminar(item: T) {
    const titulo = obtenerTitulo(item);
    const confirmar = window.confirm(
      mensajeConfirmarEliminar
        ? mensajeConfirmarEliminar(item)
        : `¿Confirmas dar de baja o eliminar "${titulo}"? Si tiene historial asociado (cargas, rutas o planes), se desactivará sin borrar sus datos.`
    );
    if (!confirmar) return;

    startTransition(async () => {
      const res = await accionEliminar(obtenerId(item));
      setFeedback(res);
    });
  }

  return (
    <div className="space-y-4">
      {feedback ? (
        <AlertaEstado
          tipo={feedback.ok ? "exito" : "error"}
          titulo={feedback.ok ? "Operación completada" : "No se pudo completar"}
          mensaje={feedback.mensaje}
        />
      ) : null}

      {/* Barra de búsqueda, filtros y botón crear (mobile-first) */}
      <div className="flex flex-col gap-3 rounded-xl border border-forest/15 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-forest/50"
              aria-hidden="true"
            />
            <input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder={`Buscar ${tituloEntidad.toLowerCase()}…`}
              aria-label={`Buscar ${tituloEntidad.toLowerCase()}`}
              className="w-full rounded-lg border border-forest/20 bg-white py-2 pl-9 pr-3 text-sm text-forest-dark focus:border-leaf focus:outline-2 focus:outline-leaf"
            />
          </div>

          {obtenerActivo ? (
            <select
              value={filtroEstado}
              onChange={(e) =>
                setFiltroEstado(e.target.value as "todos" | "activos" | "inactivos")
              }
              aria-label="Filtrar por estado activo"
              className="rounded-lg border border-forest/20 bg-white px-3 py-2 text-sm text-forest-dark focus:outline-2 focus:outline-leaf"
            >
              <option value="todos">Todos los estados</option>
              <option value="activos">Solo activos</option>
              <option value="inactivos">Solo inactivos</option>
            </select>
          ) : null}

          {filtroExtraOpciones && filtroExtraEtiqueta ? (
            <select
              value={filtroExtra}
              onChange={(e) => setFiltroExtra(e.target.value)}
              aria-label={filtroExtraEtiqueta}
              className="rounded-lg border border-forest/20 bg-white px-3 py-2 text-sm text-forest-dark focus:outline-2 focus:outline-leaf"
            >
              <option value="todos">{filtroExtraEtiqueta}: Todos</option>
              {filtroExtraOpciones.map((op) => (
                <option key={op.valor} value={String(op.valor)}>
                  {op.etiqueta}
                </option>
              ))}
            </select>
          ) : null}
        </div>

        {puedeCrear ? (
          <button
            type="button"
            onClick={abrirCrear}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-forest-dark px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-forest"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Nuevo</span>
          </button>
        ) : null}
      </div>

      {/* Panel de Creación / Edición */}
      {modoPanel === "crear" || modoPanel === "editar" ? (
        <form
          action={manejarSubmit}
          className="rounded-xl border border-castana/25 bg-white p-5 shadow-sm"
        >
          <div className="mb-4 flex items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-forest-dark">
              {modoPanel === "editar" && seleccionado
                ? `Editar: ${obtenerTitulo(seleccionado)}`
                : `Registrar ${tituloEntidad.toLowerCase()}`}
            </h3>
            <button
              type="button"
              onClick={cerrarPanel}
              aria-label="Cerrar formulario"
              className="rounded-lg p-1.5 text-forest/70 hover:bg-forest/10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {campos.map((campo) => {
              const valorDefecto =
                modoPanel === "editar" && seleccionado
                  ? campo.obtenerValorInicial
                    ? campo.obtenerValorInicial(seleccionado)
                    : ((seleccionado as Record<string, unknown>)[campo.clave] ?? "")
                  : "";

              return (
                  <div key={campo.clave} className="min-w-0">
                  <label
                    htmlFor={`campo-${campo.clave}`}
                    className="mb-1 block text-xs font-medium text-forest-dark"
                  >
                    {campo.etiqueta}
                    {campo.requerido ? " *" : ""}
                  </label>
                  {campo.tipo === "select" ? (
                    <select
                      id={`campo-${campo.clave}`}
                      name={campo.clave}
                      required={campo.requerido}
                      defaultValue={String(valorDefecto)}
                      disabled={pendiente}
                      className="w-full rounded-lg border border-forest/20 bg-white px-3 py-2 text-sm text-forest-dark focus:outline-2 focus:outline-leaf"
                    >
                      <option value="">Seleccionar…</option>
                      {(campo.opciones ?? []).map((op) => (
                        <option key={op.valor} value={op.valor}>
                          {op.etiqueta}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id={`campo-${campo.clave}`}
                      name={campo.clave}
                      type={campo.tipo}
                      required={campo.requerido}
                      step={campo.step}
                      min={campo.min}
                      max={campo.max}
                      placeholder={campo.placeholder}
                      defaultValue={String(valorDefecto ?? "")}
                      disabled={pendiente}
                      className="w-full rounded-lg border border-forest/20 bg-white px-3 py-2 text-sm text-forest-dark focus:outline-2 focus:outline-leaf"
                    />
                  )}
                </div>
              );
            })}

            {modoPanel === "editar" && obtenerActivo && seleccionado ? (
              <div>
                <label
                  htmlFor="campo-activo"
                  className="mb-1 block text-xs font-medium text-forest-dark"
                >
                  Estado en catálogo
                </label>
                <select
                  id="campo-activo"
                  name="activo"
                  defaultValue={obtenerActivo(seleccionado) ? "true" : "false"}
                  disabled={pendiente}
                  className="w-full rounded-lg border border-forest/20 bg-white px-3 py-2 text-sm text-forest-dark focus:outline-2 focus:outline-leaf"
                >
                  <option value="true">Activo</option>
                  <option value="false">Inactivo (baja lógica)</option>
                </select>
              </div>
            ) : null}
          </div>

          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={cerrarPanel}
              className="rounded-lg border border-forest/20 px-4 py-2 text-sm font-medium text-forest-dark hover:bg-forest/5"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={pendiente}
              className="rounded-lg bg-forest-dark px-5 py-2 text-sm font-semibold text-white hover:bg-forest disabled:opacity-50"
            >
              {pendiente ? "Guardando…" : "Guardar"}
            </button>
          </div>
        </form>
      ) : null}

      {/* Panel de Detalle */}
      {modoPanel === "detalle" && seleccionado ? (
        <section
          aria-label="Detalle del registro"
          className="rounded-xl border border-forest/20 bg-white p-5 shadow-sm"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-forest-dark">
              Detalle: {obtenerTitulo(seleccionado)}
            </h3>
            <button
              type="button"
              onClick={cerrarPanel}
              aria-label="Cerrar detalle"
              className="rounded-lg p-1.5 text-forest/70 hover:bg-forest/10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {columnas.map((col) => (
              <div key={col.clave} className="rounded-lg bg-cream/60 p-3">
                <dt className="text-xs font-medium text-forest/70">{col.encabezado}</dt>
                <dd className="mt-0.5 font-semibold text-forest-dark">
                  {col.renderizar(seleccionado)}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      {/* Listado (tarjetas en móvil, tabla en escritorio) */}
      {registrosFiltrados.length === 0 ? (
        <EstadoVacio
          titulo={`Sin ${tituloEntidad.toLowerCase()} para mostrar`}
          mensaje="Ajusta los filtros de búsqueda o registra un nuevo elemento."
        />
      ) : (
        <>
          <div className="grid gap-3 sm:hidden">
            {registrosFiltrados.map((item) => {
              const id = obtenerId(item);
              const activo = obtenerActivo ? obtenerActivo(item) : true;
              const editable = puedeEditar ? puedeEditar(item) : true;
              const eliminable = puedeEliminar ? puedeEliminar(item) : true;

              return (
                <article
                  key={id}
                  className="rounded-xl border border-forest/15 bg-white p-4 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="min-w-0 break-words font-semibold text-forest-dark">
                      {obtenerTitulo(item)}
                    </h4>
                    {obtenerActivo ? (
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                          activo
                            ? "bg-leaf/15 text-forest-dark"
                            : "bg-amber-100 text-amber-900"
                        }`}
                      >
                        {activo ? "Activo" : "Inactivo"}
                      </span>
                    ) : null}
                  </div>
                  <dl className="mt-2 space-y-1 text-xs text-forest-dark/80">
                    {columnas.slice(0, 4).map((col) => (
                      <div key={col.clave} className="flex min-w-0 justify-between gap-2">
                        <dt className="min-w-0 text-forest/65">{col.encabezado}:</dt>
                        <dd className="min-w-0 break-words text-right font-medium">
                          {col.renderizar(item)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-forest/10 pt-3">
                    <button
                      type="button"
                      onClick={() => abrirDetalle(item)}
                      className="inline-flex items-center gap-1 rounded-md border border-forest/20 px-2.5 py-1 text-xs font-medium text-forest-dark"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      Detalle
                    </button>
                    {editable ? (
                      <button
                        type="button"
                        onClick={() => abrirEditar(item)}
                        className="inline-flex items-center gap-1 rounded-md border border-forest/20 px-2.5 py-1 text-xs font-medium text-forest-dark"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        Editar
                      </button>
                    ) : null}
                    {eliminable ? (
                      <button
                        type="button"
                        onClick={() => manejarEliminar(item)}
                        disabled={pendiente}
                        className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Baja / Eliminar
                      </button>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>

          <div className="hidden max-w-full overflow-x-auto rounded-xl border border-forest/15 bg-white shadow-sm sm:block">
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
                  {obtenerActivo ? (
                    <th scope="col" className="px-4 py-3 text-center">
                      Estado
                    </th>
                  ) : null}
                  <th scope="col" className="px-4 py-3 text-right">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-forest/10 bg-white">
                {registrosFiltrados.map((item) => {
                  const id = obtenerId(item);
                  const activo = obtenerActivo ? obtenerActivo(item) : true;
                  const editable = puedeEditar ? puedeEditar(item) : true;
                  const eliminable = puedeEliminar ? puedeEliminar(item) : true;

                  return (
                    <tr key={id} className="hover:bg-cream/60">
                      {columnas.map((col) => (
                        <td
                          key={col.clave}
                          className={`px-4 py-3 align-top text-forest-dark ${
                            col.alineacion === "derecha"
                              ? "text-right"
                              : col.alineacion === "centro"
                                ? "text-center"
                                : "text-left"
                          }`}
                        >
                          {col.renderizar(item)}
                        </td>
                      ))}
                      {obtenerActivo ? (
                        <td className="whitespace-nowrap px-4 py-3 text-center">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              activo
                                ? "bg-leaf/15 text-forest-dark"
                                : "bg-amber-100 text-amber-900"
                            }`}
                          >
                            {activo ? "Activo" : "Inactivo"}
                          </span>
                        </td>
                      ) : null}
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => abrirDetalle(item)}
                            title="Ver detalle"
                            aria-label={`Ver detalle de ${obtenerTitulo(item)}`}
                            className="rounded-md border border-forest/20 p-1.5 text-forest-dark hover:bg-forest/5"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          {editable ? (
                            <button
                              type="button"
                              onClick={() => abrirEditar(item)}
                              title="Editar"
                              aria-label={`Editar ${obtenerTitulo(item)}`}
                              className="rounded-md border border-forest/20 p-1.5 text-forest-dark hover:bg-forest/5"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          ) : null}
                          {eliminable ? (
                            <button
                              type="button"
                              onClick={() => manejarEliminar(item)}
                              disabled={pendiente}
                              title="Baja lógica o eliminar"
                              aria-label={`Eliminar o desactivar ${obtenerTitulo(item)}`}
                              className="rounded-md border border-red-200 p-1.5 text-red-700 hover:bg-red-50 disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
