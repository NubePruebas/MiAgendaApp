import { Router } from "express";
import type { AdminReminder, RemindersResponse } from "@miagendaapp/shared";
import { prisma } from "../../db";
import { env } from "../../env";
import { HttpError } from "../../http";
import {
  buildReminderMessage,
  sendWhatsAppMessage,
  whatsappConfigured,
  whatsappLink,
} from "../../reminders/engine";
import { businessIdOf, paramOf } from "./helpers";

export const adminRemindersRouter = Router();

function cancelUrl(token: string): string {
  return `${env.APP_URL.replace(/\/$/, "")}/cita/${token}`;
}

adminRemindersRouter.get("/", async (_req, res) => {
  const businessId = businessIdOf(res);
  const now = new Date();

  const [reminders, groups] = await Promise.all([
    prisma.reminder.findMany({
      where: { businessId, appointment: { startAt: { gt: new Date(now.getTime() - 2 * 60 * 60 * 1000) } } },
      include: {
        appointment: {
          include: {
            client: { select: { name: true, phone: true } },
            staff: { select: { name: true } },
            business: { select: { name: true, timezone: true } },
            items: { orderBy: { sortOrder: "asc" }, select: { serviceName: true } },
          },
        },
      },
      orderBy: { appointment: { startAt: "asc" } },
      take: 200,
    }),
    prisma.reminder.groupBy({ by: ["status"], where: { businessId }, _count: { _all: true } }),
  ]);

  const body: RemindersResponse = {
    whatsappConfigured,
    summary: { pending: 0, sent: 0, skipped: 0, failed: 0 },
    reminders: reminders.map((reminder) => {
      const appointment = reminder.appointment;
      const message = buildReminderMessage({
        businessName: appointment.business.name,
        clientName: appointment.client.name,
        staffName: appointment.staff.name,
        startAt: appointment.startAt,
        timezone: appointment.business.timezone,
        services: appointment.items.map((item) => item.serviceName),
        cancelToken: appointment.cancelToken,
      });
      const view: AdminReminder = {
        id: reminder.id,
        appointmentId: appointment.id,
        status: reminder.status,
        scheduledAt: reminder.scheduledAt.toISOString(),
        sentAt: reminder.sentAt?.toISOString() ?? null,
        error: reminder.error,
        clientName: appointment.client.name,
        clientPhone: appointment.client.phone,
        staffName: appointment.staff.name,
        startAt: appointment.startAt.toISOString(),
        timezone: appointment.business.timezone,
        services: appointment.items.map((item) => item.serviceName),
        message,
        whatsappUrl: whatsappLink(appointment.client.phone, message),
        cancelUrl: cancelUrl(appointment.cancelToken),
      };
      return view;
    }),
  };

  for (const group of groups) {
    if (group.status === "PENDING") body.summary.pending = group._count._all;
    if (group.status === "SENT") body.summary.sent = group._count._all;
    if (group.status === "SKIPPED") body.summary.skipped = group._count._all;
    if (group.status === "FAILED") body.summary.failed = group._count._all;
  }

  res.json(body);
});

adminRemindersRouter.post("/:id/mark-sent", async (req, res) => {
  const businessId = businessIdOf(res);
  const id = paramOf(req, "id");
  const reminder = await prisma.reminder.findFirst({ where: { id, businessId }, select: { id: true } });
  if (!reminder) throw new HttpError(404, "No encontramos ese recordatorio.");

  await prisma.reminder.update({
    where: { id },
    data: { status: "SENT", sentAt: new Date(), error: null },
  });
  res.json({ ok: true });
});

adminRemindersRouter.post("/:id/send", async (req, res) => {
  const businessId = businessIdOf(res);
  const id = paramOf(req, "id");
  if (!whatsappConfigured) {
    throw new HttpError(
      400,
      "WhatsApp automático no está configurado. Usa el botón de WhatsApp y marca el recordatorio como enviado.",
    );
  }

  const reminder = await prisma.reminder.findFirst({
    where: { id, businessId },
    include: {
      appointment: {
        include: {
          client: { select: { name: true, phone: true } },
          staff: { select: { name: true } },
          business: { select: { name: true, timezone: true } },
          items: { orderBy: { sortOrder: "asc" }, select: { serviceName: true } },
        },
      },
    },
  });
  if (!reminder) throw new HttpError(404, "No encontramos ese recordatorio.");

  const appointment = reminder.appointment;
  const message = buildReminderMessage({
    businessName: appointment.business.name,
    clientName: appointment.client.name,
    staffName: appointment.staff.name,
    startAt: appointment.startAt,
    timezone: appointment.business.timezone,
    services: appointment.items.map((item) => item.serviceName),
    cancelToken: appointment.cancelToken,
  });

  try {
    await sendWhatsAppMessage(appointment.client.phone, message);
  } catch (error) {
    await prisma.reminder.update({
      where: { id },
      data: {
        status: "FAILED",
        error: error instanceof Error ? error.message.slice(0, 500) : "Error desconocido",
      },
    });
    throw new HttpError(502, "No se pudo enviar por WhatsApp. Revisa la configuración o envíalo a mano.");
  }

  await prisma.reminder.update({
    where: { id },
    data: { status: "SENT", sentAt: new Date(), error: null },
  });
  res.json({ ok: true });
});
