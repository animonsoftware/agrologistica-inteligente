"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Building2,
  Calendar,
  Coins,
  History,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  MapPin,
  Menu,
  Package,
  Route,
  Settings,
  Sprout,
  Truck,
  UserRound,
  Users,
  Waypoints,
  X,
} from "lucide-react";
import { EmblemaCastana } from "@/components/ui/EmblemaCastana";
import type { ItemNavegacion } from "@/lib/navegacion";
import type { RolUsuario } from "@/lib/types/dominio";

interface ShellRolProps {
  rol: RolUsuario;
  elementos: ItemNavegacion[];
  children: ReactNode;
  nombreUsuario?: string | null;
  imagenFondo?: string;
}

function IconoNavegacion({ icono }: { icono: ItemNavegacion["icono"] }) {
  const clase = "h-4 w-4 shrink-0";
  switch (icono) {
    case "dashboard":
      return <LayoutDashboard className={clase} aria-hidden="true" />;
    case "comunidades":
      return <MapPin className={clase} aria-hidden="true" />;
    case "centros":
      return <Building2 className={clase} aria-hidden="true" />;
    case "productores":
      return <Users className={clase} aria-hidden="true" />;
    case "temporadas":
      return <Calendar className={clase} aria-hidden="true" />;
    case "vehiculos":
      return <Truck className={clase} aria-hidden="true" />;
    case "distancias":
      return <Waypoints className={clase} aria-hidden="true" />;
    case "costos":
      return <Coins className={clase} aria-hidden="true" />;
    case "cargas":
      return <Package className={clase} aria-hidden="true" />;
    case "optimizar":
      return <Route className={clase} aria-hidden="true" />;
    case "rutas":
      return <MapIcon className={clase} aria-hidden="true" />;
    case "planes":
      return <History className={clase} aria-hidden="true" />;
    case "reportes":
      return <BarChart3 className={clase} aria-hidden="true" />;
    case "administracion":
      return <Settings className={clase} aria-hidden="true" />;
    case "historial":
      return <History className={clase} aria-hidden="true" />;
    case "perfil":
      return <UserRound className={clase} aria-hidden="true" />;
  }
}

export function ShellRol({
  rol,
  elementos,
  children,
  nombreUsuario,
  imagenFondo,
}: ShellRolProps) {
  const pathname = usePathname();
  const [menuAbierto, setMenuAbierto] = useState(false);

  const etiquetaRol =
    rol === "administrador" ? "Administrador / Acopio" : "Productor / Usuario";

  const contenidoNav = (
    <nav aria-label="Navegación principal" className="flex flex-1 flex-col gap-1 p-3">
      {elementos.map((item) => {
        const activo =
          pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMenuAbierto(false)}
            className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf ${
              activo
                ? "bg-forest text-white"
                : "text-forest-dark hover:bg-forest/10"
            }`}
          >
            <IconoNavegacion icono={item.icono} />
            <span className="min-w-0 break-words">{item.etiqueta}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen min-w-0 flex-col bg-cream lg:flex-row">
      {/* Barra superior móvil */}
      <header className="flex items-center justify-between border-b border-forest/15 bg-white px-4 py-3 lg:hidden">
        <Link
          href={rol === "administrador" ? "/admin/dashboard" : "/usuario/dashboard"}
          className="flex items-center gap-2 font-bold text-forest-dark"
        >
          <Sprout className="h-5 w-5 text-leaf" aria-hidden="true" />
          <span>AgroLogística</span>
        </Link>
        <button
          type="button"
          onClick={() => setMenuAbierto((prev) => !prev)}
          aria-expanded={menuAbierto}
          aria-label={menuAbierto ? "Cerrar menú" : "Abrir menú"}
          className="rounded-lg border border-forest/20 p-2 text-forest-dark hover:bg-forest/5 focus-visible:outline-2 focus-visible:outline-leaf"
        >
          {menuAbierto ? (
            <X className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Menu className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </header>

      {/* Menú móvil desplegable */}
      {menuAbierto ? (
        <div className="border-b border-forest/15 bg-white lg:hidden">
          <div className="border-b border-forest/10 px-4 py-2 text-xs font-medium text-forest/75">
            Rol: {etiquetaRol}
          </div>
          {contenidoNav}
          <div className="border-t border-forest/10 p-3">
            <form action="/auth/logout" method="post">
              <button
                type="submit"
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-forest-dark hover:bg-forest/10"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Cerrar sesión</span>
              </button>
            </form>
          </div>
        </div>
      ) : null}

      {/* Sidebar escritorio */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-forest/15 bg-white lg:flex xl:w-64">
        <div className="flex items-center gap-2.5 border-b border-forest/15 px-5 py-4">
          <EmblemaCastana className="h-8 w-8 shrink-0" />
          <div>
            <p className="text-sm font-bold leading-tight text-forest-dark">
              AgroLogística
            </p>
            <p className="text-[11px] font-medium text-castana">Castaña · Riberalta</p>
          </div>
        </div>

        <div className="border-b border-forest/10 px-5 py-2.5 space-y-0.5">
          <span className="inline-flex rounded-full bg-forest/10 px-2.5 py-0.5 text-xs font-medium text-forest-dark">
            {etiquetaRol}
          </span>
          {nombreUsuario ? (
            <p className="truncate text-xs text-forest/60 px-0.5">{nombreUsuario}</p>
          ) : null}
        </div>

        <div className="flex-1 overflow-y-auto">{contenidoNav}</div>

        <div className="border-t border-forest/15 p-3">
          <form action="/auth/logout" method="post">
            <button
              type="submit"
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-forest-dark hover:bg-forest/10"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Cerrar sesión</span>
            </button>
          </form>
        </div>
      </aside>

      {/* Contenido principal */}
      <main className="relative min-w-0 flex-1 overflow-hidden p-4 sm:p-6 lg:p-8">
        {imagenFondo ? (
          <>
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-cover bg-center bg-fixed"
              style={{ backgroundImage: `url('${imagenFondo}')` }}
            />
            <div aria-hidden="true" className="absolute inset-0 bg-cream/50" />
          </>
        ) : null}
        <div className="relative z-10 mx-auto w-full max-w-6xl min-w-0 space-y-6">
          {children}
        </div>
      </main>
    </div>
  );
}
