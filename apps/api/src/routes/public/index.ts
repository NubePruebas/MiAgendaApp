import { Router } from "express";
import { z } from "zod";
import type {
  AvailabilityResponse,
  BusinessHourView,
  PublicBusiness,
  PublicService,
  PublicStaff,
} from "@miagendaapp/shared";
import { SLOT_STEP_MINUTES, BOOKING_MAX_DAYS_AHEAD, BOOKING_MIN_LEAD_MINUTES } from "@miagendaapp/shared";
import { prisma } from "../../db";
import { HttpError, parse } from "../../http";
import { computeAvailability } from "../../availability/engine";
import { endOfLocalDayUtc, parseDateString, startOfLocalDayUtc } from "../../lib/timezone";
import { paramOf } from "../admin/helpers";

export const publicRouter = Router();

const DEFAULT_OPEN = 9 * 60;
const DEFAULT_CLOSE = 20 * 60;

function toPublicHours(
  hours: Array<{ weekday: number; openMinute: number; closeMinute: number; active: boolean }>,
): BusinessHourView[] {
  const stored = new Map(hours.map((hour) => [hour.weekday, hour]));
  return Array.from({ length: 7 }, (_, weekday) => {
    const hour = stored.get(weekday);
    return {
      weekday,
      openMinute: hour?.openMinute ?? DEFAULT_OPEN,
      closeMinute: hour?.closeMinute ?? DEFAULT_CLOSE,
      active: hour?.active ?? false,
    };
  });
}

async function loadBusiness(slug: string) {
  const business = await prisma.business.findUnique({
    where: { slug },
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      address: true,
      phone: true,
      instagram: true,
      logoUrl: true,
      accentColor: true,
      timezone: true,
      currency: true,
      status: true,
      businessHours: { orderBy: { weekday: "asc" } },
    },
  });

  if (!business || business.status !== "ACTIVE") {
    throw new HttpError(404, "Este negocio no está disponible para reservar.");
  }
  return business;
}

publicRouter.get("/b/:slug", async (req, res) => {
  const slug = paramOf(req, "slug");
  const business = await loadBusiness(slug);

  const body: PublicBusiness = {
    name: business.name,
    slug: business.slug,
    description: business.description,
    address: business.address,
    phone: business.phone,
    instagram: business.instagram,
    logoUrl: business.logoUrl,
    accentColor: business.accentColor,
    timezone: business.timezone,
    currency: business.currency,
    businessHours: toPublicHours(business.businessHours),
  };
  res.json(body);
});

publicRouter.get("/b/:slug/services", async (req, res) => {
  const slug = paramOf(req, "slug");
  const business = await loadBusiness(slug);

  const services = await prisma.service.findMany({
    where: {
      businessId: business.id,
      active: true,
      OR: [{ categoryId: null }, { category: { active: true } }],
    },
    include: {
      category: { select: { id: true, name: true, sortOrder: true } },
      staff: {
        where: { staff: { active: true } },
        select: { staffId: true },
      },
    },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });

  const body: PublicService[] = services.map((service) => ({
    id: service.id,
    name: service.name,
    description: service.description,
    durationMin: service.durationMin,
    bufferMin: service.bufferMin,
    priceCents: service.priceCents,
    photoUrl: service.photoUrl,
    category: service.category ? { id: service.category.id, name: service.category.name } : null,
    staffIds: service.staff.map((link) => link.staffId),
  }));
  res.json(body);
});

const staffQuery = z.object({
  serviceIds: z.string().trim().optional(),
});

publicRouter.get("/b/:slug/staff", async (req, res) => {
  const slug = paramOf(req, "slug");
  const business = await loadBusiness(slug);
  const query = parse(staffQuery, req.query);
  const serviceIds = query.serviceIds
    ? [...new Set(query.serviceIds.split(",").map((id) => id.trim()).filter(Boolean))]
    : [];

  const members = await prisma.staff.findMany({
    where: {
      businessId: business.id,
      active: true,
      ...(serviceIds.length > 0
        ? { AND: serviceIds.map((serviceId) => ({ services: { some: { serviceId } } })) }
        : {}),
    },
    include: { services: { select: { serviceId: true } } },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });

  const body: PublicStaff[] = members.map((member) => ({
    id: member.id,
    name: member.name,
    title: member.title,
    bio: member.bio,
    photoUrl: member.photoUrl,
    serviceIds: member.services.map((link) => link.serviceId),
  }));
  res.json(body);
});

const availabilityQuery = z.object({
  serviceIds: z.string().trim().min(1, "Elige al menos un servicio."),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Usa el formato de fecha YYYY-MM-DD.")
    .refine((value) => {
      try {
        parseDateString(value);
        return true;
      } catch {
        return false;
      }
    }, "La fecha no existe en el calendario."),
  staffId: z.string().trim().min(1).optional(),
});

publicRouter.get("/b/:slug/availability", async (req, res) => {
  const slug = paramOf(req, "slug");
  const query = parse(availabilityQuery, req.query);
  const business = await loadBusiness(slug);

  const serviceIds = [...new Set(query.serviceIds.split(",").map((id) => id.trim()).filter(Boolean))];
  if (serviceIds.length === 0 || serviceIds.length > 5) {
    throw new HttpError(400, "Puedes consultar entre 1 y 5 servicios a la vez.");
  }

  const services = await prisma.service.findMany({
    where: { businessId: business.id, id: { in: serviceIds }, active: true },
    select: { id: true, durationMin: true, bufferMin: true },
  });
  if (services.length !== serviceIds.length) {
    throw new HttpError(400, "Uno de los servicios no está disponible para reservar.");
  }

  const durationMin = services.reduce((total, service) => total + service.durationMin + service.bufferMin, 0);
  const dayStart = startOfLocalDayUtc(query.date, business.timezone);
  const dayEnd = endOfLocalDayUtc(query.date, business.timezone);

  const members = await prisma.staff.findMany({
    where: {
      businessId: business.id,
      active: true,
      ...(query.staffId ? { id: query.staffId } : {}),
      AND: serviceIds.map((serviceId) => ({ services: { some: { serviceId } } })),
    },
    include: {
      scheduleRules: { where: { active: true } },
      timeOffs: { where: { endAt: { gt: dayStart }, startAt: { lt: dayEnd } } },
      appointments: {
        where: {
          status: { notIn: ["CANCELLED", "NO_SHOW"] },
          startAt: { lt: dayEnd },
          endAt: { gt: dayStart },
        },
        select: { startAt: true, endAt: true },
      },
    },
  });

  if (query.staffId && members.length === 0) {
    throw new HttpError(404, "Ese profesional no puede realizar los servicios elegidos.");
  }

  const slots = computeAvailability({
    date: query.date,
    timezone: business.timezone,
    now: new Date(),
    durationMin,
    slotStepMin: SLOT_STEP_MINUTES,
    leadMinutes: BOOKING_MIN_LEAD_MINUTES,
    maxDaysAhead: BOOKING_MAX_DAYS_AHEAD,
    businessHours: business.businessHours,
    staff: members.map((member) => ({
      id: member.id,
      rules: member.scheduleRules,
      timeOffs: member.timeOffs,
      appointments: member.appointments,
    })),
  });

  const body: AvailabilityResponse = {
    date: query.date,
    timezone: business.timezone,
    durationMin,
    slotStepMin: SLOT_STEP_MINUTES,
    slots: slots.map((slot) => ({
      startAt: slot.startAt.toISOString(),
      endAt: slot.endAt.toISOString(),
      staffIds: slot.staffIds,
    })),
  };
  res.json(body);
});
