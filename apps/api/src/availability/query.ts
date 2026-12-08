import { BOOKING_MAX_DAYS_AHEAD, BOOKING_MIN_LEAD_MINUTES, SLOT_STEP_MINUTES } from "@miagendaapp/shared";
import { prisma } from "../db";
import { HttpError } from "../http";
import { computeAvailability, type AvailabilitySlot } from "./engine";
import { endOfLocalDayUtc, startOfLocalDayUtc } from "../lib/timezone";

export type AvailabilityService = {
  id: string;
  name: string;
  durationMin: number;
  bufferMin: number;
  priceCents: number;
  requiresApproval: boolean;
};

export type AvailabilityResult = {
  services: AvailabilityService[];
  durationMin: number;
  slotStepMin: number;
  slots: AvailabilitySlot[];
};

type AvailabilityInput = {
  businessId: string;
  timezone: string;
  serviceIds: string[];
  date: string;
  staffId?: string;
  now?: Date;
  /** Anticipación mínima; el panel puede registrar citas para dentro de unos minutos. */
  leadMinutes?: number;
  /** Cita que se está reprogramando: no debe bloquear sus propias horas. */
  excludeAppointmentId?: string;
};

/** Calcula la disponibilidad real de un negocio para una fecha local. */
export async function findAvailability(input: AvailabilityInput): Promise<AvailabilityResult> {
  const services = await prisma.service.findMany({
    where: { businessId: input.businessId, id: { in: input.serviceIds }, active: true },
    select: {
      id: true,
      name: true,
      durationMin: true,
      bufferMin: true,
      priceCents: true,
      requiresApproval: true,
    },
  });
  if (services.length !== input.serviceIds.length) {
    throw new HttpError(400, "Uno de los servicios no está disponible para reservar.");
  }

  const durationMin = services.reduce((total, service) => total + service.durationMin + service.bufferMin, 0);
  const dayStart = startOfLocalDayUtc(input.date, input.timezone);
  const dayEnd = endOfLocalDayUtc(input.date, input.timezone);

  const members = await prisma.staff.findMany({
    where: {
      businessId: input.businessId,
      active: true,
      ...(input.staffId ? { id: input.staffId } : {}),
      AND: input.serviceIds.map((serviceId) => ({ services: { some: { serviceId } } })),
    },
    include: {
      scheduleRules: { where: { active: true } },
      timeOffs: { where: { endAt: { gt: dayStart }, startAt: { lt: dayEnd } } },
      appointments: {
        where: {
          status: { notIn: ["CANCELLED", "NO_SHOW"] },
          startAt: { lt: dayEnd },
          endAt: { gt: dayStart },
          ...(input.excludeAppointmentId ? { id: { not: input.excludeAppointmentId } } : {}),
        },
        select: { startAt: true, endAt: true },
      },
    },
  });

  if (input.staffId && members.length === 0) {
    throw new HttpError(404, "Ese profesional no puede realizar los servicios elegidos.");
  }

  const businessHours = await prisma.businessHour.findMany({
    where: { businessId: input.businessId },
    select: { weekday: true, openMinute: true, closeMinute: true, active: true },
  });

  const slots = computeAvailability({
    date: input.date,
    timezone: input.timezone,
    now: input.now ?? new Date(),
    durationMin,
    slotStepMin: SLOT_STEP_MINUTES,
    leadMinutes: input.leadMinutes ?? BOOKING_MIN_LEAD_MINUTES,
    maxDaysAhead: BOOKING_MAX_DAYS_AHEAD,
    businessHours,
    staff: members.map((member) => ({
      id: member.id,
      rules: member.scheduleRules,
      timeOffs: member.timeOffs,
      appointments: member.appointments,
    })),
  });

  return { services, durationMin, slotStepMin: SLOT_STEP_MINUTES, slots };
}
