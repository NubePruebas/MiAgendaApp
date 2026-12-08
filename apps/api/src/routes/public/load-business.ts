import type { BusinessHourView } from "@miagendaapp/shared";
import { prisma } from "../../db";
import { HttpError } from "../../http";

const DEFAULT_OPEN = 9 * 60;
const DEFAULT_CLOSE = 20 * 60;

export function toPublicHours(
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

export async function loadBusiness(slug: string) {
  const business = await prisma.business.findUnique({
    where: { slug },
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      address: true,
      phone: true,
      whatsappPhone: true,
      email: true,
      instagram: true,
      facebookUrl: true,
      tiktokUrl: true,
      websiteUrl: true,
      logoUrl: true,
      accentColor: true,
      timezone: true,
      currency: true,
      status: true,
      autoConfirmAppointments: true,
      businessHours: { orderBy: { weekday: "asc" } },
      photos: {
        select: { id: true, url: true, caption: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      },
    },
  });

  if (!business || business.status !== "ACTIVE") {
    throw new HttpError(404, "Este negocio no está disponible para reservar.");
  }
  return business;
}
