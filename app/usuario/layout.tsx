import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { BotonSoporteWhatsapp } from "@/components/layout/BotonSoporteWhatsapp";
import { ShellRol } from "@/components/layout/ShellRol";
import { NAVEGACION_USUARIO } from "@/lib/navegacion";
import { getCurrentProfile } from "@/lib/auth";

export default async function UsuarioLayout({ children }: { children: ReactNode }) {
  const perfil = await getCurrentProfile();

  if (!perfil) {
    redirect("/login?next=/usuario/dashboard");
  }
  if (perfil.rol !== "usuario") {
    redirect("/admin/dashboard");
  }

  return (
    <>
      <ShellRol
        rol={perfil.rol}
        elementos={NAVEGACION_USUARIO}
        nombreUsuario={perfil.nombre ?? perfil.correo}
        imagenFondo="/usuario.png"
      >
        {children}
      </ShellRol>
      <BotonSoporteWhatsapp nombre={perfil.nombre} correo={perfil.correo} />
    </>
  );
}
