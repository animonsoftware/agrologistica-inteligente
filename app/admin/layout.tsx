import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { ShellRol } from "@/components/layout/ShellRol";
import { NAVEGACION_ADMIN } from "@/lib/navegacion";
import { getCurrentProfile } from "@/lib/auth";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const perfil = await getCurrentProfile();

  if (!perfil) {
    redirect("/login?next=/admin/dashboard");
  }
  if (perfil.rol !== "administrador") {
    redirect("/usuario/dashboard");
  }

  return (
    <ShellRol
      rol={perfil.rol}
      elementos={NAVEGACION_ADMIN}
      nombreUsuario={perfil.nombre ?? perfil.correo}
      imagenFondo="/admin.png"
    >
      {children}
    </ShellRol>
  );
}
