import { prisma } from "../db";
import { env } from "../env";
import { hashPassword } from "./password";
import { logger } from "../lib/logger";

/** Crea el super-admin la primera vez, si vienen las variables de entorno. */
export async function bootstrapSuperAdmin(): Promise<void> {
  if (!env.SUPER_ADMIN_EMAIL || !env.SUPER_ADMIN_PASSWORD) return;

  const exists = await prisma.user.findUnique({
    where: { email: env.SUPER_ADMIN_EMAIL },
    select: { id: true },
  });
  if (exists) return;

  await prisma.user.create({
    data: {
      email: env.SUPER_ADMIN_EMAIL,
      name: env.SUPER_ADMIN_NAME ?? "Administrador",
      passwordHash: await hashPassword(env.SUPER_ADMIN_PASSWORD),
      role: "SUPER_ADMIN",
    },
  });
  logger.info({ email: env.SUPER_ADMIN_EMAIL }, "Super-admin creado");
}
