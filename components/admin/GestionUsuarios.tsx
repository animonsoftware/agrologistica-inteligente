"use client";

import { useActionState } from "react";
import {
  crearUsuarioProductor,
  establecerActivoUsuario,
  vincularProductorUsuario,
  type EstadoAdmin,
} from "@/lib/actions/admin";

interface OpcionProductor {
  valor: number;
  etiqueta: string;
}

interface PerfilGestion {
  id: string;
  correo: string;
  nombre: string | null;
  activo: boolean;
  rol: "administrador" | "usuario";
}

interface GestionUsuariosProps {
  perfiles: PerfilGestion[];
  productores: OpcionProductor[];
  usuarioActualId: string | null;
}

const ESTADO_INICIAL: EstadoAdmin = { ok: false, mensaje: "" };

function MensajeEstado({ estado }: { estado: EstadoAdmin }) {
  if (!estado.mensaje) {
    return null;
  }
  return (
    <p
      role="alert"
      className={`text-sm font-medium ${estado.ok ? "text-leaf" : "text-red-600"}`}
    >
      {estado.mensaje}
    </p>
  );
}

const CLASE_CAMPO =
  "w-full rounded-lg border border-forest/20 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-leaf";
const CLASE_BOTON =
  "rounded-lg bg-forest px-5 py-2 text-sm font-semibold text-white hover:bg-forest-dark disabled:opacity-50";

export function GestionUsuarios({
  perfiles,
  productores,
  usuarioActualId,
}: GestionUsuariosProps) {
  const [estadoCrear, crear, creando] = useActionState(
    crearUsuarioProductor,
    ESTADO_INICIAL
  );

  const [estadoVincular, vincular, vinculando] = useActionState(
    async (_estado: EstadoAdmin, datos: FormData) =>
      vincularProductorUsuario(
        String(datos.get("usuarioId") ?? ""),
        Number(datos.get("idProductor") ?? 0)
      ),
    ESTADO_INICIAL
  );

  const [estadoActivo, cambiarActivo, cambiandoActivo] = useActionState(
    async (_estado: EstadoAdmin, datos: FormData) =>
      establecerActivoUsuario(
        String(datos.get("usuarioId") ?? ""),
        datos.get("activo") === "true"
      ),
    ESTADO_INICIAL
  );

  const usuariosVinculables = perfiles.filter((perfil) => perfil.rol === "usuario");

  return (
    <section aria-label="Gestión de cuentas" className="grid gap-5 lg:grid-cols-3">
      <form action={crear} className="grid content-start gap-4 rounded-xl border border-forest/15 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-semibold text-forest-dark">Crear usuario productor</h3>

        <div>
          <label htmlFor="correo" className="mb-1 block text-xs font-medium text-forest-dark">
            Correo electrónico *
          </label>
          <input id="correo" name="correo" type="email" required className={CLASE_CAMPO} placeholder="productor@ejemplo.com" />
        </div>

        <div>
          <label htmlFor="password" className="mb-1 block text-xs font-medium text-forest-dark">
            Contraseña *
          </label>
          <input id="password" name="password" type="password" required minLength={8} className={CLASE_CAMPO} placeholder="Mínimo 8 caracteres" />
        </div>

        <div>
          <label htmlFor="nombre" className="mb-1 block text-xs font-medium text-forest-dark">
            Nombre
          </label>
          <input id="nombre" name="nombre" type="text" className={CLASE_CAMPO} placeholder="Nombre completo" />
        </div>

        <div>
          <label htmlFor="id_productor" className="mb-1 block text-xs font-medium text-forest-dark">
            Productor a vincular
          </label>
          <select id="id_productor" name="id_productor" className={CLASE_CAMPO}>
            <option value="">Sin vincular</option>
            {productores.map((productor) => (
              <option key={productor.valor} value={productor.valor}>
                {productor.etiqueta}
              </option>
            ))}
          </select>
        </div>

        <MensajeEstado estado={estadoCrear} />

        <button type="submit" disabled={creando} className={CLASE_BOTON}>
          {creando ? "Creando…" : "Crear usuario"}
        </button>
      </form>

      <form action={vincular} className="grid content-start gap-4 rounded-xl border border-forest/15 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-semibold text-forest-dark">Vincular productor</h3>

        <div>
          <label htmlFor="usuarioVincular" className="mb-1 block text-xs font-medium text-forest-dark">
            Usuario *
          </label>
          <select id="usuarioVincular" name="usuarioId" required className={CLASE_CAMPO}>
            <option value="">Seleccionar…</option>
            {usuariosVinculables.map((perfil) => (
              <option key={perfil.id} value={perfil.id}>
                {perfil.nombre ?? perfil.correo} — {perfil.correo}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="productorVincular" className="mb-1 block text-xs font-medium text-forest-dark">
            Productor activo *
          </label>
          <select id="productorVincular" name="idProductor" required className={CLASE_CAMPO}>
            <option value="0">Seleccionar…</option>
            {productores.map((productor) => (
              <option key={productor.valor} value={productor.valor}>
                {productor.etiqueta}
              </option>
            ))}
          </select>
        </div>

        <MensajeEstado estado={estadoVincular} />

        <button
          type="submit"
          disabled={vinculando || productores.length === 0 || usuariosVinculables.length === 0}
          className={CLASE_BOTON}
        >
          {vinculando ? "Vinculando…" : "Vincular"}
        </button>
      </form>

      <form action={cambiarActivo} className="grid content-start gap-4 rounded-xl border border-forest/15 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-semibold text-forest-dark">Estado de acceso</h3>

        <div>
          <label htmlFor="usuarioActivo" className="mb-1 block text-xs font-medium text-forest-dark">
            Usuario *
          </label>
          <select id="usuarioActivo" name="usuarioId" required className={CLASE_CAMPO}>
            <option value="">Seleccionar…</option>
            {perfiles.map((perfil) => (
              <option key={perfil.id} value={perfil.id}>
                {perfil.nombre ?? perfil.correo} — {perfil.correo}
                {perfil.id === usuarioActualId ? " (tú)" : ""}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="activo" className="mb-1 block text-xs font-medium text-forest-dark">
            Nuevo estado *
          </label>
          <select id="activo" name="activo" className={CLASE_CAMPO}>
            <option value="true">Activo</option>
            <option value="false">Inactivo</option>
          </select>
        </div>

        <p className="text-xs text-forest-dark/70">
          No puedes desactivar tu propia cuenta desde este formulario.
        </p>

        <MensajeEstado estado={estadoActivo} />

        <button type="submit" disabled={cambiandoActivo} className={CLASE_BOTON}>
          {cambiandoActivo ? "Actualizando…" : "Actualizar acceso"}
        </button>
      </form>
    </section>
  );
}
