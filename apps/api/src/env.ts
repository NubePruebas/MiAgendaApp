import { z } from "zod";

try {
  process.loadEnvFile();
} catch {
  // Sin archivo .env: se usan las variables del entorno.
}

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  PORT: z.coerce.number().int().positive().default(3001),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  SUPER_ADMIN_EMAIL: z.string().trim().toLowerCase().email().optional(),
  SUPER_ADMIN_PASSWORD: z.string().min(8).optional(),
  SUPER_ADMIN_NAME: z.string().trim().min(1).max(80).optional(),
  /** URL pública de la app, para enlaces en recordatorios. */
  APP_URL: z.string().trim().url().default("http://localhost:5173"),
  /** Nivel de logs (por defecto info en producción). */
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).optional(),
  /** Carpeta donde se guardan logos y fotos subidas (por defecto `uploads`). */
  UPLOADS_DIR: z.string().trim().min(1).optional(),
  /** Permite el botón "Probar la demo" del login. */
  DEMO_LOGIN_ENABLED: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
  /** Correo saliente para recuperación de contraseña (Gmail u otro SMTP). */
  SMTP_HOST: z.string().trim().min(1).optional(),
  SMTP_PORT: z.coerce.number().int().positive().max(65535).default(465),
  SMTP_SECURE: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
  SMTP_USER: z.string().trim().min(1).optional(),
  SMTP_PASS: z.string().min(1).optional(),
  SMTP_FROM: z.string().trim().min(1).optional(),
  /** WhatsApp Cloud API (Meta). Sin estas variables los recordatorios quedan pendientes. */
  WHATSAPP_API_TOKEN: z.string().trim().min(1).optional(),
  WHATSAPP_PHONE_NUMBER_ID: z.string().trim().min(1).optional(),
});

export const env = schema.parse(process.env);
