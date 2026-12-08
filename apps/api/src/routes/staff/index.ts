import { Router } from "express";
import { z } from "zod";
import type {
  AdminAgendaAppointment,
  AdminAgendaStaff,
  AppointmentStatus,
  AvailabilityResponse,
  BusinessHourView,
  StaffAgenda,
  StaffProfile,
} from "@miagendaapp/shared";
import { APPOINTMENT_STATUSES } from "@miagendaapp/shared";
import { prisma } from "../../db";
import { HttpError, parse } from "../../http";
import { currentUser, requireStaff } from "../../auth/session";
import { createAppointment, isOverlapError } from "../../appointments/create";
import { findAvailability } from "../../availability/query";
import {
  endOfLocalDayUtc,
  localDateString,
  parseDateString,
  startOfLocalDayUtc,
  weekdayOfDate,
} from "../../lib/timezone";
import { paramOf } from "../admin/helpers";

export const staffRouter = Router();
staffRouter.use(requireStaff);

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Usa el formato de fecha YYYY-MM-DD.")
  .refine((value) => {
    try {
      parseDateString(value);
      return true;
    } catch {
      return false;
    }
  }, "La fecha no existe en el calendario.");

function staffIdOf(res: Parameters<typeof currentUser>[0]): string {
  const staffId = currentUser(res).staffId;
  if (!staffId) throw new HttpError(403, "Tu cuenta no está ligada a un profesional.");
  return staffId;
}

const STATUS_TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["COMPLETED", "CANCELLED", "NO_SHOW"],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: ["CONFIRMED"],
};

staffRouter.get("/profile", async (_req, res) => {
  const user = currentUser(res);
  const staff = await prisma.staff.findFirst({
    where: { id: user.staffId ?? "__none__", businessId: user.businessId ?? "__none__" },
    include: {
      services: {
        where: { service: { active: true } },
        include: {
          service: {
            select: { id: true, name: true, durationMin: true, bufferMin: true, priceCents: true },
          },
        },
      },
      business: { select: { name: true, slug: true, timezone: true, currency: true, accentColor: true } },
    },
  });
  if (!staff) throw new HttpError(404, "No encontramos tu perfil de profesional.");

  const body: StaffProfile = {
    staffId: staff.id,
    name: staff.name,
    title: staff.title,
    business: staff.business,
    services: staff.services
      .map((link) => link.service)
      .sort((a, b) => a.name.localeCompare(b.name, "es")),
  };
  res.json(body);
});

staffRouter.get("/agenda", async (req, res) => {
  const user = currentUser(res);
  const businessId = user.businessId!;
  const staffId = staffIdOf(res);
  const query = parse(z.object({ date: dateSchema }), req.query);

  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: { timezone: true },
  });
  if (!business) throw new HttpError(404, "Negocio no encontrado.");

  const dayStart = startOfLocalDayUtc(query.date, business.timezone);
  const dayEnd = endOfLocalDayUtc(query.date, business.timezone);
  const weekday = weekdayOfDate(query.date);

  const [hour, staff, appointments] = await Promise.all([
    prisma.businessHour.findFirst({ where: { businessId, weekday } }),
    prisma.staff.findFirst({
      where: { id: staffId, businessId },
      include: {
        scheduleRules: { where: { weekday, active: true }, orderBy: { startMinute: "asc" } },
        timeOffs: { where: { startAt: { lt: dayEnd }, endAt: { gt: dayStart } }, orderBy: { startAt: "asc" } },
      },
    }),
    prisma.appointment.findMany({
      where: { businessId, staffId, startAt: { lt: dayEnd }, endAt: { gt: dayStart } },
      include: {
        client: { select: { name: true, phone: true, email: true, notes: true } },
        staff: { select: { id: true, name: true } },
        items: { orderBy: { sortOrder: "asc" } },
      },
      orderBy: { startAt: "asc" },
    }),
  ]);
  if (!staff) throw new HttpError(404, "No encontramos tu perfil de profesional.");

  const businessHour: BusinessHourView | null = hour
    ? { weekday: hour.weekday, openMinute: hour.openMinute, closeMinute: hour.closeMinute, active: hour.active }
    : null;

  const staffBody: AdminAgendaStaff = {
    id: staff.id,
    name: staff.name,
    title: staff.title,
    rules: staff.scheduleRules.map((rule) => ({
      startMinute: rule.startMinute,
      endMinute: rule.endMinute,
      breakStartMinute: rule.breakStartMinute,
      breakEndMinute: rule.breakEndMinute,
    })),
    timeOffs: staff.timeOffs.map((timeOff) => ({
      startAt: timeOff.startAt.toISOString(),
      endAt: timeOff.endAt.toISOString(),
      reason: timeOff.reason,
    })),
  };

  const appointmentBody: AdminAgendaAppointment[] = appointments.map((appointment) => ({
    id: appointment.id,
    status: appointment.status,
    source: appointment.source,
    startAt: appointment.startAt.toISOString(),
    endAt: appointment.endAt.toISOString(),
    createdAt: appointment.createdAt.toISOString(),
    notes: appointment.notes,
    cancelToken: appointment.cancelToken,
    client: appointment.client,
    staffId: appointment.staff.id,
    staffName: appointment.staff.name,
    items: appointment.items.map((item) => ({
      serviceId: item.serviceId,
      serviceName: item.serviceName,
      durationMin: item.durationMin,
      priceCents: item.priceCents,
    })),
  }));

  const body: StaffAgenda = {
    date: query.date,
    timezone: business.timezone,
    businessHour,
    staff: staffBody,
    appointments: appointmentBody,
  };
  res.json(body);
});

staffRouter.get("/availability", async (req, res) => {
  const user = currentUser(res);
  const staffId = staffIdOf(res);
  const query = parse(
    z.object({
      date: dateSchema,
      serviceIds: z.string().trim().min(1, "Elige un servicio."),
    }),
    req.query,
  );

  const business = await prisma.business.findUnique({
    where: { id: user.businessId! },
    select: { timezone: true },
  });
  if (!business) throw new HttpError(404, "Negocio no encontrado.");

  const serviceIds = query.serviceIds.split(",").map((value) => value.trim()).filter(Boolean);
  const result = await findAvailability({
    businessId: user.businessId!,
    timezone: business.timezone,
    serviceIds,
    date: query.date,
    staffId,
    leadMinutes: 0,
  });

  const body: AvailabilityResponse = {
    date: query.date,
    timezone: business.timezone,
    durationMin: result.durationMin,
    slotStepMin: result.slotStepMin,
    slots: result.slots.map((slot) => ({
      startAt: slot.startAt.toISOString(),
      endAt: slot.endAt.toISOString(),
      staffIds: slot.staffIds,
    })),
  };
  res.json(body);
});

const createSchema = z.object({
  clientName: z.string().trim().min(2, "Escribe el nombre del cliente.").max(80),
  clientPhone: z.string().trim().min(7, "Escribe un teléfono válido.").max(30),
  clientEmail: z
    .union([z.string().trim().toLowerCase().email("Escribe un correo válido.").max(120), z.literal("")])
    .nullable()
    .optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  serviceIds: z.array(z.string().trim().min(1)).min(1, "Elige al menos un servicio.").max(5),
  startAt: z.coerce.date({ error: "Elige una hora válida." }),
});

staffRouter.post("/appointments", async (req, res) => {
  const user = currentUser(res);
  const staffId = staffIdOf(res);
  const input = parse(createSchema, req.body);

  const business = await prisma.business.findUnique({
    where: { id: user.businessId! },
    select: { timezone: true },
  });
  if (!business) throw new HttpError(404, "Negocio no encontrado.");

  const created = await createAppointment({
    businessId: user.businessId!,
    timezone: business.timezone,
    serviceIds: input.serviceIds,
    staffId,
    startAt: input.startAt,
    status: "CONFIRMED",
    source: "RECEPTION",
    leadMinutes: 0,
    client: {
      name: input.clientName,
      phone: input.clientPhone,
      email: input.clientEmail,
      notes: input.notes,
    },
  });

  res.status(201).json({
    id: created.id,
    cancelToken: created.cancelToken,
    staffId: created.staffId,
    status: created.status,
    startAt: created.startAt.toISOString(),
    endAt: created.endAt.toISOString(),
  });
});

staffRouter.patch("/appointments/:id/status", async (req, res) => {
  const user = currentUser(res);
  const staffId = staffIdOf(res);
  const id = paramOf(req, "id");
  const input = parse(z.object({ status: z.enum(APPOINTMENT_STATUSES) }), req.body);

  const appointment = await prisma.appointment.findFirst({
    where: { id, businessId: user.businessId!, staffId },
    select: { status: true },
  });
  if (!appointment) throw new HttpError(404, "No encontramos esa cita.");

  if (appointment.status !== input.status && !STATUS_TRANSITIONS[appointment.status].includes(input.status)) {
    throw new HttpError(400, "Ese cambio de estado no está permitido para la cita.");
  }

  const updated = await prisma.appointment.updateMany({
    where: { id, staffId, status: appointment.status },
    data: { status: input.status },
  });
  if (updated.count === 0) throw new HttpError(409, "La cita cambió mientras la editabas. Recarga la agenda.");
  res.json({ ok: true, status: input.status });
});

staffRouter.patch("/appointments/:id/reschedule", async (req, res) => {
  const user = currentUser(res);
  const staffId = staffIdOf(res);
  const id = paramOf(req, "id");
  const input = parse(
    z.object({ startAt: z.coerce.date({ error: "Elige una hora válida." }) }),
    req.body,
  );

  const appointment = await prisma.appointment.findFirst({
    where: { id, businessId: user.businessId!, staffId },
    include: {
      items: { select: { serviceId: true } },
      business: { select: { timezone: true } },
    },
  });
  if (!appointment) throw new HttpError(404, "No encontramos esa cita.");
  if (appointment.status !== "PENDING" && appointment.status !== "CONFIRMED") {
    throw new HttpError(400, "Solo puedes reprogramar citas pendientes o confirmadas.");
  }

  const requestedStart = new Date(Math.floor(input.startAt.getTime() / 1000) * 1000);
  const date = localDateString(requestedStart, appointment.business.timezone);

  const availability = await findAvailability({
    businessId: user.businessId!,
    timezone: appointment.business.timezone,
    serviceIds: appointment.items.map((item) => item.serviceId),
    date,
    staffId,
    leadMinutes: 0,
    excludeAppointmentId: appointment.id,
  });

  const slot = availability.slots.find((entry) => entry.startAt.getTime() === requestedStart.getTime());
  if (!slot) throw new HttpError(409, "Ese horario ya no está disponible. Elige otra hora.");

  try {
    await prisma.appointment.update({
      where: { id: appointment.id },
      data: { startAt: slot.startAt, endAt: slot.endAt },
    });
  } catch (error) {
    if (isOverlapError(error)) {
      throw new HttpError(409, "Ese horario acaba de ocuparse. Elige otra hora.");
    }
    throw error;
  }
  await prisma.reminder.deleteMany({ where: { appointmentId: appointment.id } });

  res.json({ ok: true, startAt: slot.startAt.toISOString(), endAt: slot.endAt.toISOString() });
});
