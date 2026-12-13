import { prisma } from "../src/db";
import { hashPassword } from "../src/auth/password";
import { createDemo, deleteDemo } from "./demo";

async function seedSuperAdmin(): Promise<void> {
  const email = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SUPER_ADMIN_PASSWORD;
  if (!email || !password) {
    console.warn("Seed: no hay SUPER_ADMIN_EMAIL/SUPER_ADMIN_PASSWORD; no se crea super-admin.");
    return;
  }
  if (password.length < 12) {
    throw new Error("SUPER_ADMIN_PASSWORD debe tener al menos 12 caracteres.");
  }

  const exists = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (exists) {
    console.log(`Seed: el super-admin ${email} ya existe; no se modifica su contraseña.`);
    return;
  }

  await prisma.user.create({
    data: {
      email,
      name: process.env.SUPER_ADMIN_NAME?.trim() || "Administrador de la plataforma",
      passwordHash: await hashPassword(password),
      role: "SUPER_ADMIN",
    },
  });
  console.log(`Seed: super-admin creado (${email}).`);
}

/**
 * El seed es destructivo y crea cuentas conocidas. Nunca debe correr contra
 * producción ni encima de una base con datos, salvo que se pida a propósito.
 */
async function assertSafeToSeed(): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "El seed no se puede ejecutar con NODE_ENV=production. Usa la app o un script de mantenimiento.",
    );
  }

  const [businesses, users] = await Promise.all([
    prisma.business.count(),
    prisma.user.count(),
  ]);

  if ((businesses > 0 || users > 0) && process.env.SEED_FORCE !== "1") {
    throw new Error(
      "La base ya tiene datos. El seed se detuvo para no borrarlos. " +
        "Si de verdad quieres reemplazar la demo, ejecuta con SEED_FORCE=1.",
    );
  }
}

async function main(): Promise<void> {
  await assertSafeToSeed();
  await seedSuperAdmin();

  if (process.env.SEED_DEMO !== "1") {
    console.log(
      "Seed: listo (solo super-admin). Para cargar el negocio de ejemplo usa SEED_DEMO=1.",
    );
    return;
  }

  await prisma.$transaction(
    async (tx) => {
      await deleteDemo(tx);
      await createDemo(tx);
    },
    { timeout: 120_000 },
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
