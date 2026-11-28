/**
 * lib/optimizer/informes.ts
 *
 * Generador puro de informes técnicos (DOCX con paquete `docx` y TXT en UTF-8)
 * a partir del snapshot histórico guardado en `public.plan_optimizacion`.
 *
 * Reglas estrictas:
 * - Lee únicamente del registro histórico del plan (entrada_json / salida_json / justificacion).
 * - Nunca consulta valores actuales de otras tablas que hayan podido cambiar.
 * - Nunca inventa iteraciones ni afirma optimalidad sin prueba formal del solver.
 */

import {
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import type { EntradaSolver, SalidaSolver } from "@/lib/validations/optimizer";
import type { SalidaMILP } from "@/lib/optimizer/milp";
import {
  construirAnalisisPlan,
  type AnalisisPlanCompleto,
} from "@/lib/optimizer/analisis_plan";

export interface PlanHistoricoInforme {
  id_plan: number;
  fecha_plan: string;
  algoritmo: string;
  es_optima: boolean;
  estado?: string | null;
  creado_por?: string | null;
  creado_en?: string | null;
  aprobado_en?: string | null;
  entrada_json?: EntradaSolver | null;
  salida_json?: SalidaSolver | null;
  /** Alias alternativos por compatibilidad con snapshots históricos */
  datos_entrada_json?: EntradaSolver | null;
  resultado_json?: SalidaSolver | null;
  justificacion?: string | null;
}

function fmtBs(n: number): string {
  return `Bs ${n.toLocaleString("es-BO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function extraerSnapshot(plan: PlanHistoricoInforme): {
  entrada: EntradaSolver;
  salida: SalidaSolver;
  justificacion: string | null;
  analisis: AnalisisPlanCompleto;
} {
  const entrada = plan.entrada_json ?? plan.datos_entrada_json;
  const salida = plan.salida_json ?? plan.resultado_json;

  if (!entrada || !salida) {
    throw new Error(
      `El plan #${plan.id_plan} no contiene snapshot histórico completo (entrada_json / salida_json).`
    );
  }

  const justificacionSalida =
    "justificacion_es" in salida &&
    typeof (salida as SalidaMILP).justificacion_es === "string"
      ? (salida as SalidaMILP).justificacion_es
      : null;

  const justificacion = plan.justificacion ?? justificacionSalida ?? null;
  const analisis = construirAnalisisPlan(entrada, salida);

  return { entrada, salida, justificacion, analisis };
}

export function generarInformeTxt(plan: PlanHistoricoInforme): string {
  const { entrada, analisis, justificacion } = extraerSnapshot(plan);

  const lineas: string[] = [];
  lineas.push("================================================================================");
  lineas.push("AGROLOGÍSTICA INTELIGENTE — INFORME TÉCNICO DE PLAN DE OPTIMIZACIÓN CVRP");
  lineas.push("================================================================================");
  lineas.push(`Plan ID:             #${plan.id_plan}`);
  lineas.push(`Fecha del plan:      ${plan.fecha_plan}`);
  lineas.push(`Estado del plan:     ${(plan.estado ?? "borrador").toUpperCase()}`);
  lineas.push(`Centro de acopio:    ${entrada.deposito.nombre} (${entrada.deposito.nodo_id})`);
  lineas.push(`Creado en:           ${plan.creado_en ?? "No registrado"}`);
  lineas.push(`Aprobado en:         ${plan.aprobado_en ?? "Pendiente de aprobación"}`);
  lineas.push("");

  lineas.push("1. FORMULACIÓN MATEMÁTICA (CVRP HETEROGÉNEO / MILP)");
  lineas.push("--------------------------------------------------------------------------------");
  lineas.push(`Conjuntos del snapshot:`);
  lineas.push(`  - Depósito: 1 nodo (${entrada.deposito.nodo_id})`);
  lineas.push(`  - Comunidades con carga: ${entrada.comunidades.length} nodos`);
  lineas.push(`  - Flota disponible en snapshot: ${entrada.vehiculos.length} vehículo(s)`);
  lineas.push(`  - Arcos viales dirigidos en snapshot: ${entrada.distancias.length}`);
  lineas.push("Variables:");
  lineas.push("  - x[i,j,k] ∈ {0,1}: vehículo k recorre el arco dirigido (i -> j).");
  lineas.push("  - y[k] ∈ {0,1}: activación del vehículo k desde el depósito.");
  lineas.push("  - u[i,k] ∈ [1, N]: variable continua MTZ para orden de visita y eliminación de subciclos.");
  lineas.push("Función objetivo (minimización con costos reales del snapshot):");
  lineas.push("  min Σ_k ( costo_fijo_k * y[k] + Σ_(i,j) costo_variable_km_k * d_vial(i,j) * x[i,j,k] )");
  lineas.push(
    `  Costos totales calculados: Combustible ${fmtBs(analisis.costo_total.combustible)} + Mantenimiento ${fmtBs(analisis.costo_total.mantenimiento)} + Chofer ${fmtBs(analisis.costo_total.chofer)} + Ayudantes ${fmtBs(analisis.costo_total.ayudantes)} + Otros ${fmtBs(analisis.costo_total.otros)} = ${fmtBs(analisis.costo_total.total)}`
  );
  lineas.push("Restricciones del modelo:");
  lineas.push("  1) Cada comunidad con carga es atendida exactamente una vez.");
  lineas.push("  2) Conservación de flujo por nodo y vehículo.");
  lineas.push("  3) Salida y retorno único al depósito por vehículo activado.");
  lineas.push("  4) Capacidad vehicular: suma de demandas asignadas <= capacidad_kg del vehículo.");
  lineas.push("  5) Eliminación de subciclos MTZ entre comunidades.");
  lineas.push("  6) Uso exclusivo de arcos viales presentes en el snapshot (sin distancia euclidiana).");
  lineas.push("");

  lineas.push("2. ESTADO DEL SOLVER (HiGHS / REFERENCIA), GAP Y TIEMPO");
  lineas.push("--------------------------------------------------------------------------------");
  lineas.push(`Algoritmo:           ${analisis.algoritmo}`);
  lineas.push(`Estado del solver:   ${analisis.estado_solver}`);
  lineas.push(`Optimalidad:         ${analisis.etiqueta_optimalidad}`);
  lineas.push(
    `Gap de optimalidad:  ${analisis.gap_porcentual !== null ? `${analisis.gap_porcentual.toFixed(2)}%` : "No disponible en el snapshot"}`
  );
  lineas.push(
    `Tiempo de ejecución: ${analisis.tiempo_ms !== null ? `${analisis.tiempo_ms} ms` : "No disponible en el snapshot"}`
  );
  lineas.push("Nota de veracidad:   No se reportan iteraciones ni prueba de optimalidad no registrada en el snapshot.");
  lineas.push("");

  lineas.push("3. JUSTIFICACIÓN HISTÓRICA DEL PLAN");
  lineas.push("--------------------------------------------------------------------------------");
  lineas.push(justificacion ?? "Sin justificación textual adicional registrada en el snapshot.");
  lineas.push("");

  lineas.push("4. RUTAS GENERADAS, SECUENCIA Y DESGLOSE DE COSTOS");
  lineas.push("--------------------------------------------------------------------------------");
  if (analisis.rutas_explicadas.length === 0) {
    lineas.push("No se generaron rutas factibles en este plan.");
  } else {
    for (const r of analisis.rutas_explicadas) {
      lineas.push(`Vehículo ${r.placa} (ID ${r.id_vehiculo})`);
      lineas.push(`  - Combustible/Consumo: ${r.tipo_combustible ?? "No especificado"}${r.consumo_litros_100km ? ` (${r.consumo_litros_100km} L/100km)` : ""}`);
      lineas.push(`  - Capacidad utilizada: ${r.demanda_total_kg} kg / ${r.capacidad_kg} kg (${r.utilizacion_pct.toFixed(1)}%)`);
      lineas.push(`  - Distancia vial total: ${r.distancia_total_km.toFixed(2)} km`);
      lineas.push(`  - Secuencia (referencia mapa): ${r.secuencia_nodos.join(" -> ")}`);
      lineas.push(
        `  - Costos: Combustible ${fmtBs(r.desglose_costo.combustible)} | Mantenimiento ${fmtBs(r.desglose_costo.mantenimiento)} | Chofer ${fmtBs(r.desglose_costo.chofer)} | Ayudantes ${fmtBs(r.desglose_costo.ayudantes)} | Otros ${fmtBs(r.desglose_costo.otros)} | Total ${fmtBs(r.desglose_costo.total)}`
      );
      lineas.push("  - Tramos:");
      for (const t of r.tramos) {
        lineas.push(
          `      [${t.orden_tramo}] ${t.origen_nombre} -> ${t.destino_nombre} (${t.tipo_destino}): +${t.kg_recogidos} kg (acum ${t.kg_acumulados} kg), +${t.km_tramo.toFixed(2)} km (acum ${t.km_acumulados.toFixed(2)} km)`
        );
      }
      lineas.push("");
    }
  }

  lineas.push("5. COMPARACIÓN CON BASELINE HEURÍSTICO");
  lineas.push("--------------------------------------------------------------------------------");
  if (
    analisis.comparacion_baseline.calculable &&
    analisis.comparacion_baseline.ahorro_absoluto_bs !== null &&
    analisis.comparacion_baseline.ahorro_porcentual !== null
  ) {
    lineas.push(`Costo plan actual:   ${fmtBs(analisis.comparacion_baseline.costo_actual_bs)}`);
    lineas.push(`Costo baseline:      ${fmtBs(analisis.comparacion_baseline.costo_baseline_bs ?? 0)}`);
    lineas.push(
      `Ahorro absoluto:     ${fmtBs(analisis.comparacion_baseline.ahorro_absoluto_bs)} (${analisis.comparacion_baseline.ahorro_porcentual.toFixed(2)}%)`
    );
  } else {
    lineas.push(analisis.comparacion_baseline.nota);
  }
  lineas.push("");

  lineas.push("6. RESTRICCIONES CUMPLIDAS Y ADVERTENCIAS");
  lineas.push("--------------------------------------------------------------------------------");
  for (const rc of analisis.restricciones_cumplidas) {
    lineas.push(`  [OK] ${rc}`);
  }
  if (analisis.advertencias.length === 0) {
    lineas.push("  [INFO] Sin advertencias registradas en el snapshot.");
  } else {
    for (const adv of analisis.advertencias) {
      lineas.push(`  [AVISO] ${adv}`);
    }
  }
  lineas.push("");

  lineas.push("7. LÍMITES DEL MODELO Y CONDICIÓN DEMO");
  lineas.push("--------------------------------------------------------------------------------");
  lineas.push("- Límites: matriz vial estática capturada en el snapshot; no modela tráfico dinámico ni ventanas horarias por productor.");
  lineas.push("- Tiempo límite: si el solver alcanza el time_limit del servidor sin cerrar el gap, la solución es factible pero no probada como óptima.");
  lineas.push("- Condición DEMO: cuando el sistema opera con datos de demostración o prueba, las coordenadas, cargas y tarifas son ilustrativas y no representan operación comercial real.");
  lineas.push("================================================================================");

  return lineas.join("\r\n");
}

function celdaTexto(texto: string, negrita = false): TableCell {
  return new TableCell({
    children: [
      new Paragraph({
        children: [new TextRun({ text: texto, bold: negrita, size: 20 })],
      }),
    ],
  });
}

export async function generarInformeDocx(
  plan: PlanHistoricoInforme
): Promise<Buffer> {
  const { entrada, analisis, justificacion } = extraerSnapshot(plan);

  const hijos: (Paragraph | Table)[] = [
    new Paragraph({
      text: "AgroLogística Inteligente — Informe Técnico de Optimización CVRP",
      heading: HeadingLevel.TITLE,
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: `Plan #${plan.id_plan} · Fecha: ${plan.fecha_plan} · Estado: ${(plan.estado ?? "borrador").toUpperCase()} · Centro de acopio: ${entrada.deposito.nombre}`,
          bold: true,
        }),
      ],
    }),
    new Paragraph({
      text: `Snapshot creado en: ${plan.creado_en ?? "No registrado"} · Aprobado en: ${plan.aprobado_en ?? "Pendiente de aprobación"}`,
    }),

    new Paragraph({
      text: "1. Formulación matemática (CVRP heterogéneo / MILP)",
      heading: HeadingLevel.HEADING_1,
    }),
    new Paragraph({
      text: `Snapshot histórico: 1 depósito (${entrada.deposito.nodo_id}), ${entrada.comunidades.length} comunidades con carga, ${entrada.vehiculos.length} vehículos disponibles y ${entrada.distancias.length} arcos viales dirigidos.`,
    }),
    new Paragraph({
      text: "Variables de decisión: x[i,j,k] ∈ {0,1} (arco dirigido i→j recorrido por vehículo k), y[k] ∈ {0,1} (uso del vehículo k) y u[i,k] ∈ [1, N] (variables continuas MTZ anti-subciclo).",
    }),
    new Paragraph({
      text: `Función objetivo (costos reales del snapshot): minimizar costos fijos (chofer + ayudantes + otros) más costos variables por km vial (combustible + mantenimiento). Total calculado: Combustible ${fmtBs(analisis.costo_total.combustible)}, Mantenimiento ${fmtBs(analisis.costo_total.mantenimiento)}, Chofer ${fmtBs(analisis.costo_total.chofer)}, Ayudantes ${fmtBs(analisis.costo_total.ayudantes)}, Otros ${fmtBs(analisis.costo_total.otros)} → Total ${fmtBs(analisis.costo_total.total)}.`,
    }),
    new Paragraph({
      text: "Restricciones: visita única por comunidad con carga, conservación de flujo, salida y retorno al depósito, capacidad máxima por vehículo, eliminación de subciclos MTZ y uso exclusivo de distancias viales del snapshot.",
    }),

    new Paragraph({
      text: "2. Estado del solver, gap y tiempo",
      heading: HeadingLevel.HEADING_1,
    }),
    new Paragraph({
      text: `Algoritmo: ${analisis.algoritmo} · Status: ${analisis.estado_solver} · Optimalidad: ${analisis.etiqueta_optimalidad}`,
    }),
    new Paragraph({
      text: `Gap de optimalidad: ${analisis.gap_porcentual !== null ? `${analisis.gap_porcentual.toFixed(2)}%` : "No disponible"} · Tiempo de ejecución: ${analisis.tiempo_ms !== null ? `${analisis.tiempo_ms} ms` : "No disponible"}`,
    }),
    new Paragraph({
      text: "Nota de veracidad: este informe no inventa número de iteraciones ni afirma optimalidad si el solver no la probó en el snapshot.",
    }),

    new Paragraph({
      text: "3. Justificación histórica",
      heading: HeadingLevel.HEADING_1,
    }),
    new Paragraph({
      text: justificacion ?? "Sin justificación textual adicional registrada en el snapshot.",
    }),

    new Paragraph({
      text: "4. Rutas, secuencia geográfica y tabla de tramos",
      heading: HeadingLevel.HEADING_1,
    }),
  ];

  if (analisis.rutas_explicadas.length === 0) {
    hijos.push(
      new Paragraph({
        text: "No existen rutas factibles registradas en este plan.",
      })
    );
  } else {
    for (const r of analisis.rutas_explicadas) {
      hijos.push(
        new Paragraph({
          text: `Vehículo ${r.placa} — ${r.demanda_total_kg} kg / ${r.capacidad_kg} kg (${r.utilizacion_pct.toFixed(1)}%) · ${r.distancia_total_km.toFixed(2)} km`,
          heading: HeadingLevel.HEADING_2,
        }),
        new Paragraph({
          text: `Secuencia (referencia mapa): ${r.secuencia_nodos.join(" → ")}`,
        }),
        new Paragraph({
          text: `Desglose: Combustible ${fmtBs(r.desglose_costo.combustible)} · Mantenimiento ${fmtBs(r.desglose_costo.mantenimiento)} · Chofer ${fmtBs(r.desglose_costo.chofer)} · Ayudantes ${fmtBs(r.desglose_costo.ayudantes)} · Otros ${fmtBs(r.desglose_costo.otros)} · Total ${fmtBs(r.desglose_costo.total)}`,
        })
      );
    }

    hijos.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              celdaTexto("Vehículo", true),
              celdaTexto("Tramo", true),
              celdaTexto("Origen → Destino", true),
              celdaTexto("Recogido (kg)", true),
              celdaTexto("Tramo (km)", true),
              celdaTexto("Acumulado (km)", true),
            ],
          }),
          ...analisis.tramos_globales.map(
            (t) =>
              new TableRow({
                children: [
                  celdaTexto(t.placa),
                  celdaTexto(String(t.orden_tramo)),
                  celdaTexto(`${t.origen_nombre} → ${t.destino_nombre}`),
                  celdaTexto(String(t.kg_recogidos)),
                  celdaTexto(t.km_tramo.toFixed(2)),
                  celdaTexto(t.km_acumulados.toFixed(2)),
                ],
              })
          ),
        ],
      })
    );
  }

  hijos.push(
    new Paragraph({
      text: "5. Comparación con baseline heurístico",
      heading: HeadingLevel.HEADING_1,
    }),
    new Paragraph({
      text:
        analisis.comparacion_baseline.calculable &&
        analisis.comparacion_baseline.ahorro_absoluto_bs !== null &&
        analisis.comparacion_baseline.ahorro_porcentual !== null
          ? `Costo actual: ${fmtBs(analisis.comparacion_baseline.costo_actual_bs)} · Baseline: ${fmtBs(analisis.comparacion_baseline.costo_baseline_bs ?? 0)} · Ahorro: ${fmtBs(analisis.comparacion_baseline.ahorro_absoluto_bs)} (${analisis.comparacion_baseline.ahorro_porcentual.toFixed(2)}%)`
          : analisis.comparacion_baseline.nota,
    }),

    new Paragraph({
      text: "6. Restricciones cumplidas y advertencias",
      heading: HeadingLevel.HEADING_1,
    }),
    ...analisis.restricciones_cumplidas.map(
      (rc) => new Paragraph({ text: `• [OK] ${rc}` })
    ),
    ...(analisis.advertencias.length > 0
      ? analisis.advertencias.map(
          (adv) => new Paragraph({ text: `• [AVISO] ${adv}` })
        )
      : [new Paragraph({ text: "• Sin advertencias registradas en el snapshot." })]),

    new Paragraph({
      text: "7. Límites del modelo y condición DEMO",
      heading: HeadingLevel.HEADING_1,
    }),
    new Paragraph({
      text: "• Límites: matriz vial estática capturada al momento del snapshot; no contempla congestión en tiempo real ni ventanas horarias dinámicas.",
    }),
    new Paragraph({
      text: "• Condición DEMO: los datos del entorno de demostración (coordenadas, cargas, precios y vehículos de ejemplo) son ilustrativos y no equivalen a operación comercial real.",
    })
  );

  const doc = new Document({
    sections: [{ children: hijos }],
  });

  return Packer.toBuffer(doc);
}
