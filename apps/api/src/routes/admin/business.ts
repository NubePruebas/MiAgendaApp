import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { Router } from "express";
import { z } from "zod";
import type { AdminBusiness } from "@miagendaapp/shared";
import { prisma } from "../../db";
import { HttpError, parse } from "../../http";
import { requireOwner } from "../../auth/session";
import { businessIdOf } from "./helpers";

export const businessRouter = Router();

const UPLOADS_ROOT = path.resolve(process.cwd(), "uploads");
const LOGOS_DIR = path.join(UPLOADS_ROOT, "logos");
const MAX_LOGO_BYTES = 2 * 1024 * 1024;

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
  const file = path.resolve(UPLOADS_ROOT, url.slice("/uploads/".length));
  if (!file.startsWith(`${UPLOADS_ROOT}${path.sep}`)) return;
  await unlink(file).catch(() => undefined);
}

function detectImage(buffer: Buffer): { ext: string; mime: string } | null {
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { ext: "png", mime: "image/png" };
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: "jpg", mime: "image/jpeg" };
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { ext: "webp", mime: "image/webp" };
  }
  return null;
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
  const base64 = input.image.slice(input.image.indexOf(",") + 1);
  const buffer = Buffer.from(base64, "base64");

  if (buffer.length === 0) throw new HttpError(400, "La imagen está vacía.");
  if (buffer.length > MAX_LOGO_BYTES) {
    throw new HttpError(400, "La imagen es demasiado grande. Usa una de menos de 2 MB.");
  }
  const detected = detectImage(buffer);
  if (!detected) throw new HttpError(400, "Solo se aceptan imágenes PNG, JPG o WebP.");

  const current = await prisma.business.findUnique({
    where: { id: businessId },
    select: { logoUrl: true },
  });
  if (!current) throw new HttpError(404, "Negocio no encontrado.");

  await mkdir(LOGOS_DIR, { recursive: true });
  const filename = `${businessId}-${Date.now()}.${detected.ext}`;
  await writeFile(path.join(LOGOS_DIR, filename), buffer);
  await removeLocalLogo(current.logoUrl);

  const business = await prisma.business.update({
    where: { id: businessId },
    data: { logoUrl: `/uploads/logos/${filename}` },
    select: businessSelect,
  });

  res.status(201).json(business satisfies AdminBusiness);
});
