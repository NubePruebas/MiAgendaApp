import { Router } from "express";
import { z } from "zod";
import type { AdminBusiness } from "@miagendaapp/shared";
import { prisma } from "../../db";
import { HttpError, parse } from "../../http";
import { requireOwner } from "../../auth/session";
import {
  decodeDataUrl,
  detectImage,
  MAX_IMAGE_BYTES,
  removeLocalUpload,
  saveImage,
} from "../../lib/uploads";
import { businessIdOf } from "./helpers";

export const businessRouter = Router();

const businessSelect = {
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
  plan: true,
  status: true,
  autoConfirmAppointments: true,
  remindersEnabled: true,
  reminderHoursBefore: true,
} as const;

function isValidTimezone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat("es-MX", { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

/** Borra un logo local anterior; las URLs externas no se tocan. */
async function removeLocalLogo(url: string | null): Promise<void> {
  if (!url || !url.startsWith("/uploads/logos/")) return;
  await removeLocalUpload(url);
}

businessRouter.get("/", async (_req, res) => {
  const businessId = businessIdOf(res);
  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: businessSelect,
  });
  if (!business) throw new HttpError(404, "Negocio no encontrado.");
  res.json(business satisfies AdminBusiness);
});

const updateSchema = z.object({
  name: z.string().trim().min(2, "El nombre debe tener al menos 2 caracteres.").max(80).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  address: z.string().trim().max(200).nullable().optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  whatsappPhone: z.string().trim().max(30).nullable().optional(),
  email: z
    .union([z.string().trim().toLowerCase().email("Escribe un correo válido.").max(120), z.literal("")])
    .nullable()
    .optional(),
  instagram: z.string().trim().max(120).nullable().optional(),
  facebookUrl: z.string().trim().max(300).nullable().optional(),
  tiktokUrl: z.string().trim().max(300).nullable().optional(),
  websiteUrl: z.string().trim().max(300).nullable().optional(),
  logoUrl: z.string().trim().max(500).nullable().optional(),
  accentColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "El color debe tener el formato #RRGGBB.")
    .optional(),
  timezone: z.string().trim().min(1).refine(isValidTimezone, "Zona horaria inválida.").optional(),
  autoConfirmAppointments: z.boolean().optional(),
  remindersEnabled: z.boolean().optional(),
  reminderHoursBefore: z.number().int().min(1).max(168).optional(),
});

businessRouter.patch("/", requireOwner, async (req, res) => {
  const input = parse(updateSchema, req.body);
  const businessId = businessIdOf(res);

  const current = await prisma.business.findUnique({
    where: { id: businessId },
    select: { logoUrl: true },
  });
  if (!current) throw new HttpError(404, "Negocio no encontrado.");

  if (input.logoUrl !== undefined && input.logoUrl !== current.logoUrl) {
    await removeLocalLogo(current.logoUrl);
  }

  const data = {
    name: input.name,
    ...(input.description !== undefined ? { description: input.description || null } : {}),
    ...(input.address !== undefined ? { address: input.address || null } : {}),
    ...(input.phone !== undefined ? { phone: input.phone || null } : {}),
    ...(input.whatsappPhone !== undefined ? { whatsappPhone: input.whatsappPhone || null } : {}),
    ...(input.email !== undefined ? { email: input.email || null } : {}),
    ...(input.instagram !== undefined ? { instagram: input.instagram || null } : {}),
    ...(input.facebookUrl !== undefined ? { facebookUrl: input.facebookUrl || null } : {}),
    ...(input.tiktokUrl !== undefined ? { tiktokUrl: input.tiktokUrl || null } : {}),
    ...(input.websiteUrl !== undefined ? { websiteUrl: input.websiteUrl || null } : {}),
    ...(input.logoUrl !== undefined ? { logoUrl: input.logoUrl || null } : {}),
    ...(input.accentColor !== undefined ? { accentColor: input.accentColor } : {}),
    ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
    ...(input.autoConfirmAppointments !== undefined
      ? { autoConfirmAppointments: input.autoConfirmAppointments }
      : {}),
    ...(input.remindersEnabled !== undefined ? { remindersEnabled: input.remindersEnabled } : {}),
    ...(input.reminderHoursBefore !== undefined
      ? { reminderHoursBefore: input.reminderHoursBefore }
      : {}),
  };

  const business = await prisma.business.update({
    where: { id: businessId },
    data,
    select: businessSelect,
  });

  res.json(business satisfies AdminBusiness);
});

const logoSchema = z.object({
  image: z
    .string()
    .trim()
    .regex(/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/, "El archivo no es una imagen válida."),
});

businessRouter.post("/logo", requireOwner, async (req, res) => {
  const businessId = businessIdOf(res);
  const input = parse(logoSchema, req.body);
  const buffer = decodeDataUrl(input.image);

  if (buffer.length === 0) throw new HttpError(400, "La imagen está vacía.");
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new HttpError(400, "La imagen es demasiado grande. Usa una de menos de 2 MB.");
  }
  if (!detectImage(buffer)) throw new HttpError(400, "Solo se aceptan imágenes PNG, JPG o WebP.");

  const current = await prisma.business.findUnique({
    where: { id: businessId },
    select: { logoUrl: true },
  });
  if (!current) throw new HttpError(404, "Negocio no encontrado.");

  const logoUrl = await saveImage(buffer, "logos", businessId);
  await removeLocalLogo(current.logoUrl);

  const business = await prisma.business.update({
    where: { id: businessId },
    data: { logoUrl },
    select: businessSelect,
  });

  res.status(201).json(business satisfies AdminBusiness);
});
