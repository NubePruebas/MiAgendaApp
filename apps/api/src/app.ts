import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import type { HealthResponse } from "@miagendaapp/shared";
import { prisma } from "./db";
import { env } from "./env";
import { errorHandler } from "./http";
import { adminRouter } from "./routes/admin";
import { authRouter } from "./routes/auth";
import { publicRouter } from "./routes/public";
import { publicAppointmentsRouter } from "./routes/public/appointments";
import { staffRouter } from "./routes/staff";
import { superAdminRouter } from "./routes/super-admin";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  if (env.NODE_ENV === "production") app.set("trust proxy", 1);
  app.use(express.json({ limit: "3mb" }));
  app.use(
    "/uploads",
    express.static(path.resolve(process.cwd(), "uploads"), {
      maxAge: "7d",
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

  app.use("/api/auth", authRouter);
  app.use("/api/admin", adminRouter);
  app.use("/api/staff", staffRouter);
  app.use("/api/super-admin", superAdminRouter);
  app.use("/api/public", publicRouter);
  app.use("/api/public", publicAppointmentsRouter);

  if (env.NODE_ENV === "production") {
    const webDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../web/dist");
    if (existsSync(webDist)) {
      app.use(express.static(webDist));
      app.get(/.*/, (req, res, next) => {
        if (req.path.startsWith("/api")) {
          next();
          return;
        }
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
