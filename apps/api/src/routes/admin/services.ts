import { Router } from "express";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import type { AdminService } from "@miagendaapp/shared";
import { prisma } from "../../db";
import { HttpError, parse } from "../../http";
import { requireOwner } from "../../auth/session";
import { assertFound, businessIdOf, paramOf } from "./helpers";

export const servicesRouter = Router();

const serviceInclude = {
  staff: { select: { staffId: true } },
} as const;

type ServiceRow = Prisma.ServiceGetPayload<{ include: typeof serviceInclude }>;

function toAdminService(service: ServiceRow): AdminService {
  return {
    id: service.id,
    categoryId: service.categoryId,
    name: service.name,
    description: service.description,
    durationMin: service.durationMin,
    bufferMin: service.bufferMin,
    priceCents: service.priceCents,
    active: service.active,
    requiresApproval: service.requiresApproval,
    sortOrder: service.sortOrder,
    staffIds: service.staff.map((link) => link.staffId),
  };
}

const createSchema = z.object({
  name: z.string().trim().min(2, "El nombre debe tener al menos 2 caracteres.").max(80),
  categoryId: z.string().min(1).nullable().optional(),
  description: z.string().trim().max(500).nullable().optional(),
  durationMin: z.number().int().min(5, "La duración mínima es 5 minutos.").max(480, "La duración máxima es 8 horas."),
  bufferMin: z.number().int().min(0).max(60).optional(),
  priceCents: z.number().int().min(0, "El precio no puede ser negativo.").max(10_000_000),
  active: z.boolean().optional(),
  requiresApproval: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  staffIds: z.array(z.string().min(1)).max(50).optional(),
});

const updateSchema = createSchema.partial();

async function assertCategory(businessId: string, categoryId: string | null | undefined): Promise<void> {
  if (!categoryId) return;
  const category = await prisma.serviceCategory.findFirst({
    where: { id: categoryId, businessId },
    select: { id: true },
  });
  if (!category) throw new HttpError(400, "La categoría no pertenece a tu negocio.");
}

async function normalizeStaffIds(businessId: string, staffIds: string[]): Promise<string[]> {
  const unique = [...new Set(staffIds)];
  if (unique.length === 0) return unique;

  const count = await prisma.staff.count({ where: { businessId, id: { in: unique } } });
  if (count !== unique.length) throw new HttpError(400, "Uno de los profesionales no pertenece a tu negocio.");
  return unique;
}

servicesRouter.get("/", async (_req, res) => {
  const businessId = businessIdOf(res);
  const services = await prisma.service.findMany({
    where: { businessId },
    include: serviceInclude,
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  res.json(services.map(toAdminService));
});

servicesRouter.post("/", requireOwner, async (req, res) => {
  const input = parse(createSchema, req.body);
  const businessId = businessIdOf(res);

  await assertCategory(businessId, input.categoryId);
  const staffIds = input.staffIds ? await normalizeStaffIds(businessId, input.staffIds) : [];
  const count = await prisma.service.count({ where: { businessId } });

  const service = await prisma.service.create({
    data: {
      businessId,
      categoryId: input.categoryId ?? null,
      name: input.name,
      description: input.description || null,
      durationMin: input.durationMin,
      bufferMin: input.bufferMin ?? 0,
      priceCents: input.priceCents,
      active: input.active ?? true,
      requiresApproval: input.requiresApproval ?? false,
      sortOrder: input.sortOrder ?? count,
      staff: { create: staffIds.map((staffId) => ({ staffId })) },
    },
    include: serviceInclude,
  });

  res.status(201).json(toAdminService(service));
});

servicesRouter.patch("/:id", requireOwner, async (req, res) => {
  const input = parse(updateSchema, req.body);
  const businessId = businessIdOf(res);
  const id = paramOf(req, "id");

  const existing = await prisma.service.findFirst({
    where: { id: id, businessId },
    select: { id: true },
  });
  if (!existing) throw new HttpError(404, "Servicio no encontrado.");

  await assertCategory(businessId, input.categoryId);
  const staffIds = input.staffIds ? await normalizeStaffIds(businessId, input.staffIds) : null;

  const data = {
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
    ...(input.description !== undefined ? { description: input.description || null } : {}),
    ...(input.durationMin !== undefined ? { durationMin: input.durationMin } : {}),
    ...(input.bufferMin !== undefined ? { bufferMin: input.bufferMin } : {}),
    ...(input.priceCents !== undefined ? { priceCents: input.priceCents } : {}),
    ...(input.active !== undefined ? { active: input.active } : {}),
    ...(input.requiresApproval !== undefined ? { requiresApproval: input.requiresApproval } : {}),
    ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
  };

  const service = await prisma.$transaction(async (tx) => {
    await tx.service.update({ where: { id: existing.id }, data });

    if (staffIds) {
      await tx.staffService.deleteMany({ where: { serviceId: existing.id } });
      if (staffIds.length > 0) {
        await tx.staffService.createMany({
          data: staffIds.map((staffId) => ({ staffId, serviceId: existing.id })),
        });
      }
    }

    return tx.service.findUniqueOrThrow({ where: { id: existing.id }, include: serviceInclude });
  });

  res.json(toAdminService(service));
});

servicesRouter.delete("/:id", requireOwner, async (req, res) => {
  const businessId = businessIdOf(res);
  const id = paramOf(req, "id");

  const itemCount = await prisma.appointmentItem.count({
    where: { serviceId: id, appointment: { businessId } },
  });
  if (itemCount > 0) {
    throw new HttpError(409, "Este servicio tiene citas asociadas. Archívalo en lugar de eliminarlo.");
  }

  const deleted = await prisma.service.deleteMany({ where: { id: id, businessId } });
  assertFound(deleted.count);
  res.status(204).end();
});
