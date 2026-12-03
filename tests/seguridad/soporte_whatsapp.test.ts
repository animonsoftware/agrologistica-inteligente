import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import {
  MENSAJE_WHATSAPP_SOPORTE,
  construirEnlaceWhatsappSoporte,
} from "@/lib/soporte/whatsapp";

const RAIZ = process.cwd();
const layoutUsuario = readFileSync(
  join(RAIZ, "app/usuario/layout.tsx"),
  "utf8"
);
const layoutAdmin = readFileSync(join(RAIZ, "app/admin/layout.tsx"), "utf8");
const boton = readFileSync(
  join(RAIZ, "components/layout/BotonSoporteWhatsapp.tsx"),
  "utf8"
);

describe("Soporte por WhatsApp", () => {
  it("genera el enlace oficial con el mensaje inicial codificado", () => {
    const enlace = construirEnlaceWhatsappSoporte();
    expect(enlace).toMatch(/^https:\/\/wa\.me\/59171731376\?text=/);
    expect(enlace).not.toContain("+");
    expect(new URL(enlace).searchParams.get("text")).toBe(
      MENSAJE_WHATSAPP_SOPORTE
    );
  });

  it("agrega nombre y correo del usuario al mensaje", () => {
    const enlace = construirEnlaceWhatsappSoporte({
      nombre: "Ana Pérez",
      correo: "ana@example.com",
    });
    expect(new URL(enlace).searchParams.get("text")).toBe(
      `${MENSAJE_WHATSAPP_SOPORTE}\nUsuario: Ana Pérez (ana@example.com)`
    );
  });

  it("usa el correo cuando no hay nombre", () => {
    const enlace = construirEnlaceWhatsappSoporte({
      nombre: null,
      correo: "productor@example.com",
    });
    expect(new URL(enlace).searchParams.get("text")).toBe(
      `${MENSAJE_WHATSAPP_SOPORTE}\nUsuario: productor@example.com`
    );
  });

  it("solo se monta en el layout de usuario", () => {
    expect(layoutUsuario).toContain("BotonSoporteWhatsapp");
    expect(layoutUsuario).toContain("nombre={perfil.nombre}");
    expect(layoutUsuario).toContain("correo={perfil.correo}");
    expect(layoutAdmin).not.toContain("BotonSoporteWhatsapp");
  });

  it("usa el diseño flotante y abre en una pestaña segura", () => {
    expect(boton).toContain("fixed bottom-5 right-5 z-50");
    expect(boton).toContain("#25D366");
    expect(boton).toContain('target="_blank"');
    expect(boton).toContain('rel="noopener noreferrer"');
    expect(boton).toContain("Consulta al Administrador");
  });
});
