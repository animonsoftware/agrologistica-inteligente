import { AlertCircle, CheckCircle2, Info, AlertTriangle } from "lucide-react";

type TipoAlerta = "info" | "exito" | "advertencia" | "error";

interface AlertaEstadoProps {
  tipo: TipoAlerta;
  titulo: string;
  mensaje: string;
}

const ESTILOS_ALERTA: Record<TipoAlerta, string> = {
  info: "border-forest/20 bg-forest/5 text-forest-dark",
  exito: "border-leaf/30 bg-leaf/10 text-forest-dark",
  advertencia: "border-amber-300 bg-amber-50 text-amber-950",
  error: "border-red-300 bg-red-50 text-red-950",
};

function IconoAlerta({ tipo }: { tipo: TipoAlerta }) {
  switch (tipo) {
    case "exito":
      return <CheckCircle2 className="h-5 w-5 shrink-0 text-leaf" aria-hidden="true" />;
    case "advertencia":
      return <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />;
    case "error":
      return <AlertCircle className="h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />;
    default:
      return <Info className="h-5 w-5 shrink-0 text-forest" aria-hidden="true" />;
  }
}

export function AlertaEstado({ tipo, titulo, mensaje }: AlertaEstadoProps) {
  return (
    <div
      role={tipo === "error" ? "alert" : "status"}
      className={`flex items-start gap-3 rounded-xl border px-4 py-3.5 text-sm ${ESTILOS_ALERTA[tipo]}`}
    >
      <IconoAlerta tipo={tipo} />
      <div>
        <p className="font-semibold">{titulo}</p>
        <p className="mt-0.5 opacity-90">{mensaje}</p>
      </div>
    </div>
  );
}
