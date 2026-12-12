import { prisma } from "../db";
import { logger } from "./logger";

const CLEANUP_EVERY_MS = 6 * 60 * 60 * 1000;

export type CleanupResult = {
  sessions: number;
  resetTokens: number;
};

/**
 * Borra sesiones expiradas o de usuarios desactivados y tokens de
 * recuperación vencidos o ya usados. Se ejecuta al arrancar y cada 6 horas.
 */
export async function cleanupExpiredData(now = new Date()): Promise<CleanupResult> {
  const [sessions, resetTokens] = await Promise.all([
    prisma.session.deleteMany({
      where: {
        OR: [{ expiresAt: { lt: now } }, { user: { active: false } }],
      },
    }),
    prisma.passwordResetToken.deleteMany({
      where: {
        OR: [{ expiresAt: { lt: now } }, { usedAt: { not: null } }],
      },
    }),
  ]);

  const result = { sessions: sessions.count, resetTokens: resetTokens.count };
  if (result.sessions > 0 || result.resetTokens > 0) {
    logger.info(result, "Limpieza de sesiones y tokens completada");
  }
  return result;
}

/** Arranca la limpieza periódica y devuelve la función para detenerla. */
export function startMaintenanceScheduler(): () => void {
  const run = () => {
    void cleanupExpiredData().catch((error: unknown) => {
      logger.error({ err: error }, "No se pudo limpiar sesiones y tokens");
    });
  };

  run();
  const interval = setInterval(run, CLEANUP_EVERY_MS);
  interval.unref();
  return () => clearInterval(interval);
}
