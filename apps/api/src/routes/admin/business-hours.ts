import { Router } from "express";
import { z } from "zod";
import type { BusinessHourView } from "@miagendaapp/shared";
import { prisma } from "../../db";
import { HttpError, parse } from "../../http";
import { requireOwner } from "../../auth/session";
import { businessIdOf } from "./helpers";
import { formatMinute, weekdayLabel } from "../../lib/weekdays";

export const businessHoursRouter = Router();

const DEFAULT_OPEN = 9 * 60;
const DEFAULT_CLOSE = 20 * 60;

const hourSchema = z
  .object({
    weekday: z.number().int().min(0, "Día inválido.").max(6, "Día inválido."),
    openMinute: z.number().int().min(0, "La hora de apertura es inválida.").max(1439),
    closeMinute: z.number().int().min(1, "La hora de cierre es inválida.").max(1440),
    active: z.boolean(),
  })
  .superRefine((hour, ctx) => {
    if (hour.active && hour.closeMinute <= hour.openMinute) {
      ctx.addIssue({ code: "custom", message: "La hora de cierre debe ser después de la apertura." });
    }
  });

const saveSchema = z
  .array(hourSchema)
  .min(1)
  .max(7)
  .superRefine((hours, ctx) => {
    const seen = new Set<number>();
    for (const hour of hours) {
      if (seen.has(hour.weekday)) {
        ctx.addIssue({ code: "custom", message: "Hay días repetidos en el horario." });
        return;
      }
      seen.add(hour.weekday);
    }
  });

function toView(hours: Awaited<ReturnType<typeof prisma.businessHour.findMany>>): BusinessHourView[] {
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

businessHoursRouter.get("/", async (_req, res) => {
  const businessId = businessIdOf(res);
  const hours = await prisma.businessHour.findMany({
    where: { businessId },
    orderBy: { weekday: "asc" },
  });
  res.json(toView(hours));
});

businessHoursRouter.put("/", requireOwner, async (req, res) => {
  const input = parse(saveSchema, req.body);
  const businessId = businessIdOf(res);

  const activeDays = new Map(input.filter((hour) => hour.active).map((hour) => [hour.weekday, hour]));
  const rules = await prisma.scheduleRule.findMany({
    where: { businessId, active: true },
    include: { staff: { select: { name: true } } },
  });

  for (const rule of rules) {
    const day = activeDays.get(rule.weekday);
    if (!day) {
      throw new HttpError(
        409,
        `No puedes cerrar el ${weekdayLabel(rule.weekday).toLowerCase()}: ${rule.staff.name} tiene turno ese día. Ajusta su horario primero.`,
      );
    }
    if (rule.startMinute < day.openMinute || rule.endMinute > day.closeMinute) {
      throw new HttpError(
        409,
        `El turno de ${rule.staff.name} del ${weekdayLabel(rule.weekday).toLowerCase()} (${formatMinute(rule.startMinute)}–${formatMinute(rule.endMinute)}) queda fuera del horario del negocio (${formatMinute(day.openMinute)}–${formatMinute(day.closeMinute)}).`,
      );
    }
  }

  const saved = await prisma.$transaction(async (tx) => {
    await tx.businessHour.deleteMany({ where: { businessId } });
    await tx.businessHour.createMany({
      data: input.map((hour) => ({
        businessId,
        weekday: hour.weekday,
        openMinute: hour.openMinute,
        closeMinute: hour.closeMinute,
        active: hour.active,
      })),
    });
    return tx.businessHour.findMany({ where: { businessId }, orderBy: { weekday: "asc" } });
  });

  res.json(toView(saved));
});
