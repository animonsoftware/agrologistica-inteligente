import { z } from "zod";

export const esquemaLogin = z.object({
  correo: z
    .string()
    .trim()
    .min(1, "Ingresa tu correo electrónico.")
    .email("Ingresa un correo electrónico válido."),
  contrasena: z
    .string()
    .min(6, "La contraseña debe tener al menos 6 caracteres."),
});

export const esquemaRegistro = z
  .object({
    nombre: z
      .string()
      .trim()
      .min(2, "Ingresa tu nombre completo (mínimo 2 caracteres).")
      .max(120, "El nombre no puede superar 120 caracteres."),
    correo: z
      .string()
      .trim()
      .min(1, "Ingresa tu correo electrónico.")
      .email("Ingresa un correo electrónico válido."),
    contrasena: z
      .string()
      .min(6, "La contraseña debe tener al menos 6 caracteres."),
    confirmarContrasena: z
      .string()
      .min(6, "Confirma tu contraseña."),
  })
  .refine((datos) => datos.contrasena === datos.confirmarContrasena, {
    message: "Las contraseñas no coinciden.",
    path: ["confirmarContrasena"],
  });

export const esquemaRecuperar = z.object({
  correo: z
    .string()
    .trim()
    .min(1, "Ingresa tu correo electrónico.")
    .email("Ingresa un correo electrónico válido."),
});

export const esquemaRestablecer = z
  .object({
    contrasena: z
      .string()
      .min(6, "La nueva contraseña debe tener al menos 6 caracteres."),
    confirmarContrasena: z
      .string()
      .min(6, "Confirma la nueva contraseña."),
  })
  .refine((datos) => datos.contrasena === datos.confirmarContrasena, {
    message: "Las contraseñas no coinciden.",
    path: ["confirmarContrasena"],
  });
