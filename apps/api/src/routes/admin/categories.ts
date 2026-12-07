import { Router } from "express";
import { z } from "zod";
import type { AdminCategory } from "@miagendaapp/shared";
import { prisma } from "../../db";
import { HttpError, parse } from "../../http";
import { requireOwner } from "../../auth/session";
import { assertFound, businessIdOf, paramOf } from "./helpers";

export const categoriesRouter = Router();

const createSchema = z.object({
  name: z.string().trim().min(2, "El nombre debe tener al menos 2 caracteres.").max(60),
  sortOrder: z.number().int().min(0).max(9999).optional(),
});

const updateSchema = createSchema.partial().extend({
  active: z.boolean().optional(),
});

categoriesRouter.get("/", async (_req, res) => {
  const businessId = businessIdOf(res);
  const categories = await prisma.serviceCategory.findMany({
    where: { businessId },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, sortOrder: true, active: true, _count: { select: { services: true } } },
  });

  const body: AdminCategory[] = categories.map((category) => ({
    id: category.id,
    name: category.name,
    sortOrder: category.sortOrder,
    active: category.active,
    serviceCount: category._count.services,
  }));
  res.json(body);
});

categoriesRouter.post("/", requireOwner, async (req, res) => {
  const input = parse(createSchema, req.body);
  const businessId = businessIdOf(res);

  const count = await prisma.serviceCategory.count({ where: { businessId } });
  const category = await prisma.serviceCategory.create({
    data: {
      businessId,
      name: input.name,
      sortOrder: input.sortOrder ?? count,
    },
    select: { id: true, name: true, sortOrder: true, active: true, _count: { select: { services: true } } },
  });

  res.status(201).json({
    id: category.id,
    name: category.name,
    sortOrder: category.sortOrder,
    active: category.active,
    serviceCount: category._count.services,
  } satisfies AdminCategory);
});

categoriesRouter.patch("/:id", requireOwner, async (req, res) => {
  const input = parse(updateSchema, req.body);
  const businessId = businessIdOf(res);
  const id = paramOf(req, "id");

  const data = {
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
    ...(input.active !== undefined ? { active: input.active } : {}),
  };

  const updated = await prisma.serviceCategory.updateMany({
    where: { id: id, businessId },
    data,
  });
  assertFound(updated.count);

  const category = await prisma.serviceCategory.findFirstOrThrow({
    where: { id: id, businessId },
    select: { id: true, name: true, sortOrder: true, active: true, _count: { select: { services: true } } },
  });

  res.json({
    id: category.id,
    name: category.name,
    sortOrder: category.sortOrder,
    active: category.active,
    serviceCount: category._count.services,
  } satisfies AdminCategory);
});

categoriesRouter.delete("/:id", requireOwner, async (req, res) => {
  const businessId = businessIdOf(res);
  const id = paramOf(req, "id");

  const serviceCount = await prisma.service.count({
    where: { businessId, categoryId: id },
  });
  if (serviceCount > 0) {
    throw new HttpError(409, "No puedes eliminar una categoría que todavía tiene servicios.");
  }

  const deleted = await prisma.serviceCategory.deleteMany({
    where: { id: id, businessId },
  });
  assertFound(deleted.count);
  res.status(204).end();
});
