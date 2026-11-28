import type {
  EntradaSolver,
  SalidaSolver,
} from "@/lib/validations/optimizer";
import { GrafoVialDirigido } from "@/lib/optimizer/grafo";
import { calcularCostoRuta, redondear2 } from "@/lib/optimizer/costos";

export interface ResultadoValidacionPlan {
  valido: boolean;
  errores: string[];
}

/**
 * Valida un plan generado antes de persistirlo en Supabase:
 * - Capacidad por vehículo
 * - Unicidad de comunidad por ruta y un viaje por vehículo
 * - Coherencia de distancia_total_km y costo_total contra la matriz vial
 */
export function validarPlanAntesDePersistir(
  entrada: EntradaSolver,
  salida: SalidaSolver
): ResultadoValidacionPlan {
  const errores: string[] = [];
  const mapaVehiculos = new Map(
    entrada.vehiculos.map((v) => [v.id_vehiculo, v])
  );
  const mapaComunidades = new Map(
    entrada.comunidades.map((c) => [c.id_comunidad, c])
  );
  const grafo = new GrafoVialDirigido(entrada.deposito, entrada.distancias);
  const vehiculosEnPlan = new Set<number>();

  for (const ruta of salida.rutas) {
    if (vehiculosEnPlan.has(ruta.id_vehiculo)) {
      errores.push(
        `El vehículo ${ruta.id_vehiculo} aparece asignado a más de una ruta en la fecha ${ruta.fecha}.`
      );
    }
    vehiculosEnPlan.add(ruta.id_vehiculo);

    const vehiculo = mapaVehiculos.get(ruta.id_vehiculo);
    if (!vehiculo) {
      errores.push(`Vehículo inexistente en entrada: ${ruta.id_vehiculo}.`);
      continue;
    }

    if (ruta.demanda_total_kg > vehiculo.capacidad_kg + 1e-6) {
      errores.push(
        `La ruta del vehículo ${vehiculo.placa} excede su capacidad (${ruta.demanda_total_kg} kg > ${vehiculo.capacidad_kg} kg).`
      );
    }

    const visitadas = new Set<number>();
    let demandaRecalculada = 0;
    const nodosComunidad = [];

    for (const idComunidad of ruta.secuencia_comunidades) {
      if (visitadas.has(idComunidad)) {
        errores.push(
          `Comunidad ${idComunidad} duplicada en la ruta del vehículo ${vehiculo.placa}.`
        );
      }
      visitadas.add(idComunidad);

      const com = mapaComunidades.get(idComunidad);
      if (!com) {
        errores.push(`Comunidad ${idComunidad} no existe en el snapshot.`);
        continue;
      }
      demandaRecalculada += com.demanda_kg;
      nodosComunidad.push(com);
    }

    if (Math.abs(demandaRecalculada - ruta.demanda_total_kg) > 0.05) {
      errores.push(
        `Demanda inconsistente en ruta de ${vehiculo.placa}: declarada ${ruta.demanda_total_kg}, suma real ${demandaRecalculada}.`
      );
    }

    const secuenciaCompleta = [entrada.deposito, ...nodosComunidad, entrada.deposito];
    let distanciaRecalculada = 0;
    for (let i = 0; i < secuenciaCompleta.length - 1; i++) {
      const arco = grafo.obtenerArco(
        secuenciaCompleta[i],
        secuenciaCompleta[i + 1]
      );
      if (!arco) {
        errores.push(
          `Arco faltante al validar ruta: ${secuenciaCompleta[i].id_comunidad} -> ${secuenciaCompleta[i + 1].id_comunidad}.`
        );
      } else {
        distanciaRecalculada += arco.distancia_km;
      }
    }

    const distRedondeada = redondear2(distanciaRecalculada);
    if (Math.abs(distRedondeada - ruta.distancia_total_km) > 0.05) {
      errores.push(
        `Distancia inconsistente en ruta de ${vehiculo.placa}: ${ruta.distancia_total_km} km vs recalculada ${distRedondeada} km.`
      );
    }

    const dCost = ruta.desglose_costo;
    const sumaDesglose = redondear2(
      dCost.combustible +
        dCost.mantenimiento +
        dCost.chofer +
        dCost.ayudantes +
        (dCost.otros ?? 0)
    );
    if (Math.abs(sumaDesglose - dCost.total) > 0.05) {
      errores.push(
        `Desglose de costo inconsistente en ruta de ${vehiculo.placa}: suma componentes ${sumaDesglose} vs total ${dCost.total}.`
      );
    }

    // Para el solver heurístico sin tarifas externas de configuracion_costos, validar contra tarifa vehicular
    if (salida.algoritmo !== "MILP-HiGHS") {
      const costoEsperado = calcularCostoRuta(distRedondeada, vehiculo).total;
      if (Math.abs(costoEsperado - dCost.total) > 0.05) {
        errores.push(
          `Costo inconsistente en ruta de ${vehiculo.placa}: ${dCost.total} vs recalculado ${costoEsperado}.`
        );
      }
    }
  }

  return {
    valido: errores.length === 0,
    errores,
  };
}
