import { readdir, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { prisma } from "../db";
import { logger } from "./logger";
import { UPLOADS_ROOT } from "./uploads";

const CLEANUP_EVERY_MS = 6 * 60 * 60 * 1000;
/** Un archivo sin referencia en la base se borra solo si lleva un día entero así. */
const ORPHAN_MIN_AGE_MS = 24 * 60 * 60 * 1000;
/** Solo se limpian imágenes: nunca archivos de control como `.gitkeep`. */
const ORPHAN_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp"]);

export type CleanupResult = {
  sessions: number;
  resetTokens: number;
  uploads: number;
};

async function listUploadFiles(): Promise<string[]> {
  const files: string[] = [];

  async function walk(directory: string): Promise<void> {
    let entries;
    try {
      entries = await readdir(directory, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) await walk(fullPath);
      else if (entry.isFile() && ORPHAN_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
        files.push(fullPath);
      }
    }
  }

  await walk(UPLOADS_ROOT);
  return files;
}

/**
 * Borra imágenes subidas que ya no usa nadie: por ejemplo, si la base falló
 * después de guardar el archivo o quedó una foto reemplazada. Nunca toca
 * archivos referenciados por el negocio, sus fotos, el equipo o los servicios.
 */
export async function cleanupOrphanUploads(
  now = new Date(),
  minAgeMs = ORPHAN_MIN_AGE_MS,
): Promise<number> {
  const [businesses, photos, staff, services] = await Promise.all([
    prisma.business.findMany({
      where: { logoUrl: { startsWith: "/uploads/" } },
      select: { logoUrl: true },
    }),
    prisma.businessPhoto.findMany({
      where: { url: { startsWith: "/uploads/" } },
      select: { url: true },
    }),
    prisma.staff.findMany({
      where: { photoUrl: { startsWith: "/uploads/" } },
      select: { photoUrl: true },
    }),
    prisma.service.findMany({
      where: { photoUrl: { startsWith: "/uploads/" } },
      select: { photoUrl: true },
    }),
  ]);

  const referenced = new Set<string>();
  for (const value of [
    ...businesses.map((row) => row.logoUrl),
    ...photos.map((row) => row.url),
    ...staff.map((row) => row.photoUrl),
    ...services.map((row) => row.photoUrl),
  ]) {
    if (value) referenced.add(value);
  }

  let removed = 0;
  for (const file of await listUploadFiles()) {
    const relative = path.relative(UPLOADS_ROOT, file).split(path.sep).join("/");
    if (referenced.has(`/uploads/${relative}`)) continue;

    try {
      const info = await stat(file);
      if (now.getTime() - info.mtimeMs < minAgeMs) continue;
      await unlink(file);
      removed += 1;
    } catch {
      // Archivo borrado por otro proceso o sin permisos: no es fatal.
    }
  }

  return removed;
}

/**
 * Borra sesiones expiradas o de usuarios desactivados, tokens de
 * recuperación vencidos o ya usados, y archivos subidos sin referencia.
 * Se ejecuta al arrancar y cada 6 horas.
 */
export async function cleanupExpiredData(now = new Date()): Promise<CleanupResult> {
  const [sessions, resetTokens, uploads] = await Promise.all([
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
    cleanupOrphanUploads(now),
  ]);

  const result = {
    sessions: sessions.count,
    resetTokens: resetTokens.count,
    uploads,
  };
  if (result.sessions > 0 || result.resetTokens > 0 || result.uploads > 0) {
    logger.info(result, "Limpieza de sesiones, tokens y archivos completada");
  }
  return result;
}

/** Arranca la limpieza periódica y devuelve la función para detenerla. */
export function startMaintenanceScheduler(): () => void {
  const run = () => {
    void cleanupExpiredData().catch((error: unknown) => {
      logger.error({ err: error }, "No se pudo limpiar sesiones, tokens y archivos");
    });
  };

  run();
  const interval = setInterval(run, CLEANUP_EVERY_MS);
  interval.unref();
  return () => clearInterval(interval);
}
