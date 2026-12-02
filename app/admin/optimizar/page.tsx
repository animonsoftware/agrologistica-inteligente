import { redirect } from "next/navigation";

/**
 * La planificación de rutas corresponde al productor, dueño de sus cargas.
 * El administrador solo supervisa el resultado desde /admin/rutas y /admin/planes.
 */
export default function OptimizarPage() {
  redirect("/admin/dashboard");
}
