import pino from "pino";
import { env } from "../env";

const level = env.LOG_LEVEL ?? (env.NODE_ENV === "production" ? "info" : "debug");

/**
 * Logger único de la API. En producción escribe JSON a stdout para que
 * systemd/journald lo recoja y rote; los datos sensibles se redactan.
 */
export const logger = pino({
  level,
  base: { service: "miagendaapp-api" },
  redact: {
    paths: [
      "req.headers.cookie",
      "req.headers.authorization",
      'res.headers["set-cookie"]',
      "*.password",
      "*.newPassword",
      "*.currentPassword",
      "*.passwordHash",
      "*.token",
      "*.tokenHash",
    ],
    censor: "[redactado]",
  },
});
