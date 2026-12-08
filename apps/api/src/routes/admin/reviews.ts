import { Router } from "express";
import { z } from "zod";
import type { AdminReview } from "@miagendaapp/shared";
import { prisma } from "../../db";
import { HttpError, parse } from "../../http";
import { requireOwner } from "../../auth/session";
import { businessIdOf, paramOf } from "./helpers";

export const adminReviewsRouter = Router();

adminReviewsRouter.get("/", async (_req, res) => {
  const businessId = businessIdOf(res);
  const reviews = await prisma.review.findMany({
    where: { businessId },
    include: {
      client: { select: { name: true, phone: true } },
      appointment: {
        select: {
          startAt: true,
          staff: { select: { name: true } },
          items: { orderBy: { sortOrder: "asc" }, select: { serviceName: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  const body: AdminReview[] = reviews.map((review) => ({
    id: review.id,
    rating: review.rating,
    comment: review.comment,
    approved: review.approved,
    createdAt: review.createdAt.toISOString(),
    clientName: review.client.name,
    clientPhone: review.client.phone,
    staffName: review.appointment.staff.name,
    appointmentStartAt: review.appointment.startAt.toISOString(),
    services: review.appointment.items.map((item) => item.serviceName),
  }));
  res.json(body);
});

const updateSchema = z.object({
  approved: z.boolean(),
});

adminReviewsRouter.patch("/:id", requireOwner, async (req, res) => {
  const businessId = businessIdOf(res);
  const id = paramOf(req, "id");
  const input = parse(updateSchema, req.body);

  const updated = await prisma.review.updateMany({
    where: { id, businessId },
    data: { approved: input.approved },
  });
  if (updated.count === 0) throw new HttpError(404, "No encontramos esa reseña.");
  res.json({ ok: true, approved: input.approved });
});

adminReviewsRouter.delete("/:id", requireOwner, async (req, res) => {
  const businessId = businessIdOf(res);
  const id = paramOf(req, "id");
  const deleted = await prisma.review.deleteMany({ where: { id, businessId } });
  if (deleted.count === 0) throw new HttpError(404, "No encontramos esa reseña.");
  res.status(204).end();
});
