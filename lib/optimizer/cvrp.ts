export interface CvrpCarga {
  id_carga: number;
  cantidad_kg: number;
  fecha_disponible: string;
  estado: string;
}

export interface CvrpVisita {
  id_comunidad: number;
  comunidad: string;
  orden: number;
}

export interface CvrpRuta {
  id_ruta: number;
  fecha: string;
  estado: string;
  distancia_total_km: number;
  costo_total: number;
  vehiculo: {
    placa: string;
    capacidad_kg: number;
  };
  centro: {
    nombre: string;
    comunidad: string;
  };
  visitas: CvrpVisita[];
  cargas: CvrpCarga[];
}

export interface CvrpResumen {
  total_cargas: number;
  total_kg: number;
  total_visitas: number;
}

function numero(valor: number, decimales = 2): string {
  return valor.toLocaleString("es-BO", {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  });
}

function bolivianos(valor: number): string {
  return `Bs ${numero(valor)}`;
}

export function resumirCvrp(ruta: CvrpRuta): CvrpResumen {
  return {
    total_cargas: ruta.cargas.length,
    total_kg: ruta.cargas.reduce(
      (total, carga) => total + carga.cantidad_kg,
      0
    ),
    total_visitas: ruta.visitas.length,
  };
}

export function generarCvrpTxt(ruta: CvrpRuta): string {
  const resumen = resumirCvrp(ruta);
  const lineas: string[] = [];

  lineas.push("================================================================================");
  lineas.push(`AGROLOGÍSTICA INTELIGENTE — CVRP DE RUTA #${ruta.id_ruta}`);
  lineas.push("================================================================================");
  lineas.push(`Fecha:               ${ruta.fecha}`);
  lineas.push(`Estado:              ${ruta.estado.toUpperCase()}`);
  lineas.push(`Centro de acopio:    ${ruta.centro.nombre} (${ruta.centro.comunidad})`);
  lineas.push(
    `Vehículo:            ${ruta.vehiculo.placa} (capacidad ${numero(ruta.vehiculo.capacidad_kg)} kg)`
  );
  lineas.push(`Distancia total:     ${numero(ruta.distancia_total_km)} km`);
  lineas.push(`Costo total:         ${bolivianos(ruta.costo_total)}`);
  lineas.push("");
  lineas.push(
    "Nota: documento generado desde la ruta registrada; no certifica optimalidad global."
  );
  lineas.push("");

  lineas.push("1. SECUENCIA DE VISITAS");
  lineas.push("--------------------------------------------------------------------------------");
  lineas.push(`Depósito: ${ruta.centro.nombre} (${ruta.centro.comunidad})`);
  for (const visita of ruta.visitas) {
    lineas.push(
      `  ${visita.orden}. ${visita.comunidad} (comunidad ${visita.id_comunidad})`
    );
  }
  lineas.push("Regreso al depósito");
  lineas.push("");

  lineas.push("2. CARGAS ASIGNADAS");
  lineas.push("--------------------------------------------------------------------------------");
  lineas.push("ID        Kg          Fecha disp.   Estado");
  for (const carga of ruta.cargas) {
    lineas.push(
      `${String(carga.id_carga).padEnd(9)} ${numero(carga.cantidad_kg).padStart(10)}  ${carga.fecha_disponible.padEnd(13)} ${carga.estado}`
    );
  }
  lineas.push("");
  lineas.push(`Total cargas: ${resumen.total_cargas}`);
  lineas.push(`Total kg: ${numero(resumen.total_kg)}`);
  lineas.push(`Total visitas: ${resumen.total_visitas}`);
  lineas.push("");

  lineas.push("3. RESUMEN");
  lineas.push("--------------------------------------------------------------------------------");
  lineas.push(`Cargas:          ${resumen.total_cargas}`);
  lineas.push(`Demanda total:   ${numero(resumen.total_kg)} kg`);
  lineas.push(`Visitas:         ${resumen.total_visitas}`);
  lineas.push(`Distancia:       ${numero(ruta.distancia_total_km)} km`);
  lineas.push(`Costo total:     ${bolivianos(ruta.costo_total)}`);
  lineas.push("");

  return lineas.join("\n");
}

export function generarCvrpJson(ruta: CvrpRuta): string {
  return JSON.stringify(
    {
      ...ruta,
      resumen: resumirCvrp(ruta),
      nota:
        "Documento generado desde la ruta registrada; no certifica optimalidad global.",
    },
    null,
    2
  );
}
