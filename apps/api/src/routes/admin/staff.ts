import { Router } from "express";
import { z } from "zod";
import type { AdminStaff, ScheduleRuleView, TimeOffView } from "@miagendaapp/shared";
import { prisma } from "../../db";
import { HttpError, parse } from "../../http";
import { requireOwner } from "../../auth/session";
import { hashPassword } from "../../auth/password";
import { assertFound, businessIdOf, paramOf } from "./helpers";
import { formatMinute, weekdayLabel } from "../../lib/weekdays";

export const staffRouter = Router();

const staffInclude = {
  services: { select: { serviceId: true } },
  user: { select: { email: true, active: true } },
} as const;

type StaffRow = {
  id: string;
  name: string;
  title: string | null;
  bio: string | null;
  photoUrl: string | null;
  active: boolean;
  sortOrder: number;
  services: { serviceId: string }[];
  user: { email: string; active: boolean } | null;
};

function toAdminStaff(staff: StaffRow): AdminStaff {
  return {
    id: staff.id,
    name: staff.name,
    title: staff.title,
    bio: staff.bio,
    photoUrl: staff.photoUrl,
    active: staff.active,
    sortOrder: staff.sortOrder,
    serviceIds: staff.services.map((link) => link.serviceId),
    access: staff.user ? { email: staff.user.email, active: staff.user.active } : null,
  };
}

const createSchema = z.object({
  name: z.string().trim().min(2, "El nombre debe tener al menos 2 caracteres.").max(80),
  title: z.string().trim().max(60).nullable().optional(),
  bio: z.string().trim().max(500).nullable().optional(),
  photoUrl: z.string().trim().max(500).nullable().optional(),
  active: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  serviceIds: z.array(z.string().min(1)).max(100).optional(),
});

const updateSchema = createSchema.partial();

async function normalizeServiceIds(businessId: string, serviceIds: string[]): Promise<string[]> {
  const unique = [...new Set(serviceIds)];
  if (unique.length === 0) return unique;

  const count = await prisma.service.count({ where: { businessId, id: { in: unique } } });
  if (count !== unique.length) throw new HttpError(400, "Uno de los servicios no pertenece a tu negocio.");
  return unique;
}

async function assertStaff(businessId: string, staffId: string): Promise<void> {
  const staff = await prisma.staff.findFirst({ where: { id: staffId, businessId }, select: { id: true } });
  if (!staff) throw new HttpError(404, "Profesional no encontrado.");
}

staffRouter.get("/", async (_req, res) => {
  const businessId = businessIdOf(res);
  const staff = await prisma.staff.findMany({
    where: { businessId },
    include: staffInclude,
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  res.json(staff.map(toAdminStaff));
});

staffRouter.post("/", requireOwner, async (req, res) => {
  const input = parse(createSchema, req.body);
  const businessId = businessIdOf(res);
  const serviceIds = input.serviceIds ? await normalizeServiceIds(businessId, input.serviceIds) : [];
  const count = await prisma.staff.count({ where: { businessId } });

  const staff = await prisma.staff.create({
    data: {
      businessId,
      name: input.name,
      title: input.title || null,
      bio: input.bio || null,
      photoUrl: input.photoUrl || null,
      active: input.active ?? true,
      sortOrder: input.sortOrder ?? count,
      services: { create: serviceIds.map((serviceId) => ({ serviceId })) },
    },
    include: staffInclude,
  });

  res.status(201).json(toAdminStaff(staff));
});

staffRouter.patch("/:id", requireOwner, async (req, res) => {
  const input = parse(updateSchema, req.body);
  const businessId = businessIdOf(res);
  const id = paramOf(req, "id");
  await assertStaff(businessId, id);

  const serviceIds = input.serviceIds ? await normalizeServiceIds(businessId, input.serviceIds) : null;

  const data = {
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.title !== undefined ? { title: input.title || null } : {}),
    ...(input.bio !== undefined ? { bio: input.bio || null } : {}),
    ...(input.photoUrl !== undefined ? { photoUrl: input.photoUrl || null } : {}),
    ...(input.active !== undefined ? { active: input.active } : {}),
    ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
  };

  const staff = await prisma.$transaction(async (tx) => {
    await tx.staff.update({ where: { id: id }, data });

    if (serviceIds) {
      await tx.staffService.deleteMany({ where: { staffId: id } });
      if (serviceIds.length > 0) {
        await tx.staffService.createMany({
          data: serviceIds.map((serviceId) => ({ staffId: id, serviceId })),
        });
      }
    }

    return tx.staff.findUniqueOrThrow({ where: { id: id }, include: staffInclude });
  });

  res.json(toAdminStaff(staff));
});

staffRouter.delete("/:id", requireOwner, async (req, res) => {
  const businessId = businessIdOf(res);
  const id = paramOf(req, "id");

  const appointmentCount = await prisma.appointment.count({
    where: { staffId: id, businessId },
  });
  if (appointmentCount > 0) {
    throw new HttpError(409, "Este profesional tiene citas asociadas. Desactívalo en lugar de eliminarlo.");
  }

  const deleted = await prisma.$transaction(async (tx) => {
    // Al borrar al profesional se elimina también su cuenta de acceso (si existe).
    await tx.user.deleteMany({ where: { staffId: id, businessId } });
    return tx.staff.deleteMany({ where: { id: id, businessId } });
  });
  assertFound(deleted.count);
  res.status(204).end();
});

// ---------------------------------------------------------------------------
// Acceso al panel del profesional
// ---------------------------------------------------------------------------

const accessSchema = z.object({
  email: z.string().trim().toLowerCase().email("Escribe un correo válido.").max(120),
  password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres.").max(100).optional(),
  active: z.boolean().optional(),
});

/** Crea el usuario STAFF ligado a un profesional del equipo. */
staffRouter.put("/:id/access", requireOwner, async (req, res) => {
  const businessId = businessIdOf(res);
  const id = paramOf(req, "id");
  const input = parse(accessSchema, req.body);
  await assertStaff(businessId, id);

  const existing = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true, staffId: true, businessId: true },
  });
  if (existing && existing.staffId !== id) {
    throw new HttpError(409, "Ese correo ya está en uso por otra cuenta.");
  }

  const current = await prisma.user.findFirst({ where: { staffId: id }, select: { id: true } });

  if (current) {
    const passwordHash = input.password ? await hashPassword(input.password) : undefined;
    await prisma.user.update({
      where: { id: current.id },
      data: {
        email: input.email,
        ...(passwordHash ? { passwordHash } : {}),
        ...(input.active !== undefined ? { active: input.active } : {}),
      },
    });
  } else {
    if (!input.password) {
      throw new HttpError(400, "Escribe una contraseña inicial para el acceso del profesional.");
    }
    const passwordHash = await hashPassword(input.password);
    await prisma.user.create({
      data: {
        businessId,
        staffId: id,
        name: (await prisma.staff.findUniqueOrThrow({ where: { id }, select: { name: true } })).name,
        email: input.email,
        passwordHash,
        role: "STAFF",
        active: input.active ?? true,
      },
    });
  }

  const staff = await prisma.staff.findUniqueOrThrow({ where: { id }, include: staffInclude });
  res.json(toAdminStaff(staff));
});

/** Quita el acceso al panel sin borrar al profesional ni sus citas. */
staffRouter.delete("/:id/access", requireOwner, async (req, res) => {
  const businessId = businessIdOf(res);
  const id = paramOf(req, "id");
  await assertStaff(businessId, id);

  await prisma.user.deleteMany({ where: { staffId: id, businessId } });
  const staff = await prisma.staff.findUniqueOrThrow({ where: { id }, include: staffInclude });
  res.json(toAdminStaff(staff));
});

// ---------------------------------------------------------------------------
// Horario semanal
// ---------------------------------------------------------------------------

const ruleSchema = z
  .object({
    weekday: z.number().int().min(0, "Día inválido.").max(6, "Día inválido."),
    startMinute: z.number().int().min(0).max(1439),
    endMinute: z.number().int().min(1).max(1440),
    breakStartMinute: z.number().int().min(0).max(1439).nullable().optional(),
    breakEndMinute: z.number().int().min(1).max(1440).nullable().optional(),
  })
  .superRefine((rule, ctx) => {
    if (rule.endMinute <= rule.startMinute) {
      ctx.addIssue({ code: "custom", message: "La hora de fin debe ser después del inicio." });
    }

    const hasBreakStart = rule.breakStartMinute !== null && rule.breakStartMinute !== undefined;
    const hasBreakEnd = rule.breakEndMinute !== null && rule.breakEndMinute !== undefined;
    if (hasBreakStart !== hasBreakEnd) {
      ctx.addIssue({ code: "custom", message: "El descanso necesita hora de inicio y de fin." });
      return;
    }
    if (hasBreakStart && hasBreakEnd) {
      if (rule.breakEndMinute! <= rule.breakStartMinute!) {
        ctx.addIssue({ code: "custom", message: "El descanso termina antes de empezar." });
      }
      if (rule.breakStartMinute! < rule.startMinute || rule.breakEndMinute! > rule.endMinute) {
        ctx.addIssue({ code: "custom", message: "El descanso debe estar dentro del horario." });
      }
    }
  });

const scheduleSchema = z.array(ruleSchema).max(21, "Hay demasiados bloques de horario.");

function assertNoOverlap(rules: z.infer<typeof ruleSchema>[]): void {
  const byWeekday = new Map<number, { startMinute: number; endMinute: number }[]>();
  for (const rule of rules) {
    const list = byWeekday.get(rule.weekday) ?? [];
    list.push({ startMinute: rule.startMinute, endMinute: rule.endMinute });
    byWeekday.set(rule.weekday, list);
  }

  for (const [weekday, list] of byWeekday) {
    list.sort((a, b) => a.startMinute - b.startMinute);
    for (let index = 1; index < list.length; index++) {
      const previous = list[index - 1]!;
      const current = list[index]!;
      if (current.startMinute < previous.endMinute) {
        throw new HttpError(400, `Hay bloques de horario que se solapan el día ${weekday}.`);
      }
    }
  }
}

function toScheduleRule(rule: {
  id: string;
  weekday: number;
  startMinute: number;
  endMinute: number;
  breakStartMinute: number | null;
  breakEndMinute: number | null;
}): ScheduleRuleView {
  return {
    id: rule.id,
    weekday: rule.weekday,
    startMinute: rule.startMinute,
    endMinute: rule.endMinute,
    breakStartMinute: rule.breakStartMinute,
    breakEndMinute: rule.breakEndMinute,
  };
}

staffRouter.get("/:id/schedule", async (req, res) => {
  const businessId = businessIdOf(res);
  const id = paramOf(req, "id");
  await assertStaff(businessId, id);

  const rules = await prisma.scheduleRule.findMany({
    where: { businessId, staffId: id },
    orderBy: [{ weekday: "asc" }, { startMinute: "asc" }],
  });
  res.json(rules.map(toScheduleRule));
});

staffRouter.put("/:id/schedule", requireOwner, async (req, res) => {
  const businessId = businessIdOf(res);
  const id = paramOf(req, "id");
  await assertStaff(businessId, id);

  const rules = parse(scheduleSchema, req.body);
  assertNoOverlap(rules);

  const businessHours = await prisma.businessHour.findMany({ where: { businessId, active: true } });
  const openDays = new Map(businessHours.map((hour) => [hour.weekday, hour]));
  for (const rule of rules) {
    const day = openDays.get(rule.weekday);
    if (!day) {
      throw new HttpError(400, `El negocio está cerrado el ${weekdayLabel(rule.weekday).toLowerCase()}.`);
    }
    if (rule.startMinute < day.openMinute || rule.endMinute > day.closeMinute) {
      throw new HttpError(
        400,
        `El turno del ${weekdayLabel(rule.weekday).toLowerCase()} debe estar dentro del horario del negocio (${formatMinute(day.openMinute)}–${formatMinute(day.closeMinute)}).`,
      );
    }
  }

  const created = await prisma.$transaction(async (tx) => {
    await tx.scheduleRule.deleteMany({ where: { businessId, staffId: id } });
    if (rules.length > 0) {
      await tx.scheduleRule.createMany({
        data: rules.map((rule) => ({
          businessId,
          staffId: id,
          weekday: rule.weekday,
          startMinute: rule.startMinute,
          endMinute: rule.endMinute,
          breakStartMinute: rule.breakStartMinute ?? null,
          breakEndMinute: rule.breakEndMinute ?? null,
        })),
      });
    }
    return tx.scheduleRule.findMany({
      where: { businessId, staffId: id },
      orderBy: [{ weekday: "asc" }, { startMinute: "asc" }],
    });
  });

  res.json(created.map(toScheduleRule));
});

// ---------------------------------------------------------------------------
// Ausencias / vacaciones
// ---------------------------------------------------------------------------

const timeOffSchema = z.object({
  startAt: z.coerce.date({ error: "Escribe una fecha de inicio válida." }),
  endAt: z.coerce.date({ error: "Escribe una fecha de fin válida." }),
  reason: z.string().trim().max(200).nullable().optional(),
});

function toTimeOff(entry: { id: string; startAt: Date; endAt: Date; reason: string | null }): TimeOffView {
  return {
    id: entry.id,
    startAt: entry.startAt.toISOString(),
    endAt: entry.endAt.toISOString(),
    reason: entry.reason,
  };
}

staffRouter.get("/:id/time-off", async (req, res) => {
  const businessId = businessIdOf(res);
  const id = paramOf(req, "id");
  await assertStaff(businessId, id);

  const entries = await prisma.timeOff.findMany({
    where: { businessId, staffId: id },
    orderBy: { startAt: "desc" },
  });
  res.json(entries.map(toTimeOff));
});

staffRouter.post("/:id/time-off", requireOwner, async (req, res) => {
  const businessId = businessIdOf(res);
  const id = paramOf(req, "id");
  await assertStaff(businessId, id);

  const input = parse(timeOffSchema, req.body);
  if (input.endAt <= input.startAt) {
    throw new HttpError(400, "La fecha de fin debe ser después de la de inicio.");
  }

  const entry = await prisma.timeOff.create({
    data: {
      businessId,
      staffId: id,
      startAt: input.startAt,
      endAt: input.endAt,
      reason: input.reason || null,
    },
  });

  res.status(201).json(toTimeOff(entry));
});

staffRouter.delete("/:id/time-off/:timeOffId", requireOwner, async (req, res) => {
  const businessId = businessIdOf(res);
  const id = paramOf(req, "id");
  const timeOffId = paramOf(req, "timeOffId");

  const deleted = await prisma.timeOff.deleteMany({
    where: { id: timeOffId, businessId, staffId: id },
  });
  assertFound(deleted.count, "Ausencia no encontrada.");
  res.status(204).end();
});
