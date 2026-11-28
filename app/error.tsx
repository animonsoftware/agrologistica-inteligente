"use client";

import { useEffect } from "react";
import { AlertaEstado } from "@/components/ui/AlertaEstado";

export default function GlobalError({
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
    <div className="flex min-h-[60vh] flex-col items-center justify-center p-6">
      <div className="w-full max-w-lg space-y-4">
        <AlertaEstado
          tipo="error"
          titulo="Ocurrió un error inesperado"
          mensaje="No pudimos completar la operación solicitada. Intenta nuevamente."
        />
        <button
          type="button"
          onClick={reset}
          className="rounded-lg bg-forest px-4 py-2 text-sm font-semibold text-white hover:bg-forest-dark"
        >
          Reintentar
        </button>
      </div>
    </div>
  );
}
