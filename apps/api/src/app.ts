import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import type { HealthResponse } from "@miagendaapp/shared";
import { prisma } from "./db";
import { env } from "./env";
import { errorHandler } from "./http";
import { logger } from "./lib/logger";
import {
  bookingDailyLimiter,
  bookingHourlyLimiter,
  changePasswordLimiter,
  forgotPasswordAccountLimiter,
  forgotPasswordIpLimiter,
  globalLimiter,
  loginAccountLimiter,
  loginIpLimiter,
  publicReadLimiter,
  publicTokenLimiter,
  registerLimiter,
  resetPasswordLimiter,
  reviewLimiter,
} from "./middleware/rate-limit";
import { adminRouter } from "./routes/admin";
import { authRouter } from "./routes/auth";
import { publicRouter } from "./routes/public";
import { publicAppointmentsRouter } from "./routes/public/appointments";
import { staffRouter } from "./routes/staff";
import { superAdminRouter } from "./routes/super-admin";

export function createApp() {
  const app = express();
  const isProduction = env.NODE_ENV === "production";

  app.disable("x-powered-by");
  if (isProduction) app.set("trust proxy", 1);

  // Log de peticiones de la API (sin query strings ni datos sensibles).
  app.use(
    pinoHttp({
      logger,
      autoLogging: {
        ignore: (req) => {
          const pathname = (req.url ?? "").split("?")[0] ?? "";
          return pathname === "/api/health" || !pathname.startsWith("/api/");
        },
      },
      customLogLevel: (_req, res, error) => {
        if (error || res.statusCode >= 500) return "error";
        if (res.statusCode >= 400) return "warn";
        return "info";
      },
      serializers: {
        req: (req) => ({ method: req.method, path: (req.url ?? "").split("?")[0] ?? "" }),
        res: (res) => ({ statusCode: res.statusCode }),
      },
    }),
  );

  // Cabeceras de seguridad. La CSP se adapta a la SPA: assets propios, imágenes
  // locales/externas, estilos inline de React y sin incrustación en iframes.
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          defaultSrc: ["'self'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          frameAncestors: ["'none'"],
          objectSrc: ["'none'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", "data:", "blob:", "https:"],
          fontSrc: ["'self'", "data:"],
          connectSrc: ["'self'"],
          manifestSrc: ["'self'"],
          workerSrc: ["'self'", "blob:"],
          ...(isProduction ? { upgradeInsecureRequests: [] } : {}),
        },
      },
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: "same-origin" },
      referrerPolicy: { policy: "strict-origin-when-cross-origin" },
      xFrameOptions: { action: "deny" },
      strictTransportSecurity: isProduction
        ? { maxAge: 15552000, includeSubDomains: true }
        : false,
    }),
  );

  app.use(express.json({ limit: "3mb" }));
  app.use(
    "/uploads",
    express.static(path.resolve(process.cwd(), env.UPLOADS_DIR ?? "uploads"), {
      maxAge: "30d",
      immutable: true,
      fallthrough: false,
    }),
  );

  app.get("/api/health", async (_req, res) => {
    let database: HealthResponse["database"] = "up";
    try {
      await prisma.$queryRaw`SELECT 1`;
    } catch {
      database = "down";
    }
    const body: HealthResponse = { status: "ok", database };
    res.status(database === "up" ? 200 : 503).json(body);
  });

  // Límites por endpoint. Van antes de los routers para frenar el abuso cuanto antes.
  app.use("/api", globalLimiter);
  app.use("/api/auth/login", loginIpLimiter, loginAccountLimiter);
  app.use("/api/auth/demo", loginIpLimiter);
  app.use("/api/auth/register", registerLimiter);
  app.use("/api/auth/forgot-password", forgotPasswordIpLimiter, forgotPasswordAccountLimiter);
  app.use("/api/auth/reset-password", resetPasswordLimiter);
  app.use("/api/auth/password", changePasswordLimiter);
  app.use("/api/public/b/:slug/appointments", bookingHourlyLimiter, bookingDailyLimiter);
  app.use("/api/public/appointments/:token/cancel", publicTokenLimiter);
  app.use("/api/public/appointments/:token/reschedule", publicTokenLimiter);
  app.use("/api/public/appointments/:token/review", reviewLimiter);
  app.use("/api/public", publicReadLimiter);

  app.use("/api/auth", authRouter);
  app.use("/api/admin", adminRouter);
  app.use("/api/staff", staffRouter);
  app.use("/api/super-admin", superAdminRouter);
  app.use("/api/public", publicRouter);
  app.use("/api/public", publicAppointmentsRouter);

  if (env.NODE_ENV === "production") {
    const webDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../web/dist");
    if (existsSync(webDist)) {
      app.use(
        express.static(webDist, {
          setHeaders(res, filePath) {
            if (filePath.endsWith("index.html")) {
              // El HTML siempre debe revalidarse para que un despliegue nuevo
              // apunte a los assets con hash de esa versión.
              res.setHeader("Cache-Control", "no-store");
            } else if (filePath.endsWith("sw.js") || filePath.endsWith("manifest.webmanifest")) {
              // El service worker y el manifiesto deben revalidarse siempre;
              // si no, una versión vieja puede quedarse cacheada por días.
              res.setHeader("Cache-Control", "no-cache");
            } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
              res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
            }
          },
        }),
      );
      app.get(/.*/, (req, res, next) => {
        if (req.path.startsWith("/api")) {
          next();
          return;
        }
        res.setHeader("Cache-Control", "no-store");
        res.sendFile(path.join(webDist, "index.html"));
      });
    }
  }

  app.use((_req, res) => {
    res.status(404).json({ error: "Ruta no encontrada." });
  });
  app.use(errorHandler);

  return app;
}
