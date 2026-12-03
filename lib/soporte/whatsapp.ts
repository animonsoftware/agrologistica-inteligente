export const NUMERO_WHATSAPP_SOPORTE = "59171731376";

export const MENSAJE_WHATSAPP_SOPORTE =
  "Proyecto AgroLogística Inteligente: Hola Administrador, tengo un problema al registrar un dato en el sistema y necesito ayuda.";

interface ContactoWhatsapp {
  nombre?: string | null;
  correo?: string | null;
}

export function construirEnlaceWhatsappSoporte(
  contacto?: ContactoWhatsapp
): string {
  const nombre = contacto?.nombre?.trim();
  const correo = contacto?.correo?.trim();

  let identificacion: string | null = null;
  if (nombre && correo) {
    identificacion = `Usuario: ${nombre} (${correo})`;
  } else if (nombre) {
    identificacion = `Usuario: ${nombre}`;
  } else if (correo) {
    identificacion = `Usuario: ${correo}`;
  }

  const mensaje = identificacion
    ? `${MENSAJE_WHATSAPP_SOPORTE}\n${identificacion}`
    : MENSAJE_WHATSAPP_SOPORTE;

  return `https://wa.me/${NUMERO_WHATSAPP_SOPORTE}?text=${encodeURIComponent(
    mensaje
  )}`;
}
