/**
 * Pruebas de seguridad y autenticación SSR:
 * - Validación de variables de entorno (getSupabaseConfig)
 * - Sesión expirada (getUser devuelve error/null)
 * - Usuario anónimo (sin sesión)
 * - Perfil inexistente en public.perfiles
 * - Guard de rutas en proxy.ts (roles y acceso directo a URLs /admin/*)
 * - Resolución post-login en servidor (resolverDestinoPostLogin)
 * - Callback PKCE y Google OAuth (/auth/callback)
 * - Logout (/auth/logout)
 * - Política de contraseñas sin requisitos excesivos pero sin vacíos
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// ── Mocks de Supabase y helpers ──────────────────────────────────────────────

const mockGetUser = vi.fn();
const mockExchangeCodeForSession = vi.fn();
const mockSignOut = vi.fn();
const mockMaybeSingle = vi.fn();
const mockRpc = vi.fn(
  async (): Promise<{ data: unknown; error: unknown }> => ({
    data: null,
    error: null,
  })
);
const mockEq = vi.fn(() => ({ maybeSingle: mockMaybeSingle }));
const mockSelect = vi.fn(() => ({ eq: mockEq }));
const mockFrom = vi.fn(() => ({ select: mockSelect }));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: mockGetUser,
      exchangeCodeForSession: mockExchangeCodeForSession,
      signOut: mockSignOut,
    },
    from: mockFrom,
    rpc: mockRpc,
  })),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
    rpc: mockRpc,
  })),
}));

import { getSupabaseConfig } from "@/lib/supabase/config";
import {
  getCurrentUser,
  getCurrentProfile,
  requireRole,
  validarRutaInterna,
  authErrorMessage,
} from "@/lib/auth";
import { resolverDestinoPostLogin } from "@/lib/actions/auth";
import {
  esquemaLogin,
  esquemaRegistro,
  esquemaRestablecer,
} from "@/lib/validations/auth";
import { proxy } from "@/proxy";
import { GET as callbackGet } from "@/app/auth/callback/route";
import { POST as logoutPost } from "@/app/auth/logout/route";

describe("getSupabaseConfig — validación de variables de entorno", () => {
  const urlOriginal = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const keyOriginal = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://ejemplo.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "clave-anon-ficticia";
  });

  it("retorna url y anonKey cuando son válidas", () => {
    const cfg = getSupabaseConfig();
    expect(cfg.url).toBe("https://ejemplo.supabase.co");
    expect(cfg.anonKey).toBe("clave-anon-ficticia");
  });

  it("falla con mensaje claro si falta NEXT_PUBLIC_SUPABASE_URL", () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    expect(() => getSupabaseConfig()).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
    process.env.NEXT_PUBLIC_SUPABASE_URL = urlOriginal;
  });

  it("falla si NEXT_PUBLIC_SUPABASE_URL no es una URL válida", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "no-es-url";
    expect(() => getSupabaseConfig()).toThrow(/URL válida/);
    process.env.NEXT_PUBLIC_SUPABASE_URL = urlOriginal;
  });

  it("falla si NEXT_PUBLIC_SUPABASE_ANON_KEY está vacía sin exponer valores", () => {
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "";
    expect(() => getSupabaseConfig()).toThrow(/NEXT_PUBLIC_SUPABASE_ANON_KEY/);
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = keyOriginal;
  });
});

describe("getCurrentUser / getCurrentProfile / requireRole", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://ejemplo.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "clave-anon-ficticia";
  });

  it("usuario anónimo → getCurrentUser y getCurrentProfile retornan null", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

    expect(await getCurrentUser()).toBeNull();
    expect(await getCurrentProfile()).toBeNull();
    expect(await requireRole("administrador")).toEqual({
      autorizado: false,
      motivo: "no_autenticado",
    });
  });

  it("sesión expirada (JWT error) → retorna null y no autoriza", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: null },
      error: { message: "JWT expired" },
    });

    expect(await getCurrentUser()).toBeNull();
    expect(await getCurrentProfile()).toBeNull();
    expect(await requireRole("usuario")).toEqual({
      autorizado: false,
      motivo: "no_autenticado",
    });
  });

  it("perfil inexistente en public.perfiles → getCurrentProfile retorna null y motivo sin_perfil", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-123", email: "test@ejemplo.com" } },
      error: null,
    });
    mockMaybeSingle.mockResolvedValue({ data: null, error: null });

    expect(await getCurrentUser()).not.toBeNull();
    expect(await getCurrentProfile()).toBeNull();
    expect(await requireRole("usuario")).toEqual({
      autorizado: false,
      motivo: "sin_perfil",
    });
  });

  it("perfil ausente en la consulta directa → la RPC lo crea y getCurrentProfile lo retorna", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "u-rpc", email: "rpc@ejemplo.com" } },
      error: null,
    });
    mockMaybeSingle.mockResolvedValue({ data: null, error: null });
    mockRpc.mockResolvedValueOnce({
      data: {
        id: "u-rpc",
        correo: "rpc@ejemplo.com",
        nombre: null,
        rol: "usuario",
        id_productor: null,
      },
      error: null,
    });

    await expect(getCurrentProfile()).resolves.toMatchObject({
      id: "u-rpc",
      rol: "usuario",
    });
  });

  it("perfil con activo=false → sin acceso aunque el token siga vigente", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-inactivo", email: "inactivo@ejemplo.com" } },
      error: null,
    });
    mockMaybeSingle.mockResolvedValue({
      data: {
        id: "user-inactivo",
        correo: "inactivo@ejemplo.com",
        nombre: "Cuenta inactiva",
        rol: "usuario",
        id_productor: null,
        activo: false,
      },
      error: null,
    });

    expect(await getCurrentProfile()).toBeNull();
    expect(await requireRole("usuario")).toEqual({
      autorizado: false,
      motivo: "sin_perfil",
    });
  });

  it("rol incorrecto → requireRole rechaza con motivo rol_incorrecto", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-123", email: "prod@ejemplo.com" } },
      error: null,
    });
    mockMaybeSingle.mockResolvedValue({
      data: {
        id: "user-123",
        correo: "prod@ejemplo.com",
        nombre: "Productor Ejemplo",
        rol: "usuario",
        id_productor: 5,
      },
      error: null,
    });

    expect(await requireRole("administrador")).toEqual({
      autorizado: false,
      motivo: "rol_incorrecto",
    });
    const accesoUsuario = await requireRole("usuario");
    expect(accesoUsuario.autorizado).toBe(true);
  });
});

describe("resolverDestinoPostLogin — rol verificado siempre en servidor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://ejemplo.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "clave-anon-ficticia";
  });

  it("cuenta email con rol usuario que pide /admin/dashboard → redirige a /usuario/dashboard", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "u-email", email: "prod@ejemplo.com" } },
      error: null,
    });
    mockMaybeSingle.mockResolvedValue({
      data: {
        id: "u-email",
        correo: "prod@ejemplo.com",
        nombre: "Productor",
        rol: "usuario",
        id_productor: null,
      },
      error: null,
    });

    const res = await resolverDestinoPostLogin("/admin/dashboard");
    expect(res).toEqual({
      autenticado: true,
      rol: "usuario",
      destino: "/usuario/dashboard",
    });
  });

  it("cuenta con rol administrador → redirige a /admin/dashboard", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "a-email", email: "admin@ejemplo.com" } },
      error: null,
    });
    mockMaybeSingle.mockResolvedValue({
      data: {
        id: "a-email",
        correo: "admin@ejemplo.com",
        nombre: "Admin",
        rol: "administrador",
        id_productor: null,
      },
      error: null,
    });

    const res = await resolverDestinoPostLogin(null);
    expect(res).toEqual({
      autenticado: true,
      rol: "administrador",
      destino: "/admin/dashboard",
    });
  });
});

describe("proxy.ts — guard de rutas SSR y bloqueo de acceso directo por URL", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://ejemplo.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "clave-anon-ficticia";
  });

  it("usuario anónimo en /admin/dashboard → redirige a /login?next=%2Fadmin%2Fdashboard", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

    const req = new NextRequest("http://localhost:3000/admin/dashboard");
    const res = await proxy(req);

    expect(res.status).toBe(307);
    const location = res.headers.get("location") ?? "";
    expect(location).toContain("/login?next=%2Fadmin%2Fdashboard");
  });

  it("sesión expirada en /usuario/cargas → redirige a /login con next y error=sesion_expirada", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: null },
      error: { message: "Token expired" },
    });

    const req = new NextRequest("http://localhost:3000/usuario/cargas");
    const res = await proxy(req);

    expect(res.status).toBe(307);
    const location = res.headers.get("location") ?? "";
    expect(location).toContain("/login?next=%2Fusuario%2Fcargas");
    expect(location).toContain("error=sesion_expirada");
  });

  it("perfil inexistente en /admin/dashboard → redirige a /login?error=perfil_no_encontrado", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "u-sin-perfil", email: "x@ejemplo.com" } },
      error: null,
    });
    mockMaybeSingle.mockResolvedValue({ data: null, error: null });

    const req = new NextRequest("http://localhost:3000/admin/dashboard");
    const res = await proxy(req);

    expect(res.status).toBe(307);
    const location = res.headers.get("location") ?? "";
    expect(location).toContain("/login?error=perfil_no_encontrado");
  });

  it("usuario estándar escribiendo URL directa /admin/dashboard o /admin/vehiculos → bloqueado y redirigido a /usuario/dashboard", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "u-1", email: "u@ejemplo.com" } },
      error: null,
    });
    mockMaybeSingle.mockResolvedValue({ data: { rol: "usuario" }, error: null });

    for (const rutaAdmin of ["/admin/dashboard", "/admin/vehiculos", "/admin/optimizar"]) {
      const req = new NextRequest(`http://localhost:3000${rutaAdmin}`);
      const res = await proxy(req);

      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toBe("http://localhost:3000/usuario/dashboard");
    }
  });

  it("rol administrador en /admin/dashboard → permite el paso", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "a-1", email: "admin@ejemplo.com" } },
      error: null,
    });
    mockMaybeSingle.mockResolvedValue({
      data: { rol: "administrador" },
      error: null,
    });

    const req = new NextRequest("http://localhost:3000/admin/dashboard");
    const res = await proxy(req);

    expect(res.status).toBe(200);
  });
});

describe("Callback PKCE / Google OAuth y Logout (mocks)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://ejemplo.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "clave-anon-ficticia";
  });

  it("Google OAuth (cuenta nueva con rol='usuario') → redirige a /usuario/dashboard aunque next pida /admin/dashboard", async () => {
    mockExchangeCodeForSession.mockResolvedValue({
      data: { user: { id: "google-new-1", email: "nuevo@gmail.com" } },
      error: null,
    });
    mockMaybeSingle.mockResolvedValue({ data: { rol: "usuario" }, error: null });

    const req = new NextRequest(
      "http://localhost:3000/auth/callback?code=pkce-code-123&next=/admin/dashboard"
    );
    const res = await callbackGet(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/usuario/dashboard");
  });

  it("callback PKCE con cuenta administrador → redirige a /admin/dashboard", async () => {
    mockExchangeCodeForSession.mockResolvedValue({
      data: { user: { id: "admin-1", email: "admin@ejemplo.com" } },
      error: null,
    });
    mockMaybeSingle.mockResolvedValue({ data: { rol: "administrador" }, error: null });

    const req = new NextRequest(
      "http://localhost:3000/auth/callback?code=pkce-code-admin"
    );
    const res = await callbackGet(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/admin/dashboard");
  });

  it("callback PKCE recuperación de contraseña (next=/restablecer) → redirige a /restablecer", async () => {
    mockExchangeCodeForSession.mockResolvedValue({
      data: { user: { id: "u-rec", email: "u@ejemplo.com" } },
      error: null,
    });

    const req = new NextRequest(
      "http://localhost:3000/auth/callback?code=pkce-recovery&next=/restablecer"
    );
    const res = await callbackGet(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/restablecer");
  });

  it("callback sin código o con error → redirige a /login?error=oauth_error", async () => {
    const req = new NextRequest("http://localhost:3000/auth/callback");
    const res = await callbackGet(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/login?error=oauth_error");
  });

  it("POST /auth/logout → cierra sesión en Supabase y redirige a /login", async () => {
    mockSignOut.mockResolvedValue({ error: null });

    const req = new NextRequest("http://localhost:3000/auth/logout", { method: "POST" });
    const res = await logoutPost(req);

    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/login");
  });
});

describe("Política de contraseñas y seguridad de redirección", () => {
  it("acepta contraseñas simples de 6+ caracteres sin exigir mayúsculas, números ni símbolos", () => {
    expect(
      esquemaLogin.safeParse({ correo: "a@b.com", contrasena: "abcdef" }).success
    ).toBe(true);
    expect(
      esquemaRegistro.safeParse({
        nombre: "Juan Perez",
        correo: "a@b.com",
        contrasena: "abcdef",
        confirmarContrasena: "abcdef",
      }).success
    ).toBe(true);
    expect(
      esquemaRestablecer.safeParse({
        contrasena: "abcdef",
        confirmarContrasena: "abcdef",
      }).success
    ).toBe(true);
  });

  it("rechaza contraseña vacía o menor a 6 caracteres", () => {
    expect(
      esquemaLogin.safeParse({ correo: "a@b.com", contrasena: "" }).success
    ).toBe(false);
    expect(
      esquemaRegistro.safeParse({
        nombre: "Juan Perez",
        correo: "a@b.com",
        contrasena: "123",
        confirmarContrasena: "123",
      }).success
    ).toBe(false);
  });

  it("validarRutaInterna bloquea open redirects externos", () => {
    expect(validarRutaInterna("https://evil.com")).toBe("/");
    expect(validarRutaInterna("//evil.com")).toBe("/");
    expect(validarRutaInterna("/\\evil.com")).toBe("/");
    expect(validarRutaInterna("/admin\n/dashboard")).toBe("/");
    expect(validarRutaInterna("/admin/dashboard")).toBe("/admin/dashboard");
    expect(validarRutaInterna(null, "/login")).toBe("/login");
  });

  it("authErrorMessage traduce errores al español sin exponer detalles técnicos", () => {
    expect(authErrorMessage({ message: "Invalid login credentials" })).toBe(
      "Correo o contraseña incorrectos."
    );
    expect(authErrorMessage({ message: "JWT expired" })).toContain("expirado");
  });
});
