import { redirect } from "next/navigation";
import { z } from "zod";
import { BadgeCheck, MapPin, Sprout, UserRound } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { EncabezadoPagina } from "@/components/ui/EncabezadoPagina";
import { AlertaEstado } from "@/components/ui/AlertaEstado";
import {
  FormularioMiProductor,
  type ComunidadOpcion,
} from "@/components/modulos/FormularioMiProductor";

const esquemaPerfil = z.object({
  perfil: z.object({
    correo: z.string().nullable().optional().default(null),
    nombre: z.string().nullable().optional().default(null),
    rol: z.string().optional().default("usuario"),
    activo: z.boolean().optional().default(true),
    id_productor: z.number().int().nullable().optional().default(null),
  }),
});

const esquemaProductor = z.object({
  productor: z
    .object({
      nombre: z.string(),
      ci: z.string().nullable().optional().default(null),
      telefono: z.string().nullable().optional().default(null),
      comunidad: z.string().nullable().optional().default(null),
      region: z.string().nullable().optional().default(null),
      zona: z.string().nullable().optional().default(null),
      activo: z.boolean().optional().default(true),
    })
    .nullable(),
  temporada_activa: z
    .object({
      nombre: z.string(),
      fecha_inicio: z.string().optional().default(""),
      fecha_fin: z.string().optional().default(""),
    })
    .nullable()
    .optional()
    .default(null),
});

type DatosPerfil = z.infer<typeof esquemaPerfil> & z.infer<typeof esquemaProductor>;

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="min-w-0 rounded-lg bg-cream/60 p-3">
      <dt className="text-xs font-medium text-forest/70">{etiqueta}</dt>
      <dd className="mt-0.5 break-words font-semibold text-forest-dark">{valor}</dd>
    </div>
  );
}

export default async function UsuarioPerfilPage() {
  const perfilSesion = await getCurrentProfile();
  if (!perfilSesion) redirect("/login?next=/usuario/perfil");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("resumen_productor");

  const [{ data: productorPropio }, { data: comunidadesRaw }] = await Promise.all([
    perfilSesion.id_productor === null
      ? Promise.resolve({ data: null })
      : supabase
          .from("productor")
          .select("ci, nombre, telefono, id_comunidad")
          .eq("id_productor", perfilSesion.id_productor)
          .maybeSingle(),
    supabase
      .from("comunidad")
      .select("id_comunidad, nombre")
      .eq("activo", true)
      .order("nombre"),
  ]);

  const comunidades: ComunidadOpcion[] = (comunidadesRaw ?? []).map((c) => ({
    id_comunidad: c.id_comunidad,
    nombre: c.nombre,
  }));

  let datos: DatosPerfil | null = null;
  if (!error) {
    const validado = esquemaPerfil.safeParse(data);
    const validadoProductor = esquemaProductor.safeParse(data);
    if (validado.success && validadoProductor.success) {
      datos = { ...validado.data, ...validadoProductor.data };
    }
  }

  const productor = datos?.productor ?? null;
  const temporada = datos?.temporada_activa ?? null;
  const nombre = datos?.perfil.nombre ?? perfilSesion.nombre ?? "Sin nombre";

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Mi perfil"
        descripcion="Datos de tu cuenta y de tu registro de productor. Completa tu CI y comunidad para declarar cargas."
      />

      <AlertaEstado
        tipo="info"
        titulo="Tu perfil lo administras tú"
        mensaje="Aquí actualizas tu CI, tu comunidad y tus datos de contacto. El administrador consulta esta información para planificar las rutas, sin editarla."
      />

      {error || !datos ? (
        <AlertaEstado
          tipo="error"
          titulo="No se pudo cargar tu perfil"
          mensaje="Verifica la conexión con Supabase y que la migración 17 esté ejecutada."
        />
      ) : null}

      {datos && datos.perfil.id_productor === null ? (
        <AlertaEstado
          tipo="advertencia"
          titulo="Cuenta sin productor asignado"
          mensaje="Tu cuenta aún no tiene un registro de productor. Cierra sesión y vuelve a entrar para generarlo automáticamente; si persiste, contacta al administrador."
        />
      ) : null}

      {perfilSesion.id_productor !== null && productorPropio ? (
        <FormularioMiProductor
          inicial={{
            ci: productorPropio.ci ?? "",
            nombre: productorPropio.nombre ?? nombre,
            telefono: productorPropio.telefono ?? "",
            id_comunidad: productorPropio.id_comunidad ?? null,
          }}
          comunidades={comunidades}
        />
      ) : null}

      {datos ? (
        <>
          <section
            aria-label="Datos de la cuenta"
            className="rounded-xl border border-forest/15 bg-white p-5 shadow-sm"
          >
            <div className="mb-4 flex items-center gap-2">
              <UserRound className="h-5 w-5 text-castana" aria-hidden="true" />
              <h2 className="text-sm font-bold uppercase tracking-wide text-forest-dark">
                Cuenta
              </h2>
            </div>
            <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Dato etiqueta="Nombre" valor={nombre} />
              <Dato
                etiqueta="Correo"
                valor={datos.perfil.correo ?? perfilSesion.correo ?? "—"}
              />
              <Dato etiqueta="Rol" valor={datos.perfil.rol} />
              <Dato
                etiqueta="Estado de acceso"
                valor={datos.perfil.activo ? "Activo" : "Inactivo"}
              />
            </dl>
          </section>

          <section
            aria-label="Datos del productor"
            className="rounded-xl border border-forest/15 bg-white p-5 shadow-sm"
          >
            <div className="mb-4 flex items-center gap-2">
              <Sprout className="h-5 w-5 text-leaf" aria-hidden="true" />
              <h2 className="text-sm font-bold uppercase tracking-wide text-forest-dark">
                Productor vinculado
              </h2>
            </div>
            {productor ? (
              <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Dato etiqueta="Nombre" valor={productor.nombre} />
                <Dato etiqueta="CI" valor={productor.ci ?? "—"} />
                <Dato etiqueta="Teléfono" valor={productor.telefono ?? "—"} />
                <Dato
                  etiqueta="Estado del productor"
                  valor={productor.activo ? "Activo" : "Inactivo"}
                />
                <Dato etiqueta="Comunidad" valor={productor.comunidad ?? "—"} />
                <Dato etiqueta="Región" valor={productor.region ?? "—"} />
                <Dato etiqueta="Zona" valor={productor.zona ?? "—"} />
              </dl>
            ) : (
              <p className="text-sm text-forest/70">
                No hay un productor vinculado a esta cuenta.
              </p>
            )}
          </section>

          <section
            aria-label="Temporada activa"
            className="rounded-xl border border-forest/15 bg-white p-5 shadow-sm"
          >
            <div className="mb-4 flex items-center gap-2">
              <BadgeCheck className="h-5 w-5 text-castana" aria-hidden="true" />
              <h2 className="text-sm font-bold uppercase tracking-wide text-forest-dark">
                Temporada activa
              </h2>
            </div>
            {temporada ? (
              <dl className="grid gap-3 sm:grid-cols-3">
                <Dato etiqueta="Temporada" valor={temporada.nombre} />
                <Dato etiqueta="Inicio" valor={temporada.fecha_inicio || "—"} />
                <Dato etiqueta="Fin" valor={temporada.fecha_fin || "—"} />
              </dl>
            ) : (
              <p className="flex items-center gap-1.5 text-sm text-forest/70">
                <MapPin className="h-4 w-4" aria-hidden="true" />
                No hay una temporada de zafra activa.
              </p>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
