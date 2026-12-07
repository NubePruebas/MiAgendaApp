import { Router } from "express";
import { z } from "zod";
import type { AdminBusiness } from "@miagendaapp/shared";
import { prisma } from "../../db";
import { HttpError, parse } from "../../http";
import { requireOwner } from "../../auth/session";
import { businessIdOf } from "./helpers";

export const businessRouter = Router();

function isValidTimezone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat("es-MX", { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

businessRouter.get("/", async (_req, res) => {
  const businessId = businessIdOf(res);
  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      address: true,
      phone: true,
      email: true,
      instagram: true,
      logoUrl: true,
      accentColor: true,
      timezone: true,
      currency: true,
      plan: true,
      status: true,
      autoConfirmAppointments: true,
    },
  });
  if (!business) throw new HttpError(404, "Negocio no encontrado.");
  res.json(business satisfies AdminBusiness);
});

const updateSchema = z.object({
  name: z.string().trim().min(2, "El nombre debe tener al menos 2 caracteres.").max(80).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  address: z.string().trim().max(200).nullable().optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  email: z
    .union([z.string().trim().toLowerCase().email("Escribe un correo válido.").max(120), z.literal("")])
    .nullable()
    .optional(),
  instagram: z.string().trim().max(80).nullable().optional(),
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

  const data = {
    name: input.name,
    ...(input.description !== undefined ? { description: input.description || null } : {}),
    ...(input.address !== undefined ? { address: input.address || null } : {}),
    ...(input.phone !== undefined ? { phone: input.phone || null } : {}),
    ...(input.email !== undefined ? { email: input.email || null } : {}),
    ...(input.instagram !== undefined ? { instagram: input.instagram || null } : {}),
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
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      address: true,
      phone: true,
      email: true,
      instagram: true,
      logoUrl: true,
      accentColor: true,
      timezone: true,
      currency: true,
      plan: true,
      status: true,
      autoConfirmAppointments: true,
    },
  });

  res.json(business satisfies AdminBusiness);
});
