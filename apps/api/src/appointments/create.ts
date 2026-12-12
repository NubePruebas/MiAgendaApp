import { Prisma } from "@prisma/client";
import type { AppointmentSource, AppointmentStatus } from "@miagendaapp/shared";
import { prisma } from "../db";
import { HttpError } from "../http";
import { findAvailability } from "../availability/query";
import { localDateString } from "../lib/timezone";
import { normalizePhone } from "../lib/phone";
import { newPublicToken } from "../lib/tokens";

export function isOverlapError(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return error.code === "P2004" || error.message.includes("appointment_no_overlap");
  }
  return error instanceof Error && error.message.includes("appointment_no_overlap");
}

type CreateAppointmentInput = {
  businessId: string;
  timezone: string;
  serviceIds: string[];
  staffId?: string;
  startAt: Date;
  status: Extract<AppointmentStatus, "PENDING" | "CONFIRMED">;
  source: AppointmentSource;
  client: {
    name: string;
    phone: string;
    email?: string | null;
    notes?: string | null;
  };
  /** El panel puede agendar para dentro de unos minutos. */
  leadMinutes?: number;
};

export type CreatedAppointment = {
  id: string;
  cancelToken: string;
  staffId: string;
  startAt: Date;
  endAt: Date;
  status: AppointmentStatus;
};

/**
 * Crea una cita validando de nuevo el hueco contra el motor de disponibilidad.
 * La restricción `appointment_no_overlap` es la última defensa ante carreras.
 */
export async function createAppointment(input: CreateAppointmentInput): Promise<CreatedAppointment> {
  const serviceIds = [...new Set(input.serviceIds)];
  if (serviceIds.length === 0) throw new HttpError(400, "Elige al menos un servicio.");

  const date = localDateString(input.startAt, input.timezone);
  const availability = await findAvailability({
    businessId: input.businessId,
    timezone: input.timezone,
    serviceIds,
    date,
    staffId: input.staffId,
    ...(input.leadMinutes !== undefined ? { leadMinutes: input.leadMinutes } : {}),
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
  const client = await prisma.client.upsert({
    where: { businessId_phone: { businessId: input.businessId, phone } },
    update: {
      name: input.client.name,
      ...(input.client.email !== undefined ? { email: input.client.email || null } : {}),
    },
    create: {
      businessId: input.businessId,
      name: input.client.name,
      phone,
      email: input.client.email || null,
    },
  });

  try {
    const created = await prisma.appointment.create({
      data: {
        businessId: input.businessId,
        clientId: client.id,
        staffId,
        cancelToken: newPublicToken(),
        startAt: slot.startAt,
        endAt: slot.endAt,
        status: input.status,
        source: input.source,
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
      select: { id: true, cancelToken: true },
    });

    return {
      id: created.id,
      cancelToken: created.cancelToken,
      staffId,
      startAt: slot.startAt,
      endAt: slot.endAt,
      status: input.status,
    };
  } catch (error) {
    if (isOverlapError(error)) {
      throw new HttpError(409, "Ese horario acaba de ocuparse. Elige otra hora.");
    }
    throw error;
  }
}
