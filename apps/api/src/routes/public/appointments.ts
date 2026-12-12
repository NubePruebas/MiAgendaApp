import { Router } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import type { AvailabilityResponse, PublicAppointment } from "@miagendaapp/shared";
import {
  BOOKING_MIN_LEAD_MINUTES,
  CANCEL_LIMIT_HOURS,
} from "@miagendaapp/shared";
import { prisma } from "../../db";
import { HttpError, parse } from "../../http";
import { findAvailability } from "../../availability/query";
import { localDateString, parseDateString } from "../../lib/timezone";
import { normalizePhone } from "../../lib/phone";
import { newPublicToken } from "../../lib/tokens";
import { paramOf } from "../admin/helpers";
import { loadBusiness } from "./load-business";

export const publicAppointmentsRouter = Router();

function isOverlapError(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return error.code === "P2004" || error.message.includes("appointment_no_overlap");
  }
  return error instanceof Error && error.message.includes("appointment_no_overlap");
}

export async function publicAppointmentView(token: string): Promise<PublicAppointment> {
  const appointment = await prisma.appointment.findUnique({
    where: { cancelToken: token },
    select: {
      cancelToken: true,
      status: true,
      startAt: true,
      endAt: true,
      createdAt: true,
      notes: true,
      client: { select: { name: true, phone: true, email: true } },
      staff: { select: { id: true, name: true } },
      business: {
        select: {
          name: true,
          slug: true,
          address: true,
          phone: true,
          whatsappPhone: true,
          instagram: true,
          facebookUrl: true,
          tiktokUrl: true,
          websiteUrl: true,
          logoUrl: true,
          accentColor: true,
          timezone: true,
        },
      },
      items: {
        orderBy: { sortOrder: "asc" },
        select: { serviceId: true, serviceName: true, durationMin: true, priceCents: true },
      },
      review: { select: { rating: true, comment: true, approved: true, createdAt: true } },
    },
  });

  if (!appointment) throw new HttpError(404, "No encontramos esa cita.");

  const cancelDeadline = new Date(appointment.startAt.getTime() - CANCEL_LIMIT_HOURS * 60 * 60 * 1000);
  const finished =
    appointment.status === "CANCELLED" || appointment.status === "COMPLETED" || appointment.status === "NO_SHOW";
  const canCancel = !finished && Date.now() <= cancelDeadline.getTime();
  const canReschedule = canCancel;
  const canReview = appointment.status === "COMPLETED" && !appointment.review;

  return {
    token: appointment.cancelToken,
    status: appointment.status,
    startAt: appointment.startAt.toISOString(),
    endAt: appointment.endAt.toISOString(),
    createdAt: appointment.createdAt.toISOString(),
    timezone: appointment.business.timezone,
    client: {
      name: appointment.client.name,
      phone: appointment.client.phone,
      email: appointment.client.email,
      notes: appointment.notes,
    },
    staff: appointment.staff,
    business: {
      name: appointment.business.name,
      slug: appointment.business.slug,
      address: appointment.business.address,
      phone: appointment.business.phone,
      whatsappPhone: appointment.business.whatsappPhone,
      instagram: appointment.business.instagram,
      facebookUrl: appointment.business.facebookUrl,
      tiktokUrl: appointment.business.tiktokUrl,
      websiteUrl: appointment.business.websiteUrl,
      logoUrl: appointment.business.logoUrl,
      accentColor: appointment.business.accentColor,
    },
    services: appointment.items.map((item) => ({
      id: item.serviceId,
      name: item.serviceName,
      durationMin: item.durationMin,
      priceCents: item.priceCents,
    })),
    canCancel,
    cancelDeadline: cancelDeadline.toISOString(),
    canReschedule,
    canReview,
    review: appointment.review
      ? {
          rating: appointment.review.rating,
          comment: appointment.review.comment,
          approved: appointment.review.approved,
          createdAt: appointment.review.createdAt.toISOString(),
        }
      : null,
  };
}

const bookingSchema = z.object({
  serviceIds: z.array(z.string().trim().min(1)).min(1, "Elige al menos un servicio.").max(5),
  staffId: z.string().trim().min(1).nullable().optional(),
  startAt: z.coerce.date({ error: "Elige una hora válida." }),
  client: z.object({
    name: z.string().trim().min(2, "Escribe tu nombre completo.").max(80),
    phone: z.string().trim().min(7, "Escribe un teléfono válido.").max(30),
    email: z
      .union([z.string().trim().toLowerCase().email("Escribe un correo válido.").max(120), z.literal("")])
      .nullable()
      .optional(),
    notes: z.string().trim().max(500).nullable().optional(),
  }),
});

publicAppointmentsRouter.post("/b/:slug/appointments", async (req, res) => {
  const slug = paramOf(req, "slug");
  const input = parse(bookingSchema, req.body);
  const business = await loadBusiness(slug);

  const serviceIds = [...new Set(input.serviceIds)];
  const date = localDateString(input.startAt, business.timezone);

  const availability = await findAvailability({
    businessId: business.id,
    timezone: business.timezone,
    serviceIds,
    date,
    staffId: input.staffId ?? undefined,
  });

  const requestedStart = new Date(Math.floor(input.startAt.getTime() / 1000) * 1000);
  const slot = availability.slots.find((entry) => entry.startAt.getTime() === requestedStart.getTime());
  if (!slot) {
    throw new HttpError(409, "Ese horario ya no está disponible. Elige otra hora.");
  }

  const staffId = input.staffId ?? slot.staffIds[0];
  if (!staffId || !slot.staffIds.includes(staffId)) {
    throw new HttpError(409, "Ese profesional ya no está disponible a esa hora.");
  }

  const phone = normalizePhone(input.client.phone);
  const requiresApproval =
    !business.autoConfirmAppointments || availability.services.some((service) => service.requiresApproval);

  const client = await prisma.client.upsert({
    where: { businessId_phone: { businessId: business.id, phone } },
    update: {
      name: input.client.name,
      ...(input.client.email !== undefined ? { email: input.client.email || null } : {}),
    },
    create: {
      businessId: business.id,
      name: input.client.name,
      phone,
      email: input.client.email || null,
    },
  });

  let created;
  try {
    created = await prisma.appointment.create({
      data: {
        businessId: business.id,
        clientId: client.id,
        staffId,
        cancelToken: newPublicToken(),
        startAt: slot.startAt,
        endAt: slot.endAt,
        status: requiresApproval ? "PENDING" : "CONFIRMED",
        source: "ONLINE",
        notes: input.client.notes || null,
        items: {
          create: availability.services.map((service, index) => ({
            serviceId: service.id,
            serviceName: service.name,
            durationMin: service.durationMin,
            bufferMin: service.bufferMin,
            priceCents: service.priceCents,
            sortOrder: index,
          })),
        },
      },
      select: { cancelToken: true },
    });
  } catch (error) {
    if (isOverlapError(error)) {
      throw new HttpError(409, "Ese horario acaba de ocuparse. Elige otra hora.");
    }
    throw error;
  }

  res.status(201).json(await publicAppointmentView(created.cancelToken));
});

publicAppointmentsRouter.get("/appointments/:token", async (req, res) => {
  const token = paramOf(req, "token");
  res.json(await publicAppointmentView(token));
});

publicAppointmentsRouter.post("/appointments/:token/cancel", async (req, res) => {
  const token = paramOf(req, "token");
  const appointment = await prisma.appointment.findUnique({
    where: { cancelToken: token },
    select: { id: true, status: true, startAt: true },
  });
  if (!appointment) throw new HttpError(404, "No encontramos esa cita.");
  if (appointment.status === "CANCELLED") throw new HttpError(400, "Esta cita ya está cancelada.");
  if (appointment.status === "COMPLETED" || appointment.status === "NO_SHOW") {
    throw new HttpError(400, "Esta cita ya no se puede cancelar.");
  }

  const deadline = appointment.startAt.getTime() - CANCEL_LIMIT_HOURS * 60 * 60 * 1000;
  if (Date.now() > deadline) {
    throw new HttpError(
      400,
      `Solo puedes cancelar hasta ${CANCEL_LIMIT_HOURS} horas antes. Contacta directamente al negocio.`,
    );
  }

  await prisma.appointment.update({
    where: { id: appointment.id },
    data: { status: "CANCELLED" },
  });

  res.json(await publicAppointmentView(token));
});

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

async function reschedulableAppointment(token: string) {
  const appointment = await prisma.appointment.findUnique({
    where: { cancelToken: token },
    select: {
      id: true,
      status: true,
      startAt: true,
      staffId: true,
      businessId: true,
      items: { select: { serviceId: true } },
      business: { select: { timezone: true } },
    },
  });
  if (!appointment) throw new HttpError(404, "No encontramos esa cita.");
  if (appointment.status !== "PENDING" && appointment.status !== "CONFIRMED") {
    throw new HttpError(400, "Esta cita ya no se puede mover.");
  }
  const deadline = appointment.startAt.getTime() - CANCEL_LIMIT_HOURS * 60 * 60 * 1000;
  if (Date.now() > deadline) {
    throw new HttpError(
      400,
      `Solo puedes reprogramar hasta ${CANCEL_LIMIT_HOURS} horas antes. Contacta directamente al negocio.`,
    );
  }
  return appointment;
}

publicAppointmentsRouter.get("/appointments/:token/availability", async (req, res) => {
  const token = paramOf(req, "token");
  const query = parse(z.object({ date: dateSchema }), req.query);
  const appointment = await reschedulableAppointment(token);

  const result = await findAvailability({
    businessId: appointment.businessId,
    timezone: appointment.business.timezone,
    serviceIds: appointment.items.map((item) => item.serviceId),
    date: query.date,
    staffId: appointment.staffId,
    leadMinutes: BOOKING_MIN_LEAD_MINUTES,
    excludeAppointmentId: appointment.id,
  });

  const body: AvailabilityResponse = {
    date: query.date,
    timezone: appointment.business.timezone,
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

publicAppointmentsRouter.post("/appointments/:token/reschedule", async (req, res) => {
  const token = paramOf(req, "token");
  const input = parse(
    z.object({ startAt: z.coerce.date({ error: "Elige una hora válida." }) }),
    req.body,
  );
  const appointment = await reschedulableAppointment(token);

  const requestedStart = new Date(Math.floor(input.startAt.getTime() / 1000) * 1000);
  const date = localDateString(requestedStart, appointment.business.timezone);

  const availability = await findAvailability({
    businessId: appointment.businessId,
    timezone: appointment.business.timezone,
    serviceIds: appointment.items.map((item) => item.serviceId),
    date,
    staffId: appointment.staffId,
    leadMinutes: BOOKING_MIN_LEAD_MINUTES,
    excludeAppointmentId: appointment.id,
  });

  const slot = availability.slots.find((entry) => entry.startAt.getTime() === requestedStart.getTime());
  if (!slot) {
    throw new HttpError(409, "Ese horario ya no está disponible. Elige otra hora.");
  }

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

  // El recordatorio anterior ya no aplica: el programador crea uno nuevo con la fecha movida.
  await prisma.reminder.deleteMany({ where: { appointmentId: appointment.id } });

  res.json(await publicAppointmentView(token));
});

const reviewSchema = z.object({
  rating: z.number().int().min(1, "Elige de 1 a 5 estrellas.").max(5, "Elige de 1 a 5 estrellas."),
  comment: z.string().trim().max(600, "La reseña es demasiado larga.").nullable().optional(),
});

publicAppointmentsRouter.post("/appointments/:token/review", async (req, res) => {
  const token = paramOf(req, "token");
  const input = parse(reviewSchema, req.body);

  const appointment = await prisma.appointment.findUnique({
    where: { cancelToken: token },
    select: {
      id: true,
      status: true,
      businessId: true,
      clientId: true,
      review: { select: { id: true } },
    },
  });
  if (!appointment) throw new HttpError(404, "No encontramos esa cita.");
  if (appointment.status !== "COMPLETED") {
    throw new HttpError(400, "Solo puedes dejar reseña cuando la cita esté completada.");
  }
  if (appointment.review) {
    throw new HttpError(409, "Ya dejaste una reseña para esta cita.");
  }

  try {
    await prisma.review.create({
      data: {
        businessId: appointment.businessId,
        appointmentId: appointment.id,
        clientId: appointment.clientId,
        rating: input.rating,
        comment: input.comment || null,
        approved: false,
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new HttpError(409, "Ya dejaste una reseña para esta cita.");
    }
    throw error;
  }

  res.status(201).json(await publicAppointmentView(token));
});
