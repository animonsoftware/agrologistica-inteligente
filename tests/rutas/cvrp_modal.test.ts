/**
 * tests/rutas/cvrp_modal.test.ts
 *
 * La vista /usuario/rutas debe ofrecer una vista previa en modal del CVRP
 * (con descarga TXT posterior) en lugar de descargar el archivo de inmediato.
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

  it("el modal muestra el reporte y ofrece descargar TXT o cerrar", () => {
    expect(modal).toContain("Ver / Descargar CVRP");
    expect(modal).toContain('role="dialog"');
    expect(modal).toContain('aria-modal="true"');
    expect(modal).toContain("Descargar TXT");
    expect(modal).toContain("Cerrar");
    expect(modal).toContain("Escape");
    expect(modal).toContain("createPortal");
  });
});
