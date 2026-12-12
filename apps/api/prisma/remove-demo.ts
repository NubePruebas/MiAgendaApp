import { prisma } from "../src/db";

/**
 * Elimina los datos de demostración de una base real.
 *
 * Por seguridad solo borra el negocio con el slug de la demo y las cuentas del
 * dominio @miagendaapp.local (nunca super-admins). Sin confirmación, solo
 * muestra lo que borraría.
 *
 * Uso: CONFIRM_REMOVE_DEMO=1 npm run db:remove-demo -w @miagendaapp/api
 */

const DEMO_SLUG = "estetica-mariana";
const DEMO_EMAIL_DOMAIN = "@miagendaapp.local";

const confirmed =
  process.env.CONFIRM_REMOVE_DEMO === "1" || process.argv.includes("--confirm");

async function main(): Promise<void> {
  const business = await prisma.business.findUnique({
    where: { slug: DEMO_SLUG },
    select: {
      id: true,
      name: true,
      _count: {
        select: {
          users: true,
          staff: true,
          services: true,
          appointments: true,
          clients: true,
          photos: true,
        },
      },
    },
  });

  const demoUsers = await prisma.user.findMany({
    where: {
      email: { endsWith: DEMO_EMAIL_DOMAIN },
      role: { not: "SUPER_ADMIN" },
    },
    select: { id: true, email: true },
  });

  console.log("Datos de demostración encontrados:");
  if (business) {
    console.log(
      `  Negocio "${business.name}" (${DEMO_SLUG}): ` +
        `${business._count.users} usuarios, ${business._count.staff} profesionales, ` +
        `${business._count.services} servicios, ${business._count.appointments} citas, ` +
        `${business._count.clients} clientes, ${business._count.photos} fotos.`,
    );
  } else {
    console.log(`  No existe el negocio ${DEMO_SLUG}.`);
  }
  console.log(
    demoUsers.length > 0
      ? `  Cuentas ${DEMO_EMAIL_DOMAIN}: ${demoUsers.map((user) => user.email).join(", ")}`
      : `  No hay cuentas ${DEMO_EMAIL_DOMAIN}.`,
  );

  if (!business && demoUsers.length === 0) {
    console.log("Nada que borrar.");
    return;
  }

  if (!confirmed) {
    console.log(
      "\nModo simulación. Para borrar de verdad ejecuta con CONFIRM_REMOVE_DEMO=1.",
    );
    return;
  }

  await prisma.$transaction(async (tx) => {
    if (business) {
      // Las relaciones del negocio (citas, clientes, fotos, servicios) se
      // eliminan en cascada.
      await tx.business.deleteMany({ where: { slug: DEMO_SLUG } });
    }
    if (demoUsers.length > 0) {
      await tx.user.deleteMany({
        where: {
          id: { in: demoUsers.map((user) => user.id) },
          role: { not: "SUPER_ADMIN" },
        },
      });
    }
  });

  console.log("Datos de demostración eliminados.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
