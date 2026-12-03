/**
 * tests/rutas/cvrp_modal.test.ts
 *
 * La vista /usuario/rutas debe ofrecer una acción de solo lectura en modal
 * y una acción independiente para descargar el CVRP en TXT.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";

const RAIZ = process.cwd();
const pagina = readFileSync(
  join(RAIZ, "app/usuario/rutas/page.tsx"),
  "utf8"
);
const modal = readFileSync(
  join(RAIZ, "components/rutas/BotonVerDescargarCvrp.tsx"),
  "utf8"
);

describe("Vista previa CVRP en /usuario/rutas", () => {
  it("usa el componente modal en lugar del enlace de descarga directa", () => {
    expect(pagina).toContain("BotonVerDescargarCvrp");
    expect(pagina).toContain("<BotonVerDescargarCvrp idRuta={r.id_ruta} />");
    expect(pagina).not.toContain("/cvrp?formato=txt");
  });

  it("ofrece acciones separadas para ver y descargar el CVRP", () => {
    expect(modal).toContain("Ver CVRP");
    expect(modal).toContain("Descargar TXT");
    expect(modal).toContain("createPortal");
  });

  it("el modal muestra el reporte sin forzar la descarga", () => {
    expect(modal).toContain('role="dialog"');
    expect(modal).toContain('aria-modal="true"');
    expect(modal).toContain("Vista CVRP");
    expect(modal).toContain("Cerrar");
    expect(modal).toContain("Escape");
  });
});
