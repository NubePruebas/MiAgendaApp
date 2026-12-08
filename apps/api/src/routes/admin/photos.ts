import { Router } from "express";
import { z } from "zod";
import type { AdminPhoto } from "@miagendaapp/shared";
import { prisma } from "../../db";
import { HttpError, parse } from "../../http";
import { requireOwner } from "../../auth/session";
import { businessIdOf, paramOf } from "./helpers";

export const adminPhotosRouter = Router();

function toAdminPhoto(photo: {
  id: string;
  url: string;
  caption: string | null;
  sortOrder: number;
  createdAt: Date;
}): AdminPhoto {
  return {
    id: photo.id,
    url: photo.url,
    caption: photo.caption,
    sortOrder: photo.sortOrder,
    createdAt: photo.createdAt.toISOString(),
  };
}

adminPhotosRouter.get("/", async (_req, res) => {
  const businessId = businessIdOf(res);
  const photos = await prisma.businessPhoto.findMany({
    where: { businessId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  res.json(photos.map(toAdminPhoto));
});

const createSchema = z.object({
  url: z.string().trim().url("Escribe una URL válida de imagen.").max(800),
  caption: z.string().trim().max(160).nullable().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
});

adminPhotosRouter.post("/", requireOwner, async (req, res) => {
  const businessId = businessIdOf(res);
  const input = parse(createSchema, req.body);
  const count = await prisma.businessPhoto.count({ where: { businessId } });

  const photo = await prisma.businessPhoto.create({
    data: {
      businessId,
      url: input.url,
      caption: input.caption || null,
      sortOrder: input.sortOrder ?? count,
    },
  });
  res.status(201).json(toAdminPhoto(photo));
});

const updateSchema = z.object({
  url: z.string().trim().url("Escribe una URL válida de imagen.").max(800).optional(),
  caption: z.string().trim().max(160).nullable().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
});

adminPhotosRouter.patch("/:id", requireOwner, async (req, res) => {
  const businessId = businessIdOf(res);
  const id = paramOf(req, "id");
  const input = parse(updateSchema, req.body);

  const existing = await prisma.businessPhoto.findFirst({ where: { id, businessId }, select: { id: true } });
  if (!existing) throw new HttpError(404, "No encontramos esa foto.");

  const photo = await prisma.businessPhoto.update({
    where: { id },
    data: {
      ...(input.url !== undefined ? { url: input.url } : {}),
      ...(input.caption !== undefined ? { caption: input.caption || null } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
    },
  });
  res.json(toAdminPhoto(photo));
});

adminPhotosRouter.delete("/:id", requireOwner, async (req, res) => {
  const businessId = businessIdOf(res);
  const id = paramOf(req, "id");
  const deleted = await prisma.businessPhoto.deleteMany({ where: { id, businessId } });
  if (deleted.count === 0) throw new HttpError(404, "No encontramos esa foto.");
  res.status(204).end();
});
