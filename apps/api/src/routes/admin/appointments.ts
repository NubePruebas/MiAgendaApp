import { Router } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import type { AdminAppointmentSummary, AppointmentStatus } from "@miagendaapp/shared";
import { APPOINTMENT_STATUSES } from "@miagendaapp/shared";
import { prisma } from "../../db";
import { HttpError, parse } from "../../http";
import { findAvailability } from "../../availability/query";
import { localDateString } from "../../lib/timezone";
import { businessIdOf, paramOf } from "./helpers";

export const adminAppointmentsRouter = Router();

adminAppointmentsRouter.get("/pending", async (_req, res) => {
  const businessId = businessIdOf(res);
  const appointments = await prisma.appointment.findMany({
    where: { businessId, status: "PENDING", startAt: { gte: new Date() } },
    include: {
      client: { select: { name: true, phone: true } },
      staff: { select: { id: true, name: true } },
      items: { orderBy: { sortOrder: "asc" }, select: { serviceName: true } },
    },
    orderBy: { startAt: "asc" },
    take: 50,
  });

  const body: AdminAppointmentSummary[] = appointments.map((appointment) => ({
    id: appointment.id,
    status: appointment.status,
    source: appointment.source,
    startAt: appointment.startAt.toISOString(),
    endAt: appointment.endAt.toISOString(),
    createdAt: appointment.createdAt.toISOString(),
    notes: appointment.notes,
    clientName: appointment.client.name,
    clientPhone: appointment.client.phone,
    staffId: appointment.staff.id,
    staffName: appointment.staff.name,
    services: appointment.items.map((item) => item.serviceName),
  }));
  res.json(body);
});

/** Transiciones operativas permitidas en la agenda. */
const STATUS_TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["COMPLETED", "CANCELLED", "NO_SHOW"],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: ["CONFIRMED"],
};

const statusSchema = z.object({
  status: z.enum(APPOINTMENT_STATUSES, { error: "Estado inválido." }),
});

adminAppointmentsRouter.patch("/:id/status", async (req, res) => {
  const businessId = businessIdOf(res);
  const id = paramOf(req, "id");
  const input = parse(statusSchema, req.body);

  const appointment = await prisma.appointment.findFirst({
    where: { id, businessId },
    select: { status: true },
  });
  if (!appointment) throw new HttpError(404, "No encontramos esa cita.");

  if (appointment.status !== input.status && !STATUS_TRANSITIONS[appointment.status].includes(input.status)) {
    throw new HttpError(400, "Ese cambio de estado no está permitido para la cita.");
  }

  const updated = await prisma.appointment.updateMany({
    where: { id, businessId, status: appointment.status },
    data: { status: input.status },
  });
  if (updated.count === 0) {
    throw new HttpError(409, "La cita cambió mientras la editabas. Recarga la agenda.");
  }
  res.json({ ok: true, status: input.status });
});

function isOverlapError(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return error.code === "P2004" || error.message.includes("appointment_no_overlap");
  }
  return error instanceof Error && error.message.includes("appointment_no_overlap");
}

const rescheduleSchema = z.object({
  startAt: z.coerce.date({ error: "Elige una hora válida." }),
  staffId: z.string().trim().min(1).optional(),
});

adminAppointmentsRouter.patch("/:id/reschedule", async (req, res) => {
  const businessId = businessIdOf(res);
  const id = paramOf(req, "id");
  const input = parse(rescheduleSchema, req.body);

  const appointment = await prisma.appointment.findFirst({
    where: { id, businessId },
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
    businessId,
    timezone: appointment.business.timezone,
    serviceIds: appointment.items.map((item) => item.serviceId),
    date,
    staffId: input.staffId ?? appointment.staffId,
    excludeAppointmentId: appointment.id,
  });

  const slot = availability.slots.find((entry) => entry.startAt.getTime() === requestedStart.getTime());
  if (!slot) {
    throw new HttpError(409, "Ese horario ya no está disponible. Elige otra hora.");
  }

  const staffId = input.staffId ?? slot.staffIds[0];
  if (!staffId || !slot.staffIds.includes(staffId)) {
    throw new HttpError(409, "Ese profesional ya no está disponible a esa hora.");
  }

  try {
    await prisma.appointment.update({
      where: { id: appointment.id },
      data: { startAt: slot.startAt, endAt: slot.endAt, staffId },
    });
  } catch (error) {
    if (isOverlapError(error)) {
      throw new HttpError(409, "Ese horario acaba de ocuparse. Elige otra hora.");
    }
    throw error;
  }

  res.json({ ok: true, startAt: slot.startAt.toISOString(), endAt: slot.endAt.toISOString(), staffId });
});
