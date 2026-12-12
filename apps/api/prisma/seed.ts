import { prisma } from "../src/db";
import { hashPassword } from "../src/auth/password";

const DEMO_SLUG = "estetica-mariana";
const DEMO_PASSWORD = "demo1234";

const MINUTE = 60 * 1000;

/** Fecha UTC desplazada a partir de hoy. La demo usa horario de México (UTC-6). */
function atUtc(daysFromToday: number, hourUtc: number, minute = 0): Date {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + daysFromToday);
  date.setUTCHours(hourUtc, minute, 0, 0);
  return date;
}

function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * MINUTE);
}

type ServiceSeed = {
  name: string;
  durationMin: number;
  bufferMin: number;
  priceCents: number;
  category: "Cabello" | "Uñas" | "Faciales";
  description?: string;
  requiresApproval?: boolean;
};

const SERVICES: ServiceSeed[] = [
  { name: "Corte y peinado", durationMin: 60, bufferMin: 10, priceCents: 35000, category: "Cabello" },
  { name: "Corte dama", durationMin: 45, bufferMin: 5, priceCents: 25000, category: "Cabello" },
  {
    name: "Tinte completo",
    durationMin: 120,
    bufferMin: 15,
    priceCents: 90000,
    category: "Cabello",
    description: "Incluye diagnóstico y tratamiento de color.",
    requiresApproval: true,
  },
  { name: "Corte de barbería", durationMin: 40, bufferMin: 5, priceCents: 20000, category: "Cabello" },
  { name: "Arreglo de barba", durationMin: 30, bufferMin: 5, priceCents: 15000, category: "Cabello" },
  { name: "Manicure clásico", durationMin: 45, bufferMin: 5, priceCents: 20000, category: "Uñas" },
  { name: "Uñas de gel", durationMin: 75, bufferMin: 10, priceCents: 35000, category: "Uñas", requiresApproval: true },
  { name: "Limpieza facial", durationMin: 60, bufferMin: 10, priceCents: 45000, category: "Faciales" },
];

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

  // Las líneas de cita restringen el borrado del servicio; se limpian antes del negocio.
  await prisma.appointmentItem.deleteMany({
    where: { appointment: { business: { slug: DEMO_SLUG } } },
  });
  await prisma.business.deleteMany({ where: { slug: DEMO_SLUG } });

  const ownerHash = await hashPassword(DEMO_PASSWORD);
  const receptionHash = await hashPassword(DEMO_PASSWORD);

  const business = await prisma.business.create({
    data: {
      name: "Estética Mariana",
      slug: DEMO_SLUG,
      description: "Cortes, color, uñas y cuidado facial en el corazón de la ciudad.",
      address: "Av. Reforma 123, Col. Centro, CDMX",
      phone: "+52 55 1234 5678",
      whatsappPhone: "+52 55 1234 5678",
      email: "hola@esteticamariana.mx",
      instagram: "@esteticamariana",
      facebookUrl: "https://facebook.com/esteticamariana",
      tiktokUrl: "https://tiktok.com/@esteticamariana",
      websiteUrl: "https://esteticamariana.mx",
      timezone: "America/Mexico_City",
      currency: "MXN",
      accentColor: "#a21caf",
    },
  });

  await prisma.businessHour.createMany({
    data: [1, 2, 3, 4, 5, 6].map((weekday) => ({
      businessId: business.id,
      weekday,
      openMinute: 9 * 60,
      closeMinute: 20 * 60,
    })),
  });

  await prisma.user.createMany({
    data: [
      {
        businessId: business.id,
        name: "Mariana Torres",
        email: "mariana@miagendaapp.local",
        passwordHash: ownerHash,
        role: "OWNER",
      },
      {
        businessId: business.id,
        name: "Recepción",
        email: "recepcion@miagendaapp.local",
        passwordHash: receptionHash,
        role: "RECEPTION",
      },
    ],
  });

  const categories = await Promise.all(
    (["Cabello", "Uñas", "Faciales"] as const).map((name, index) =>
      prisma.serviceCategory.create({
        data: { businessId: business.id, name, sortOrder: index },
      }),
    ),
  );
  const categoryId = new Map(categories.map((category) => [category.name, category.id]));

  const services = new Map<string, { id: string; durationMin: number; bufferMin: number; priceCents: number }>();
  for (const [index, service] of SERVICES.entries()) {
    const created = await prisma.service.create({
      data: {
        businessId: business.id,
        categoryId: categoryId.get(service.category),
        name: service.name,
        description: service.description,
        durationMin: service.durationMin,
        bufferMin: service.bufferMin,
        priceCents: service.priceCents,
        requiresApproval: service.requiresApproval ?? false,
        sortOrder: index,
      },
    });
    services.set(service.name, created);
  }

  async function createStaff(name: string, title: string, serviceNames: string[], sortOrder: number) {
    const staff = await prisma.staff.create({
      data: { businessId: business.id, name, title, sortOrder },
    });

    for (const serviceName of serviceNames) {
      const service = services.get(serviceName);
      if (!service) throw new Error(`Servicio no encontrado en el seed: ${serviceName}`);
      await prisma.staffService.create({ data: { staffId: staff.id, serviceId: service.id } });
    }

    // Lunes a sábado, 9:00 a 19:00 con descanso de 14:00 a 15:00.
    for (const weekday of [1, 2, 3, 4, 5, 6]) {
      await prisma.scheduleRule.create({
        data: {
          businessId: business.id,
          staffId: staff.id,
          weekday,
          startMinute: 9 * 60,
          endMinute: 19 * 60,
          breakStartMinute: 14 * 60,
          breakEndMinute: 15 * 60,
        },
      });
    }

    return staff;
  }

  const mariana = await createStaff(
    "Mariana",
    "Estilista",
    ["Corte y peinado", "Corte dama", "Tinte completo", "Limpieza facial"],
    0,
  );
  const paola = await createStaff("Paola", "Manicurista", ["Manicure clásico", "Uñas de gel"], 1);
  const diego = await createStaff("Diego", "Barbero", ["Corte de barbería", "Arreglo de barba"], 2);

  const staffHashes = [await hashPassword(DEMO_PASSWORD), await hashPassword(DEMO_PASSWORD)];
  await prisma.user.createMany({
    data: [
      {
        businessId: business.id,
        staffId: paola.id,
        name: paola.name,
        email: "paola@miagendaapp.local",
        passwordHash: staffHashes[0]!,
        role: "STAFF",
      },
      {
        businessId: business.id,
        staffId: diego.id,
        name: diego.name,
        email: "diego@miagendaapp.local",
        passwordHash: staffHashes[1]!,
        role: "STAFF",
      },
    ],
  });

  const clients = new Map<string, { id: string; name: string }>();
  for (const [name, phone, email] of [
    ["Ana López", "+525511111111", "ana@ejemplo.mx"],
    ["Carlos Ruiz", "+525522222222", "carlos@ejemplo.mx"],
    ["Sofía Méndez", "+525533333333", "sofia@ejemplo.mx"],
    ["Luis Torres", "+525544444444", "luis@ejemplo.mx"],
  ] as const) {
    const client = await prisma.client.create({
      data: { businessId: business.id, name, phone, email },
    });
    clients.set(name, client);
  }

  type AppointmentSeed = {
    clientName: string;
    staff: { id: string };
    serviceNames: string[];
    startAt: Date;
    status: "CONFIRMED" | "COMPLETED";
    review?: { rating: number; comment: string };
  };

  const appointments: AppointmentSeed[] = [
    {
      clientName: "Ana López",
      staff: mariana,
      serviceNames: ["Corte y peinado"],
      startAt: atUtc(1, 16, 0), // 10:00 en CDMX
      status: "CONFIRMED",
    },
    {
      clientName: "Sofía Méndez",
      staff: paola,
      serviceNames: ["Uñas de gel"],
      startAt: atUtc(1, 18, 0), // 12:00 en CDMX
      status: "CONFIRMED",
    },
    {
      clientName: "Carlos Ruiz",
      staff: diego,
      serviceNames: ["Corte de barbería", "Arreglo de barba"],
      startAt: atUtc(1, 20, 0), // 14:00 en CDMX
      status: "CONFIRMED",
    },
    {
      clientName: "Luis Torres",
      staff: mariana,
      serviceNames: ["Limpieza facial"],
      startAt: atUtc(1, 22, 0), // 16:00 en CDMX
      status: "CONFIRMED",
    },
    {
      clientName: "Ana López",
      staff: mariana,
      serviceNames: ["Corte dama"],
      startAt: atUtc(-1, 17, 0), // ayer 11:00 en CDMX
      status: "COMPLETED",
      review: { rating: 5, comment: "Quedé encantada con el corte. Súper amable y puntual." },
    },
  ];

  for (const [index, appointment] of appointments.entries()) {
    const client = clients.get(appointment.clientName);
    if (!client) throw new Error(`Cliente no encontrado en el seed: ${appointment.clientName}`);

    const items = appointment.serviceNames.map((serviceName) => {
      const service = services.get(serviceName);
      if (!service) throw new Error(`Servicio no encontrado en el seed: ${serviceName}`);
      return { ...service, name: serviceName };
    });

    const totalMinutes = items.reduce((total, item) => total + item.durationMin + item.bufferMin, 0);
    const endAt = addMinutes(appointment.startAt, totalMinutes);

    const created = await prisma.appointment.create({
      data: {
        businessId: business.id,
        clientId: client.id,
        staffId: appointment.staff.id,
        startAt: appointment.startAt,
        endAt,
        status: appointment.status,
        source: index % 2 === 0 ? "ONLINE" : "RECEPTION",
        notes: index === 2 ? "Pidió navaja y toalla caliente." : undefined,
        items: {
          create: items.map((item, itemIndex) => ({
            serviceId: item.id,
            serviceName: item.name,
            durationMin: item.durationMin,
            bufferMin: item.bufferMin,
            priceCents: item.priceCents,
            sortOrder: itemIndex,
          })),
        },
      },
    });

    if (appointment.review) {
      await prisma.review.create({
        data: {
          businessId: business.id,
          appointmentId: created.id,
          clientId: client.id,
          rating: appointment.review.rating,
          comment: appointment.review.comment,
          approved: true,
        },
      });
    }
  }

  for (const [index, caption] of ["Nuestro espacio", "Rincón de uñas", "Antes y después"].entries()) {
    await prisma.businessPhoto.create({
      data: {
        businessId: business.id,
        url: `https://picsum.photos/seed/miagendaapp-${index + 1}/800/600`,
        caption,
        sortOrder: index,
      },
    });
  }

  console.log("Datos de ejemplo listos:");
  console.log(`  Negocio:      http://localhost:5173/b/${DEMO_SLUG}`);
  console.log(`  Dueña:        mariana@miagendaapp.local / ${DEMO_PASSWORD}`);
  console.log(`  Recepción:    recepcion@miagendaapp.local / ${DEMO_PASSWORD}`);
  console.log("  El super-admin se configura solo con SUPER_ADMIN_EMAIL/SUPER_ADMIN_PASSWORD.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
