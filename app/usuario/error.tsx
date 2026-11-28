"use client";

import { useEffect } from "react";
import { AlertaEstado } from "@/components/ui/AlertaEstado";

export default function UsuarioError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    void error;
  }, [error]);

  return (
    <div className="space-y-4">
      <AlertaEstado
        tipo="error"
        titulo="Error en el panel de usuario"
        mensaje="No pudimos cargar tu información. Intenta nuevamente."
      />
      <button
        type="button"
        onClick={reset}
        className="rounded-lg bg-forest px-4 py-2 text-sm font-semibold text-white hover:bg-forest-dark"
      >
        Reintentar
      </button>
    </div>
  );
}
