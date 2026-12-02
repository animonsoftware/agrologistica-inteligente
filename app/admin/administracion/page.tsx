import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth";
import { EncabezadoPagina } from "@/components/ui/EncabezadoPagina";
import { TarjetaEstadistica } from "@/components/ui/TarjetaEstadistica";
import { TablaDatos, type ColumnaTabla } from "@/components/ui/TablaDatos";
import { AlertaEstado } from "@/components/ui/AlertaEstado";
import { GestionUsuarios } from "@/components/admin/GestionUsuarios";
import { ShieldCheck, UserCheck, Users } from "lucide-react";

type PerfilAdminFila = {
  id: string;
  correo: string;
  nombre: string | null;
  rol: "administrador" | "usuario";
  id_productor: number | null;
  activo: boolean;
  creado_en: string;
};

const COLUMNAS: ColumnaTabla<PerfilAdminFila>[] = [
  { clave: "correo", encabezado: "Correo", renderizar: (p) => p.correo },
  { clave: "nombre", encabezado: "Nombre", renderizar: (p) => p.nombre ?? "—" },
  {
    clave: "rol",
    encabezado: "Rol",
    renderizar: (p) => (
      <span
        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
          p.rol === "administrador"
            ? "bg-castana/15 text-castana"
            : "bg-leaf/15 text-forest-dark"
        }`}
      >
        {p.rol}
      </span>
    ),
  },
  {
    clave: "acceso",
    encabezado: "Acceso",
    renderizar: (p) => (
      <span
        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
          p.activo
            ? "bg-leaf/15 text-forest-dark"
            : "bg-red-100 text-red-700"
        }`}
      >
        {p.activo ? "Activo" : "Inactivo"}
      </span>
    ),
  },
  {
    clave: "estado",
    encabezado: "Estado de vínculo",
    renderizar: (p) =>
      p.rol === "administrador" ? (
        <span className="inline-flex rounded-full bg-forest/10 px-2.5 py-0.5 text-xs font-medium text-forest-dark">
          Operador activo
        </span>
      ) : p.id_productor !== null ? (
        <span className="inline-flex rounded-full bg-leaf/15 px-2.5 py-0.5 text-xs font-medium text-forest-dark">
          Productor #{p.id_productor}
        </span>
      ) : (
        <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900">
          Pendiente de vínculo
        </span>
      ),
  },
];

export default async function AdministracionPage() {
  const supabase = await createClient();
  const [consultaPerfiles, consultaProductores, usuarioActual] = await Promise.all([
    supabase
      .from("perfiles")
      .select("id, correo, nombre, rol, id_productor, activo, creado_en")
      .order("creado_en", { ascending: false }),
    supabase
      .from("productor")
      .select("id_productor, nombre")
      .eq("activo", true)
      .is("owner_id", null)
      .order("nombre"),
    getCurrentUser(),
  ]);

  const { data, error } = consultaPerfiles;
  const perfiles: PerfilAdminFila[] = error
    ? []
    : (data ?? []).map((p) => ({
        id: String(p.id),
        correo: String(p.correo ?? ""),
        nombre: p.nombre ? String(p.nombre) : null,
        rol: p.rol === "administrador" ? "administrador" : "usuario",
        id_productor:
          typeof p.id_productor === "number" ? p.id_productor : null,
        activo: p.activo !== false,
        creado_en: String(p.creado_en ?? ""),
      }));

  const opcionesProductores = (consultaProductores.data ?? []).map((p) => ({
    valor: p.id_productor,
    etiqueta: p.nombre,
  }));

  const totalAdmins = perfiles.filter((p) => p.rol === "administrador").length;
  const totalUsuarios = perfiles.filter((p) => p.rol === "usuario").length;
  const totalActivos = perfiles.filter((p) => p.activo).length;

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Administración de usuarios y roles"
        descripcion="Listado de cuentas registradas en public.perfiles, estado de acceso y vínculo con productores. El rol administrador se asigna únicamente vía SQL manual."
      />

      {error || consultaProductores.error ? (
        <AlertaEstado
          tipo="error"
          titulo="Error al consultar la administración"
          mensaje="No se pudo obtener el listado de usuarios o de productores activos desde Supabase."
        />
      ) : null}

      <section
        aria-label="Resumen de usuarios"
        className="grid grid-cols-1 gap-4 sm:grid-cols-3"
      >
        <TarjetaEstadistica
          titulo="Total de cuentas"
          valor={perfiles.length}
          descripcion="Registradas en Supabase Auth"
          icono={<Users className="h-5 w-5" />}
        />
        <TarjetaEstadistica
          titulo="Cuentas activas"
          valor={totalActivos}
          descripcion={`Rol usuario: ${totalUsuarios}`}
          icono={<UserCheck className="h-5 w-5" />}
        />
        <TarjetaEstadistica
          titulo="Administradores"
          valor={totalAdmins}
          descripcion="Promoción manual en SQL"
          icono={<ShieldCheck className="h-5 w-5" />}
        />
      </section>

      <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
        <strong>Política de privilegios:</strong> El trigger{" "}
        <code className="rounded bg-amber-100 px-1 font-mono text-xs">
          crear_perfil_auth()
        </code>{" "}
        asigna siempre <code className="font-mono text-xs">rol = &apos;usuario&apos;</code>.
        Para promover un administrador en Supabase SQL Editor:
        <code className="mt-1.5 block overflow-x-auto rounded bg-amber-100/80 p-2 font-mono text-xs">
          {"UPDATE public.perfiles SET rol = 'administrador' WHERE correo = 'usuario@ejemplo.com';"}
        </code>
      </div>

      <GestionUsuarios
        perfiles={perfiles.map((p) => ({
          id: p.id,
          correo: p.correo,
          nombre: p.nombre,
          activo: p.activo,
          rol: p.rol,
        }))}
        productores={opcionesProductores}
        usuarioActualId={usuarioActual?.id ?? null}
      />

      {/* Vista móvil en tarjetas */}
      <div className="grid gap-3 sm:hidden">
        {perfiles.map((p) => (
          <article
            key={p.id}
            className="rounded-xl border border-forest/15 bg-white p-4 shadow-sm"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-forest-dark">
                  {p.nombre ?? "Sin nombre"}
                </p>
                <p className="truncate text-xs text-forest-dark/70">{p.correo}</p>
              </div>
              <span
                className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  p.rol === "administrador"
                    ? "bg-castana/15 text-castana"
                    : "bg-leaf/15 text-forest-dark"
                }`}
              >
                {p.rol}
              </span>
            </div>
            <p className="mt-2 text-xs text-forest-dark/75">
              Acceso:{" "}
              <span className={p.activo ? "text-forest-dark" : "font-semibold text-red-600"}>
                {p.activo ? "Activo" : "Inactivo"}
              </span>
            </p>
            <p className="mt-1 text-xs text-forest-dark/75">
              Estado:{" "}
              {p.rol === "administrador"
                ? "Operador activo"
                : p.id_productor !== null
                  ? `Productor #${p.id_productor}`
                  : "Pendiente de vínculo"}
            </p>
          </article>
        ))}
      </div>

      {/* Vista escritorio en tabla */}
      <div className="hidden sm:block">
        <TablaDatos
          columnas={COLUMNAS}
          datos={perfiles}
          claveFila={(p) => p.id}
          tituloVacio="Sin usuarios registrados"
          mensajeVacio="Los usuarios aparecerán aquí cuando completen el registro."
        />
      </div>
    </div>
  );
}
