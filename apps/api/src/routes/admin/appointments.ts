import { Router } from "express";
import { z } from "zod";
import type { AdminAppointmentSummary } from "@miagendaapp/shared";
import { prisma } from "../../db";
import { HttpError, parse } from "../../http";
import { requireOwner } from "../../auth/session";
import { businessIdOf, paramOf } from "./helpers";

export const adminAppointmentsRouter = Router();

adminAppointmentsRouter.get("/pending", async (_req, res) => {
  const businessId = businessIdOf(res);
  const appointments = await prisma.appointment.findMany({
    where: { businessId, status: "PENDING", startAt: { gte: new Date() } },
    include: {
      client: { select: { name: true, phone: true } },
      staff: { select: { id: true, name: true } },
      items: { orderBy: { sortOrder: "asc" }, select: { serviceName: true } },
    },
    orderBy: { startAt: "asc" },
    take: 50,
  });

  const body: AdminAppointmentSummary[] = appointments.map((appointment) => ({
    id: appointment.id,
    status: appointment.status,
    source: appointment.source,
    startAt: appointment.startAt.toISOString(),
    endAt: appointment.endAt.toISOString(),
    createdAt: appointment.createdAt.toISOString(),
    notes: appointment.notes,
    clientName: appointment.client.name,
    clientPhone: appointment.client.phone,
    staffId: appointment.staff.id,
    staffName: appointment.staff.name,
    services: appointment.items.map((item) => item.serviceName),
  }));
  res.json(body);
});

const statusSchema = z.object({
  status: z.enum(["CONFIRMED", "CANCELLED"], { error: "Estado inválido." }),
});

adminAppointmentsRouter.patch("/:id/status", requireOwner, async (req, res) => {
  const businessId = businessIdOf(res);
  const id = paramOf(req, "id");
  const input = parse(statusSchema, req.body);

  const updated = await prisma.appointment.updateMany({
    where: { id, businessId, status: "PENDING" },
    data: { status: input.status },
  });
  if (updated.count === 0) {
    throw new HttpError(404, "La solicitud no existe o ya fue atendida.");
  }
  res.json({ ok: true });
});
