import { createApp } from "./app";
import { bootstrapSuperAdmin } from "./auth/bootstrap";
import { prisma } from "./db";
import { env } from "./env";
import { logger } from "./lib/logger";
import { startMaintenanceScheduler } from "./lib/maintenance";
import { startReminderScheduler } from "./reminders/engine";

await bootstrapSuperAdmin();

const server = createApp().listen(env.PORT, () => {
  logger.info({ port: env.PORT, env: env.NODE_ENV }, "MiAgendaApp API iniciada");
});

const stopReminders = env.NODE_ENV === "test" ? () => {} : startReminderScheduler();
const stopMaintenance = env.NODE_ENV === "test" ? () => {} : startMaintenanceScheduler();

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, "Apagando la API");

  stopReminders();
  stopMaintenance();

  server.close((error) => {
    void (async () => {
      if (error) logger.error({ err: error }, "Error al cerrar el servidor HTTP");
      await prisma.$disconnect().catch((disconnectError: unknown) => {
        logger.error({ err: disconnectError }, "Error al desconectar Prisma");
      });
      process.exit(error ? 1 : 0);
    })();
  });

  // Si alguna conexión se queda colgada, no bloquear el reinicio de systemd.
  setTimeout(() => {
    logger.error("El apagado tardó demasiado; salida forzada");
    process.exit(1);
  }, 10_000).unref();
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("unhandledRejection", (reason) => {
  logger.fatal({ err: reason }, "Promesa rechazada sin manejar");
  process.exit(1);
});
process.on("uncaughtException", (error) => {
  logger.fatal({ err: error }, "Excepción no capturada");
  process.exit(1);
});
