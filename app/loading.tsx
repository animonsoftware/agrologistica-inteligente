import { EstadoCarga } from "@/components/ui/EstadoCarga";

export default function Loading() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="w-full max-w-md">
        <EstadoCarga mensaje="Cargando módulo..." />
      </div>
    </div>
  );
}
