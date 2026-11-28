import Link from "next/link";
import { EstadoVacio } from "@/components/ui/EstadoVacio";

export default function NotFound() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center p-6">
      <div className="w-full max-w-lg">
        <EstadoVacio
          titulo="Página no encontrada (404)"
          mensaje="La ruta solicitada no existe o fue movida."
          accion={
            <Link
              href="/"
              className="inline-flex rounded-lg bg-forest px-4 py-2 text-sm font-semibold text-white hover:bg-forest-dark"
            >
              Volver al inicio
            </Link>
          }
        />
      </div>
    </div>
  );
}
