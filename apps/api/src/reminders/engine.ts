import { prisma } from "../db";
import { env } from "../env";
import { logger } from "../lib/logger";
import { phoneDigits } from "../lib/phone";

const RUN_EVERY_MS = 10 * 60 * 1000;

export const whatsappConfigured = Boolean(env.WHATSAPP_API_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID);

function formatDate(value: Date, timezone: string): string {
  return new Intl.DateTimeFormat("es-MX", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: timezone,
  }).format(value);
}

function formatTime(value: Date, timezone: string): string {
  return new Intl.DateTimeFormat("es-MX", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h12",
    timeZone: timezone,
  }).format(value);
}

export function buildReminderMessage(input: {
  businessName: string;
  clientName: string;
  staffName: string;
  startAt: Date;
  timezone: string;
  services: string[];
  cancelToken: string;
}): string {
  const date = formatDate(input.startAt, input.timezone);
  const time = formatTime(input.startAt, input.timezone);
  const services = input.services.length > 0 ? input.services.join(", ") : "tu servicio";
  const cancelUrl = `${env.APP_URL.replace(/\/$/, "")}/cita/${input.cancelToken}`;
  return [
    `Hola ${input.clientName}, te recordamos tu cita en ${input.businessName}.`,
    `📅 ${date} a las ${time}`,
    `💅 ${services}`,
    `👤 Con ${input.staffName}`,
    "",
    `Si no puedes asistir, cancela o mueve tu cita aquí: ${cancelUrl}`,
  ].join("\n");
}

export function whatsappLink(phone: string | null, message: string): string | null {
  const digits = phoneDigits(phone);
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export async function sendWhatsAppMessage(to: string, body: string): Promise<void> {
  if (!whatsappConfigured) throw new Error("WhatsApp Cloud API no está configurado.");
  const digits = phoneDigits(to);
  if (!digits) throw new Error("El teléfono del cliente no es válido.");

  const response = await fetch(
    `https://graph.facebook.com/v21.0/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.WHATSAPP_API_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: digits,
        type: "text",
        text: { preview_url: true, body },
      }),
    },
  );

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`WhatsApp respondió ${response.status}: ${detail.slice(0, 300)}`);
  }
}

/**
 * Genera los recordatorios que faltan para las próximas horas y envía los que ya tocan.
 * Si no hay credenciales de WhatsApp, los deja pendientes para envío manual desde el panel.
 */
export async function runReminderCycle(now = new Date()): Promise<{
  created: number;
  sent: number;
  failed: number;
  skipped: number;
}> {
  let created = 0;
  let sent = 0;
  let failed = 0;
  let skipped = 0;

  const businesses = await prisma.business.findMany({
    where: { status: "ACTIVE", remindersEnabled: true },
    select: { id: true, reminderHoursBefore: true },
  });

  for (const business of businesses) {
    const hours = Math.max(1, Math.min(business.reminderHoursBefore, 168));
    const limit = new Date(now.getTime() + hours * 60 * 60 * 1000);
    const appointments = await prisma.appointment.findMany({
      where: {
        businessId: business.id,
        status: "CONFIRMED",
        startAt: { gt: now, lte: limit },
        reminder: null,
      },
      select: { id: true, startAt: true },
    });

    if (appointments.length > 0) {
      const result = await prisma.reminder.createMany({
        data: appointments.map((appointment) => ({
          businessId: business.id,
          appointmentId: appointment.id,
          scheduledAt: new Date(Math.max(now.getTime(), appointment.startAt.getTime() - hours * 60 * 60 * 1000)),
        })),
        skipDuplicates: true,
      });
      created += result.count;
    }
  }

  // Citas canceladas, completadas o con recordatorios de negocios desactivados ya no se envían.
  const abandoned = await prisma.reminder.updateMany({
    where: {
      status: "PENDING",
      OR: [
        { appointment: { status: { in: ["CANCELLED", "COMPLETED", "NO_SHOW"] } } },
        { business: { remindersEnabled: false } },
      ],
    },
    data: { status: "SKIPPED" },
  });
  skipped += abandoned.count;

  const due = await prisma.reminder.findMany({
    where: { status: "PENDING", scheduledAt: { lte: now } },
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
    take: 50,
    orderBy: { scheduledAt: "asc" },
  });

  for (const reminder of due) {
    const appointment = reminder.appointment;
    if (appointment.status !== "CONFIRMED" || appointment.startAt.getTime() <= now.getTime()) {
      await prisma.reminder.update({ where: { id: reminder.id }, data: { status: "SKIPPED" } });
      skipped += 1;
      continue;
    }

    if (!whatsappConfigured) continue;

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
      await prisma.reminder.update({
        where: { id: reminder.id },
        data: { status: "SENT", sentAt: new Date(), error: null },
      });
      sent += 1;
    } catch (error) {
      await prisma.reminder.update({
        where: { id: reminder.id },
        data: {
          status: "FAILED",
          error: error instanceof Error ? error.message.slice(0, 500) : "Error desconocido",
        },
      });
      failed += 1;
    }
  }

  return { created, sent, failed, skipped };
}

export function startReminderScheduler(): () => void {
  let running = false;

  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const result = await runReminderCycle();
      if (result.created || result.sent || result.failed || result.skipped) {
        logger.info(result, "Recordatorios procesados");
      }
    } catch (error) {
      logger.error({ err: error }, "No se pudieron procesar los recordatorios");
    } finally {
      running = false;
    }
  };

  void tick();
  const interval = setInterval(tick, RUN_EVERY_MS);
  return () => clearInterval(interval);
}
