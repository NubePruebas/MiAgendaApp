import { Router } from "express";
import { z } from "zod";
import type {
  AdminAgenda,
  AdminAgendaAppointment,
  AdminAgendaStaff,
  AvailabilityResponse,
  BusinessHourView,
} from "@miagendaapp/shared";
import { prisma } from "../../db";
import { HttpError, parse } from "../../http";
import { businessIdOf } from "./helpers";
import {
  endOfLocalDayUtc,
  parseDateString,
  startOfLocalDayUtc,
  weekdayOfDate,
} from "../../lib/timezone";
import { findAvailability } from "../../availability/query";

export const agendaRouter = Router();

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

const agendaQuery = z.object({
  date: dateSchema,
  staffId: z.string().trim().min(1).optional(),
});

agendaRouter.get("/", async (req, res) => {
  const businessId = businessIdOf(res);
  const query = parse(agendaQuery, req.query);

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
    prisma.staff.findMany({
      where: {
        businessId,
        active: true,
        ...(query.staffId ? { id: query.staffId } : {}),
      },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: {
        scheduleRules: {
          where: { weekday, active: true },
          orderBy: { startMinute: "asc" },
        },
        timeOffs: {
          where: { startAt: { lt: dayEnd }, endAt: { gt: dayStart } },
          orderBy: { startAt: "asc" },
        },
      },
    }),
    prisma.appointment.findMany({
      where: {
        businessId,
        startAt: { lt: dayEnd },
        endAt: { gt: dayStart },
        ...(query.staffId ? { staffId: query.staffId } : {}),
      },
      include: {
        client: { select: { name: true, phone: true, email: true, notes: true } },
        staff: { select: { id: true, name: true } },
        items: { orderBy: { sortOrder: "asc" } },
      },
      orderBy: { startAt: "asc" },
    }),
  ]);

  const businessHour: BusinessHourView | null = hour
    ? {
        weekday: hour.weekday,
        openMinute: hour.openMinute,
        closeMinute: hour.closeMinute,
        active: hour.active,
      }
    : null;

  const staffBody: AdminAgendaStaff[] = staff.map((member) => ({
    id: member.id,
    name: member.name,
    title: member.title,
    rules: member.scheduleRules.map((rule) => ({
      startMinute: rule.startMinute,
      endMinute: rule.endMinute,
      breakStartMinute: rule.breakStartMinute,
      breakEndMinute: rule.breakEndMinute,
    })),
    timeOffs: member.timeOffs.map((timeOff) => ({
      startAt: timeOff.startAt.toISOString(),
      endAt: timeOff.endAt.toISOString(),
      reason: timeOff.reason,
    })),
  }));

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

  const body: AdminAgenda = {
    date: query.date,
    timezone: business.timezone,
    businessHour,
    staff: staffBody,
    appointments: appointmentBody,
  };
  res.json(body);
});

const availabilityQuery = z.object({
  date: dateSchema,
  appointmentId: z.string().trim().min(1, "Falta la cita a reprogramar."),
  staffId: z.string().trim().min(1).optional(),
});

agendaRouter.get("/availability", async (req, res) => {
  const businessId = businessIdOf(res);
  const query = parse(availabilityQuery, req.query);

  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: { timezone: true },
  });
  if (!business) throw new HttpError(404, "Negocio no encontrado.");

  const appointment = await prisma.appointment.findFirst({
    where: { id: query.appointmentId, businessId },
    select: { id: true, status: true, items: { select: { serviceId: true } } },
  });
  if (!appointment) throw new HttpError(404, "No encontramos esa cita.");
  if (appointment.status !== "PENDING" && appointment.status !== "CONFIRMED") {
    throw new HttpError(400, "Solo puedes reprogramar citas pendientes o confirmadas.");
  }

  const result = await findAvailability({
    businessId,
    timezone: business.timezone,
    serviceIds: appointment.items.map((item) => item.serviceId),
    date: query.date,
    staffId: query.staffId,
    excludeAppointmentId: appointment.id,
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
