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

export interface CvrpTramo {
  desde_id: number;
  desde: string;
  hasta_id: number;
  hasta: string;
  distancia_km: number;
}

export interface CvrpNodo {
  id_comunidad: number;
  nombre: string;
  orden: number;
  demanda_kg: number;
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
    costo_por_km?: number;
  };
  centro: {
    nombre: string;
    comunidad: string;
    id_comunidad?: number;
  };
  visitas: CvrpVisita[];
  cargas: CvrpCarga[];
  tramos?: CvrpTramo[];
  nodos?: CvrpNodo[];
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

function redondear2(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}

function conjunto(nodos: CvrpNodo[], visitas: CvrpVisita[]): string {
  if (nodos.length > 0) {
    return `{${nodos
      .slice()
      .sort((a, b) => a.orden - b.orden)
      .map((n) => n.orden)
      .join(", ")}}`;
  }
  if (visitas.length > 0) {
    return `{0, ${visitas
      .slice()
      .sort((a, b) => a.orden - b.orden)
      .map((v) => v.orden)
      .join(", ")}}`;
  }
  return "{0}";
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

  const nodos = ruta.nodos ?? [];
  const tramos = ruta.tramos ?? [];
  const cantidadVisitas =
    nodos.length > 0 ? nodos.length - 1 : ruta.visitas.length;
  const demandaTotal =
    nodos.length > 0 ? nodos.reduce((total, n) => total + n.demanda_kg, 0) : resumen.total_kg;
  const costoPorKm =
    ruta.distancia_total_km > 0
      ? redondear2(ruta.costo_total / ruta.distancia_total_km)
      : redondear2(ruta.vehiculo.costo_por_km ?? 0);

  lineas.push(
    "4. FORMULACIÓN MATEMÁTICA (PROGRAMACIÓN LINEAL ENTERA MIXTA - CVRP)"
  );
  lineas.push("--------------------------------------------------------------------------------");
  lineas.push(
    "Modelo de referencia construido con los datos de esta ruta; no certifica optimalidad global."
  );
  lineas.push("");

  lineas.push("Conjuntos e índices");
  lineas.push(
    `  N = {0, 1, ..., ${cantidadVisitas}}  (0 = depósito; 1..${cantidadVisitas} = comunidades visitadas)`
  );
  lineas.push(`  N = ${conjunto(nodos, ruta.visitas)}`);
  lineas.push("  A = {(i, j) : i, j ∈ N, i ≠ j}  (arcos dirigidos)");
  lineas.push("");

  lineas.push("Nodos y demanda");
  lineas.push("  i   Tipo        Comunidad                                  q_i (kg)");
  if (nodos.length > 0) {
    for (const nodo of nodos.slice().sort((a, b) => a.orden - b.orden)) {
      const esDeposito = nodo.orden === 0;
      const tipo = (esDeposito ? "Depósito" : "Visita").padEnd(10);
      const nombre = (
        esDeposito ? `${nodo.nombre} (${ruta.centro.nombre})` : nodo.nombre
      ).padEnd(40);
      lineas.push(
        `  ${String(nodo.orden).padEnd(3)} ${tipo}  ${nombre} ${numero(nodo.demanda_kg).padStart(12)}`
      );
    }
  } else {
    lineas.push("  (sin desglose de nodos disponible en el registro)");
  }
  lineas.push(`  Demanda total Σ q_i = ${numero(demandaTotal)} kg`);
  lineas.push("");

  lineas.push("Parámetros de la instancia");
  lineas.push(
    `  Q    = capacidad del vehículo ${ruta.vehiculo.placa} = ${numero(ruta.vehiculo.capacidad_kg)} kg`
  );
  lineas.push("  q_i  = demanda del nodo i (kg)");
  lineas.push("  d_ij = distancia vial del arco (i, j) en km (matriz de distancias)");
  lineas.push("  c_ij = costo del arco (i, j) = c · d_ij");
  lineas.push(
    `  c    = costo medio por km de la ruta = ${bolivianos(ruta.costo_total)} / ${numero(ruta.distancia_total_km)} km = ${bolivianos(costoPorKm)}/km`
  );
  lineas.push("");

  lineas.push("Matriz de distancias y costos de la secuencia");
  lineas.push("  Arco i → j     d_ij (km)      c_ij (Bs)");
  const indicePorComunidad = new Map<number, number>(
    nodos.map((nodo) => [nodo.id_comunidad, nodo.orden] as const)
  );
  let sumaDistancia = 0;
  let sumaCosto = 0;
  let arcosSinDistancia = 0;
  for (const tramo of tramos) {
    const tieneDistancia = tramo.distancia_km > 0;
    const costoTramo = tieneDistancia
      ? redondear2(costoPorKm * tramo.distancia_km)
      : 0;
    if (tieneDistancia) {
      sumaDistancia += tramo.distancia_km;
      sumaCosto += costoTramo;
    } else {
      arcosSinDistancia += 1;
    }
    const i = indicePorComunidad.get(tramo.desde_id) ?? tramo.desde_id;
    const j = indicePorComunidad.get(tramo.hasta_id) ?? tramo.hasta_id;
    const distanciaTexto = tieneDistancia
      ? numero(tramo.distancia_km)
      : "—";
    const costoTexto = tieneDistancia ? bolivianos(costoTramo) : "—";
    lineas.push(
      `  ${`${i} → ${j}`.padEnd(12)} ${distanciaTexto.padStart(12)} ${costoTexto.padStart(14)}`
    );
  }
  if (tramos.length > 0) {
    lineas.push(
      `  ${"Suma".padEnd(12)} ${numero(redondear2(sumaDistancia)).padStart(12)} ${bolivianos(redondear2(sumaCosto)).padStart(14)}`
    );
    if (arcosSinDistancia > 0) {
      lineas.push(
        `  Nota: ${arcosSinDistancia} arco(s) sin distancia registrada en la matriz.`
      );
    }
    if (Math.abs(sumaDistancia - ruta.distancia_total_km) > 0.01) {
      lineas.push(
        `  Nota: la suma de arcos (${numero(redondear2(sumaDistancia))} km) difiere de la distancia total registrada (${numero(ruta.distancia_total_km)} km).`
      );
    }
  } else {
    lineas.push("  (sin matriz de arcos disponible en el registro)");
  }
  lineas.push("");

  lineas.push("Variables de decisión");
  lineas.push("  x_ij ∈ {0, 1} : 1 si el vehículo viaja de i a j; 0 en otro caso.");
  lineas.push("  u_i ≥ 0       : carga acumulada al visitar el nodo i (auxiliar MTZ).");
  lineas.push("");

  lineas.push("Función objetivo");
  lineas.push("  min Z = Σ_i Σ_j c_ij · x_ij");
  lineas.push(
    `  Secuencia registrada: Z = ${bolivianos(ruta.costo_total)} (${numero(ruta.distancia_total_km)} km)`
  );
  const tramosConDistancia = tramos.filter((t) => t.distancia_km > 0);
  if (tramosConDistancia.length > 0) {
    const detalle = tramosConDistancia
      .map((t) => bolivianos(redondear2(costoPorKm * t.distancia_km)))
      .join(" + ");
    lineas.push(
      `  Cálculo sustituido: Z = ${detalle} = ${bolivianos(redondear2(sumaCosto))}`
    );
  }
  lineas.push("");

  const cumpleCapacidad = demandaTotal <= ruta.vehiculo.capacidad_kg;
  lineas.push("Restricciones");
  lineas.push("  1) Salida y entrada única por nodo visitado:");
  lineas.push("       Σ_j x_ij = 1   para todo i ∈ N");
  lineas.push("       Σ_i x_ij = 1   para todo j ∈ N");
  lineas.push("  2) Conservación de flujo en el depósito:");
  lineas.push("       Σ_j x_0j = 1   (una salida del centro de acopio)");
  lineas.push("       Σ_i x_i0 = 1   (un regreso al centro de acopio)");
  lineas.push("  3) Capacidad del vehículo:");
  lineas.push("       Σ_i q_i ≤ Q");
  lineas.push(
    `       Validación de la instancia: ${numero(demandaTotal)} kg ≤ ${numero(ruta.vehiculo.capacidad_kg)} kg  ${cumpleCapacidad ? "✓" : "✗ (excede la capacidad)"}`
  );
  lineas.push("  4) Eliminación de sub-tours (MTZ):");
  lineas.push("       u_i - u_j + Q · x_ij ≤ Q - q_j   para todo i ≠ j");
  lineas.push("       q_i ≤ u_i ≤ Q   para todo nodo visitado i");
  lineas.push("");
  lineas.push(
    "Nota: la ruta registrada es una solución factible del modelo; la formulación permite"
  );
  lineas.push(
    "verificar capacidad y continuidad, no demostrar optimalidad global."
  );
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
