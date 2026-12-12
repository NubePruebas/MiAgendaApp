import { rateLimit, ipKeyGenerator, type Options } from "express-rate-limit";
import type { Request, RequestHandler } from "express";
import { env } from "../env";

/**
 * Límites de peticiones para proteger la API.
 *
 * Se usa el almacén en memoria, que es correcto mientras la app corra como una
 * sola instancia. Si algún día se escala horizontalmente, hay que mover el
 * almacén a Redis para que los contadores sean compartidos.
 */

const DISABLED = env.NODE_ENV === "test" || process.env.DISABLE_RATE_LIMIT === "1";

function ipKey(req: Request): string {
  return ipKeyGenerator(req.ip ?? req.socket.remoteAddress ?? "0.0.0.0");
}

/** Correo del cuerpo de la petición, normalizado, para limitar por cuenta. */
function emailKey(req: Request): string {
  const body: unknown = req.body;
  if (body && typeof body === "object" && "email" in body) {
    const email = (body as { email?: unknown }).email;
    if (typeof email === "string" && email.trim()) return email.trim().toLowerCase();
  }
  return `sin-correo:${ipKey(req)}`;
}

function jsonLimiter(message: string, options: Partial<Options>): RequestHandler {
  return rateLimit({
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skip: () => DISABLED,
    handler: (_req, res, _next, opts) => {
      res.setHeader("Retry-After", String(Math.max(1, Math.ceil(opts.windowMs / 1000))));
      res.setHeader("Cache-Control", "no-store");
      res.status(opts.statusCode).json({ error: message });
    },
    ...options,
  });
}

/** Techo general de la API; el healthcheck queda libre para el monitoreo. */
export const globalLimiter = jsonLimiter(
  "Demasiadas solicitudes. Espera un momento e inténtalo de nuevo.",
  {
    windowMs: 15 * 60 * 1000,
    limit: 600,
    skip: (req) => DISABLED || req.originalUrl === "/api/health",
  },
);

/** Login: límite por IP y, además, por correo para frenar la fuerza bruta distribuida. */
export const loginIpLimiter = jsonLimiter(
  "Demasiados intentos de inicio de sesión. Espera 15 minutos.",
  {
    windowMs: 15 * 60 * 1000,
    limit: 20,
    skipSuccessfulRequests: true,
    keyGenerator: ipKey,
  },
);

export const loginAccountLimiter = jsonLimiter(
  "Demasiados intentos para esta cuenta. Espera 15 minutos o restablece tu contraseña.",
  {
    windowMs: 15 * 60 * 1000,
    limit: 8,
    skipSuccessfulRequests: true,
    keyGenerator: emailKey,
  },
);

export const registerLimiter = jsonLimiter(
  "Demasiados registros desde esta conexión. Inténtalo más tarde.",
  {
    windowMs: 60 * 60 * 1000,
    limit: 5,
    keyGenerator: ipKey,
  },
);

export const forgotPasswordIpLimiter = jsonLimiter(
  "Demasiadas solicitudes de recuperación. Inténtalo más tarde.",
  {
    windowMs: 60 * 60 * 1000,
    limit: 10,
    keyGenerator: ipKey,
  },
);

export const forgotPasswordAccountLimiter = jsonLimiter(
  "Ya solicitaste varios enlaces de recuperación para esta cuenta. Revisa tu correo.",
  {
    windowMs: 60 * 60 * 1000,
    limit: 3,
    keyGenerator: emailKey,
  },
);

export const resetPasswordLimiter = jsonLimiter(
  "Demasiados intentos de restablecimiento. Espera una hora.",
  {
    windowMs: 60 * 60 * 1000,
    limit: 10,
    keyGenerator: ipKey,
  },
);

export const changePasswordLimiter = jsonLimiter(
  "Demasiados cambios de contraseña. Espera una hora.",
  {
    windowMs: 60 * 60 * 1000,
    limit: 10,
    keyGenerator: ipKey,
  },
);

/** Reserva pública: frena el spam de citas sin molestar a un cliente real. */
export const bookingHourlyLimiter = jsonLimiter(
  "Demasiadas reservas desde esta conexión. Espera una hora o llama al negocio.",
  {
    windowMs: 60 * 60 * 1000,
    limit: 8,
    keyGenerator: ipKey,
  },
);

export const bookingDailyLimiter = jsonLimiter(
  "Alcanzaste el límite de reservas por hoy desde esta conexión.",
  {
    windowMs: 24 * 60 * 60 * 1000,
    limit: 30,
    keyGenerator: ipKey,
  },
);

/** Cancelar, reprogramar y reseñar usan el token de la cita; esto evita el abuso. */
export const publicTokenLimiter = jsonLimiter(
  "Demasiadas solicitudes para esta cita. Espera unos minutos.",
  {
    windowMs: 15 * 60 * 1000,
    limit: 20,
    keyGenerator: ipKey,
  },
);

export const reviewLimiter = jsonLimiter(
  "Demasiadas reseñas desde esta conexión. Inténtalo más tarde.",
  {
    windowMs: 60 * 60 * 1000,
    limit: 5,
    keyGenerator: ipKey,
  },
);

/** Lecturas públicas (negocio, servicios, disponibilidad): holgadas pero acotadas. */
export const publicReadLimiter = jsonLimiter(
  "Demasiadas solicitudes. Espera un momento e inténtalo de nuevo.",
  {
    windowMs: 60 * 1000,
    limit: 120,
    keyGenerator: ipKey,
  },
);
