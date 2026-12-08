import { Router } from "express";
import { z } from "zod";
import type {
  AvailabilityResponse,
  PublicBusiness,
  PublicReview,
  PublicReviewsResponse,
  PublicService,
  PublicStaff,
} from "@miagendaapp/shared";
import { prisma } from "../../db";
import { HttpError, parse } from "../../http";
import { findAvailability } from "../../availability/query";
import { parseDateString } from "../../lib/timezone";
import { paramOf } from "../admin/helpers";
import { loadBusiness, toPublicHours } from "./load-business";

export const publicRouter = Router();

publicRouter.get("/b/:slug", async (req, res) => {
  const slug = paramOf(req, "slug");
  const business = await loadBusiness(slug);

  const body: PublicBusiness = {
    name: business.name,
    slug: business.slug,
    description: business.description,
    address: business.address,
    phone: business.phone,
    whatsappPhone: business.whatsappPhone,
    email: business.email,
    instagram: business.instagram,
    facebookUrl: business.facebookUrl,
    tiktokUrl: business.tiktokUrl,
    websiteUrl: business.websiteUrl,
    logoUrl: business.logoUrl,
    accentColor: business.accentColor,
    timezone: business.timezone,
    currency: business.currency,
    businessHours: toPublicHours(business.businessHours),
    photos: business.photos,
  };
  res.json(body);
});

function publicClientName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Cliente";
  if (parts.length === 1) return parts[0]!;
  return `${parts[0]} ${parts[1]![0]?.toUpperCase() ?? ""}.`;
}

publicRouter.get("/b/:slug/reviews", async (req, res) => {
  const slug = paramOf(req, "slug");
  const business = await loadBusiness(slug);

  const [reviews, aggregate] = await Promise.all([
    prisma.review.findMany({
      where: { businessId: business.id, approved: true },
      include: {
        client: { select: { name: true } },
        appointment: {
          select: {
            staff: { select: { name: true } },
            items: { orderBy: { sortOrder: "asc" }, select: { serviceName: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    prisma.review.aggregate({
      where: { businessId: business.id, approved: true },
      _avg: { rating: true },
      _count: { _all: true },
    }),
  ]);

  const body: PublicReviewsResponse = {
    average: aggregate._avg.rating === null ? null : Math.round(aggregate._avg.rating * 10) / 10,
    count: aggregate._count._all,
    reviews: reviews.map((review): PublicReview => ({
      id: review.id,
      rating: review.rating,
      comment: review.comment,
      clientName: publicClientName(review.client.name),
      staffName: review.appointment.staff.name,
      services: review.appointment.items.map((item) => item.serviceName),
      createdAt: review.createdAt.toISOString(),
    })),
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
    requiresApproval: service.requiresApproval,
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

  const result = await findAvailability({
    businessId: business.id,
    timezone: business.timezone,
    serviceIds,
    date: query.date,
    staffId: query.staffId,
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
