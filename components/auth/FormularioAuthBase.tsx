"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, ShieldCheck, Sprout } from "lucide-react";
import { AlertaEstado } from "@/components/ui/AlertaEstado";
import { EmblemaCastana } from "@/components/ui/EmblemaCastana";
import { createClient } from "@/lib/supabase/browser";
import { resolverDestinoPostLogin } from "@/lib/actions/auth";
import {
  esquemaLogin,
  esquemaRecuperar,
  esquemaRegistro,
  esquemaRestablecer,
} from "@/lib/validations/auth";

interface FormularioAuthBaseProps {
  modo: "login" | "recuperar" | "restablecer";
  nextUrl?: string;
  errorInicial?: string | null;
}

type ModoVisualAcceso = "productor" | "administrador";

function traducirErrorAuthCliente(error: unknown): string {
  const mensaje =
    error && typeof error === "object" && "message" in error
      ? String((error as { message: unknown }).message).toLowerCase()
      : "";

  if (mensaje.includes("invalid login credentials")) {
    return "Correo o contraseña incorrectos.";
  }
  if (mensaje.includes("email not confirmed")) {
    return "Tu correo aún está pendiente de confirmación. Revisa tu bandeja de entrada antes de iniciar sesión.";
  }
  if (mensaje.includes("user already registered")) {
    return "Ya existe una cuenta registrada con ese correo electrónico.";
  }
  if (mensaje.includes("expired") || mensaje.includes("jwt")) {
    return "Tu sesión o enlace ha expirado. Inicia sesión o solicita uno nuevo.";
  }
  if (mensaje.includes("rate limit")) {
    return "Demasiados intentos. Espera unos minutos antes de volver a intentar.";
  }
  return "No se pudo completar la operación. Verifica tus datos e intenta nuevamente.";
}

function mensajeErrorUrl(codigo: string | null | undefined): string | null {
  if (!codigo) return null;
  if (codigo === "perfil_no_encontrado") {
    return "Tu cuenta no tiene un perfil asignado en el sistema. Contacta al administrador.";
  }
  if (codigo === "perfil_rpc_error") {
    return "No se pudo verificar tu perfil en Supabase. Intenta nuevamente o contacta al administrador.";
  }
  if (codigo === "sesion_no_iniciada") {
    return "No se pudo iniciar la sesión. Vuelve a intentarlo.";
  }
  if (codigo === "usuario_inactivo") {
    return "Tu cuenta está inactiva. Contacta al administrador para reactivarla.";
  }
  if (codigo === "oauth_error") {
    return "No se pudo completar el inicio de sesión con Google.";
  }
  if (codigo === "sesion_expirada") {
    return "Tu sesión ha expirado. Vuelve a iniciar sesión para continuar.";
  }
  return "Ocurrió un error de autenticación.";
}

export function FormularioAuthBase({
  modo,
  nextUrl,
  errorInicial,
}: FormularioAuthBaseProps) {
  const router = useRouter();
  const [modoVisual, setModoVisual] = useState<ModoVisualAcceso>(
    nextUrl?.startsWith("/admin") ? "administrador" : "productor"
  );
  const [esRegistro, setEsRegistro] = useState(false);
  const [nombre, setNombre] = useState("");
  const [correo, setCorreo] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [confirmarContrasena, setConfirmarContrasena] = useState("");
  const [cargando, setCargando] = useState(false);

  const errorDeUrl = mensajeErrorUrl(errorInicial);
  const [mensajeEstado, setMensajeEstado] = useState<{
    tipo: "info" | "error" | "exito" | "advertencia";
    titulo: string;
    mensaje: string;
  } | null>(
    errorDeUrl
      ? {
          tipo: errorInicial === "sesion_expirada" ? "advertencia" : "error",
          titulo:
            errorInicial === "sesion_expirada"
              ? "Sesión vencida"
              : "Error de acceso",
          mensaje: errorDeUrl,
        }
      : null
  );

  const destinoSeguro =
    nextUrl && nextUrl.startsWith("/") && !nextUrl.startsWith("//")
      ? nextUrl
      : "/usuario/dashboard";

  const tituloActual =
    modo === "login"
      ? esRegistro && modoVisual === "productor"
        ? "Crear cuenta de productor"
        : modoVisual === "administrador"
          ? "Acceso de administrador"
          : "Acceso de productor"
      : modo === "recuperar"
        ? "Recuperar contraseña"
        : "Restablecer contraseña";

  function cambiarModoVisual(nuevoModo: ModoVisualAcceso) {
    setModoVisual(nuevoModo);
    setEsRegistro(false);
    setMensajeEstado(null);
  }

  async function manejarEnvio(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setCargando(true);
    setMensajeEstado(null);

    try {
      const supabase = createClient();

      if (modo === "login" && !esRegistro) {
        const validacion = esquemaLogin.safeParse({ correo, contrasena });
        if (!validacion.success) {
          setMensajeEstado({
            tipo: "error",
            titulo: "Datos inválidos",
            mensaje: validacion.error.issues[0]?.message ?? "Revisa los campos.",
          });
          setCargando(false);
          return;
        }

        const { data, error } = await supabase.auth.signInWithPassword({
          email: validacion.data.correo,
          password: validacion.data.contrasena,
        });

        if (error || !data.user) {
          setMensajeEstado({
            tipo: "error",
            titulo: "No se pudo iniciar sesión",
            mensaje: traducirErrorAuthCliente(error),
          });
          setCargando(false);
          return;
        }

        // Consultar el rol real en servidor; nunca confiar en el selector visual.
        const resultado = await resolverDestinoPostLogin(nextUrl);
        if (!resultado.autenticado) {
          setMensajeEstado({
            tipo: "error",
            titulo: "Perfil no disponible",
            mensaje: resultado.error ?? "No se pudo verificar tu perfil.",
          });
          setCargando(false);
          return;
        }

        router.push(resultado.destino);
        router.refresh();
        return;
      }

      if (modo === "login" && esRegistro) {
        const validacion = esquemaRegistro.safeParse({
          nombre,
          correo,
          contrasena,
          confirmarContrasena,
        });
        if (!validacion.success) {
          setMensajeEstado({
            tipo: "error",
            titulo: "Datos inválidos",
            mensaje: validacion.error.issues[0]?.message ?? "Revisa los campos.",
          });
          setCargando(false);
          return;
        }

        const { data, error } = await supabase.auth.signUp({
          email: validacion.data.correo,
          password: validacion.data.contrasena,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback?next=/usuario/dashboard`,
            data: { full_name: validacion.data.nombre },
          },
        });

        if (error) {
          setMensajeEstado({
            tipo: "error",
            titulo: "No se pudo crear la cuenta",
            mensaje: traducirErrorAuthCliente(error),
          });
          setCargando(false);
          return;
        }

        if (!data.session) {
          setMensajeEstado({
            tipo: "info",
            titulo: "Confirmación de correo pendiente",
            mensaje:
              "Tu cuenta de productor fue creada con rol 'usuario' y un registro de productor asociado. Revisa tu correo electrónico para confirmar la cuenta; luego completa tu CI y comunidad en Mi perfil.",
          });
          setEsRegistro(false);
          setCargando(false);
          return;
        }

        const resultado = await resolverDestinoPostLogin("/usuario/dashboard");
        router.push(resultado.destino);
        router.refresh();
        return;
      }

      if (modo === "recuperar") {
        const validacion = esquemaRecuperar.safeParse({ correo });
        if (!validacion.success) {
          setMensajeEstado({
            tipo: "error",
            titulo: "Correo inválido",
            mensaje: validacion.error.issues[0]?.message ?? "Revisa tu correo.",
          });
          setCargando(false);
          return;
        }

        const redirectTo = `${window.location.origin}/auth/callback?next=/restablecer`;
        const { error } = await supabase.auth.resetPasswordForEmail(
          validacion.data.correo,
          { redirectTo }
        );

        if (error) {
          setMensajeEstado({
            tipo: "error",
            titulo: "No se pudo enviar el enlace",
            mensaje: traducirErrorAuthCliente(error),
          });
          setCargando(false);
          return;
        }

        setMensajeEstado({
          tipo: "exito",
          titulo: "Correo enviado",
          mensaje:
            "Si el correo está registrado, recibirás un enlace para restablecer tu contraseña.",
        });
        setCargando(false);
        return;
      }

      if (modo === "restablecer") {
        const validacion = esquemaRestablecer.safeParse({
          contrasena,
          confirmarContrasena,
        });
        if (!validacion.success) {
          setMensajeEstado({
            tipo: "error",
            titulo: "Contraseña inválida",
            mensaje: validacion.error.issues[0]?.message ?? "Revisa los campos.",
          });
          setCargando(false);
          return;
        }

        const { error } = await supabase.auth.updateUser({
          password: validacion.data.contrasena,
        });

        if (error) {
          setMensajeEstado({
            tipo: "error",
            titulo: "No se pudo actualizar la contraseña",
            mensaje: traducirErrorAuthCliente(error),
          });
          setCargando(false);
          return;
        }

        const resultado = await resolverDestinoPostLogin(null);
        setMensajeEstado({
          tipo: "exito",
          titulo: "Contraseña actualizada",
          mensaje: "Tu contraseña se actualizó correctamente. Redirigiendo...",
        });
        router.push(resultado.destino);
        router.refresh();
      }
    } catch {
      setMensajeEstado({
        tipo: "error",
        titulo: "Configuración de Supabase pendiente",
        mensaje:
          "Completa NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY en .env.local para autenticar.",
      });
      setCargando(false);
    }
  }

  async function manejarGoogleOAuth() {
    setCargando(true);
    setMensajeEstado(null);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(destinoSeguro)}`,
        },
      });
      if (error) {
        setMensajeEstado({
          tipo: "error",
          titulo: "Error con Google OAuth",
          mensaje: traducirErrorAuthCliente(error),
        });
        setCargando(false);
      }
    } catch {
      setMensajeEstado({
        tipo: "error",
        titulo: "Configuración de Supabase pendiente",
        mensaje:
          "Completa NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY en .env.local.",
      });
      setCargando(false);
    }
  }

  return (
    <div className="w-full max-w-md rounded-2xl border border-forest/15 bg-white p-6 shadow-sm sm:p-8">
      <div className="flex items-center gap-3">
        <EmblemaCastana className="h-9 w-9 shrink-0" />
        <div>
          <span className="block text-sm font-bold text-forest-dark">
            AgroLogística Inteligente
          </span>
          <span className="block text-[11px] font-medium text-castana">
            Castaña Amazónica · Riberalta
          </span>
        </div>
      </div>

      {modo === "login" ? (
        <div
          role="tablist"
          aria-label="Modo de acceso visual"
          className="mt-5 grid grid-cols-2 gap-1.5 rounded-xl bg-forest/5 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={modoVisual === "productor"}
            onClick={() => cambiarModoVisual("productor")}
            disabled={cargando}
            className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
              modoVisual === "productor"
                ? "bg-white text-forest-dark shadow-sm"
                : "text-forest/70 hover:text-forest-dark"
            }`}
          >
            <Sprout className="h-4 w-4 text-leaf" aria-hidden="true" />
            <span>Productor</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={modoVisual === "administrador"}
            onClick={() => cambiarModoVisual("administrador")}
            disabled={cargando}
            className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
              modoVisual === "administrador"
                ? "bg-white text-forest-dark shadow-sm"
                : "text-forest/70 hover:text-forest-dark"
            }`}
          >
            <ShieldCheck className="h-4 w-4 text-forest" aria-hidden="true" />
            <span>Administrador</span>
          </button>
        </div>
      ) : null}

      <h1 className="mt-4 text-2xl font-bold text-forest-dark">{tituloActual}</h1>
      <p className="mt-1 text-sm text-forest/75">
        {modo === "login"
          ? modoVisual === "administrador"
            ? "Los permisos de administración se verifican exclusivamente en el servidor según tu perfil asignado."
            : esRegistro
              ? "Las cuentas nuevas se crean siempre con rol de productor (usuario)."
              : "Ingresa para declarar cargas y consultar tus rutas asignadas."
          : modo === "recuperar"
            ? "Ingresa tu correo electrónico para recibir el enlace de recuperación."
            : "Define tu nueva contraseña de acceso (mínimo 6 caracteres)."}
      </p>

      {mensajeEstado ? (
        <div className="mt-4">
          <AlertaEstado
            tipo={mensajeEstado.tipo}
            titulo={mensajeEstado.titulo}
            mensaje={mensajeEstado.mensaje}
          />
        </div>
      ) : null}

      <form onSubmit={manejarEnvio} className="mt-6 space-y-4">
        {modo === "login" && esRegistro && modoVisual === "productor" ? (
          <div>
            <label
              htmlFor="nombre"
              className="block text-sm font-medium text-forest-dark"
            >
              Nombre completo
            </label>
            <input
              id="nombre"
              name="nombre"
              type="text"
              required
              autoComplete="name"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              disabled={cargando}
              className="mt-1.5 w-full rounded-lg border border-forest/25 bg-white px-3.5 py-2 text-sm text-forest-dark focus:border-leaf focus:outline-2 focus:outline-leaf"
            />
          </div>
        ) : null}

        {modo !== "restablecer" ? (
          <div>
            <label
              htmlFor="correo"
              className="block text-sm font-medium text-forest-dark"
            >
              Correo electrónico
            </label>
            <input
              id="correo"
              name="correo"
              type="email"
              required
              autoComplete="email"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              disabled={cargando}
              className="mt-1.5 w-full rounded-lg border border-forest/25 bg-white px-3.5 py-2 text-sm text-forest-dark focus:border-leaf focus:outline-2 focus:outline-leaf"
            />
          </div>
        ) : null}

        {modo !== "recuperar" ? (
          <div>
            <label
              htmlFor="contrasena"
              className="block text-sm font-medium text-forest-dark"
            >
              Contraseña
            </label>
            <input
              id="contrasena"
              name="contrasena"
              type="password"
              required
              minLength={6}
              autoComplete={
                modo === "login" && !esRegistro ? "current-password" : "new-password"
              }
              value={contrasena}
              onChange={(e) => setContrasena(e.target.value)}
              disabled={cargando}
              className="mt-1.5 w-full rounded-lg border border-forest/25 bg-white px-3.5 py-2 text-sm text-forest-dark focus:border-leaf focus:outline-2 focus:outline-leaf"
            />
          </div>
        ) : null}

        {modo === "restablecer" ||
        (modo === "login" && esRegistro && modoVisual === "productor") ? (
          <div>
            <label
              htmlFor="confirmarContrasena"
              className="block text-sm font-medium text-forest-dark"
            >
              Confirmar contraseña
            </label>
            <input
              id="confirmarContrasena"
              name="confirmarContrasena"
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              value={confirmarContrasena}
              onChange={(e) => setConfirmarContrasena(e.target.value)}
              disabled={cargando}
              className="mt-1.5 w-full rounded-lg border border-forest/25 bg-white px-3.5 py-2 text-sm text-forest-dark focus:border-leaf focus:outline-2 focus:outline-leaf"
            />
          </div>
        ) : null}

        <button
          type="submit"
          disabled={cargando}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-forest px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-forest-dark disabled:cursor-not-allowed disabled:opacity-60"
        >
          {cargando ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Procesando...</span>
            </>
          ) : (
            <span>
              {modo === "login" && !esRegistro ? "Iniciar sesión" : tituloActual}
            </span>
          )}
        </button>
      </form>

      {modo === "login" && modoVisual === "productor" ? (
        <div className="mt-4 space-y-3">
          <button
            type="button"
            onClick={manejarGoogleOAuth}
            disabled={cargando}
            className="flex w-full items-center justify-center rounded-lg border border-forest/25 bg-white px-4 py-2.5 text-sm font-medium text-forest-dark transition-colors hover:bg-forest/5 disabled:opacity-60"
          >
            Continuar con Google
          </button>
          <button
            type="button"
            onClick={() => {
              setEsRegistro((prev) => !prev);
              setMensajeEstado(null);
            }}
            disabled={cargando}
            className="w-full text-center text-xs font-medium text-forest hover:underline"
          >
            {esRegistro
              ? "¿Ya tienes cuenta? Inicia sesión"
              : "¿No tienes cuenta? Regístrate como productor"}
          </button>
        </div>
      ) : null}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-forest/10 pt-4 text-xs text-forest/80">
        {modo === "login" ? (
          <Link href="/recuperar" className="font-medium hover:underline">
            ¿Olvidaste tu contraseña?
          </Link>
        ) : (
          <Link href="/login" className="font-medium hover:underline">
            Volver a iniciar sesión
          </Link>
        )}
        <Link href="/" className="font-medium hover:underline">
          Ir al inicio
        </Link>
      </div>
    </div>
  );
}
