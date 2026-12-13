import { prisma } from "../src/db";
import { DEMO_SLUG, createDemo, deleteDemo, demoPassword } from "./demo";

/**
 * Restablece la demo pública a su estado original.
 *
 * Solo borra el negocio `estetica-mariana` y las cuentas @miagendaapp.local.
 * Nunca toca negocios reales ni al super-admin.
 *
 * Sin confirmación solo muestra lo que haría. Para reiniciarla de verdad:
 *   CONFIRM_RESET_DEMO=1 npm run db:reset-demo -w @miagendaapp/api
 * o:
 *   npm run db:reset-demo -w @miagendaapp/api -- --confirm
 *
 * Para desactivarla (por ejemplo, si ya no quieres demo pública):
 *   DEMO_RESET_ENABLED=false
 */

const confirmed =
  process.env.CONFIRM_RESET_DEMO === "1" || process.argv.includes("--confirm");

async function main(): Promise<void> {
  if ((process.env.DEMO_RESET_ENABLED ?? "true").toLowerCase() === "false") {
    console.log("Demo desactivada con DEMO_RESET_ENABLED=false. No se hace nada.");
    return;
  }

  const business = await prisma.business.findUnique({
    where: { slug: DEMO_SLUG },
    select: {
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

  const demoUsers = await prisma.user.count({
    where: {
      email: { endsWith: "@miagendaapp.local" },
      role: { not: "SUPER_ADMIN" },
    },
  });

  console.log("Demo actual:");
  if (business) {
    console.log(
      `  "${business.name}" (${DEMO_SLUG}): ` +
        `${business._count.users} usuarios, ${business._count.staff} profesionales, ` +
        `${business._count.services} servicios, ${business._count.appointments} citas, ` +
        `${business._count.clients} clientes, ${business._count.photos} fotos.`,
    );
  } else {
    console.log(`  El negocio ${DEMO_SLUG} no existe; se creará.`);
  }
  console.log(`  Cuentas demo @miagendaapp.local: ${demoUsers}`);

  if (!confirmed) {
    console.log(
      "\nModo simulación. Para restablecer la demo ejecuta con CONFIRM_RESET_DEMO=1.",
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

  const after = await prisma.business.findUnique({
    where: { slug: DEMO_SLUG },
    select: {
      _count: {
        select: { users: true, staff: true, services: true, appointments: true, clients: true, photos: true },
      },
    },
  });

  console.log("\nDemo restablecida:");
  if (after) {
    console.log(
      `  ${after._count.users} usuarios, ${after._count.staff} profesionales, ` +
        `${after._count.services} servicios, ${after._count.appointments} citas, ` +
        `${after._count.clients} clientes, ${after._count.photos} fotos.`,
    );
  }
  console.log(`  Contraseña demo: ${demoPassword()}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
