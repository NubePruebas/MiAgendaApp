import { HttpError } from "../http";
import { addDaysToDate, localDateString, weekdayOfDate, zonedTimeToUtc } from "../lib/timezone";

export type BusinessHourInput = {
  weekday: number;
  openMinute: number;
  closeMinute: number;
  active: boolean;
};

export type ScheduleRuleInput = {
  weekday: number;
  startMinute: number;
  endMinute: number;
  breakStartMinute: number | null;
  breakEndMinute: number | null;
  active?: boolean;
};

export type IntervalInput = {
  startAt: Date;
  endAt: Date;
};

export type StaffAvailabilityInput = {
  id: string;
  rules: ScheduleRuleInput[];
  timeOffs: IntervalInput[];
  appointments: IntervalInput[];
};

export type AvailabilityParams = {
  date: string;
  timezone: string;
  now: Date;
  durationMin: number;
  slotStepMin: number;
  leadMinutes: number;
  maxDaysAhead: number;
  businessHours: BusinessHourInput[];
  staff: StaffAvailabilityInput[];
};

export type AvailabilitySlot = {
  startAt: Date;
  endAt: Date;
  staffIds: string[];
};

function overlaps(start: Date, end: Date, block: IntervalInput): boolean {
  return start.getTime() < block.endAt.getTime() && end.getTime() > block.startAt.getTime();
}

/** Segmentos continuos de trabajo, descontando el descanso y recortando al horario del negocio. */
function shiftSegments(rule: ScheduleRuleInput, hours: BusinessHourInput): Array<[number, number]> {
  const start = Math.max(rule.startMinute, hours.openMinute);
  const end = Math.min(rule.endMinute, hours.closeMinute);
  if (end <= start) return [];

  const breakStart = rule.breakStartMinute;
  const breakEnd = rule.breakEndMinute;
  const hasBreak =
    breakStart !== null && breakEnd !== null && breakEnd > breakStart && breakStart < end && breakEnd > start;

  if (!hasBreak) return [[start, end]];

  const segments: Array<[number, number]> = [];
  if (breakStart > start) segments.push([start, Math.min(breakStart, end)]);
  if (breakEnd < end) segments.push([Math.max(breakEnd, start), end]);
  return segments.filter(([from, to]) => to > from);
}

export function computeAvailability(params: AvailabilityParams): AvailabilitySlot[] {
  const { date, timezone, now, durationMin, slotStepMin } = params;

  if (durationMin <= 0) throw new HttpError(400, "La duración del servicio es inválida.");
  if (slotStepMin <= 0) throw new HttpError(400, "El intervalo de reserva es inválido.");

  const today = localDateString(now, timezone);
  const lastDay = addDaysToDate(today, params.maxDaysAhead);
  if (date < today || date > lastDay) {
    throw new HttpError(
      400,
      `Solo puedes consultar disponibilidad entre el ${today} y el ${lastDay} (hora del negocio).`,
    );
  }

  const weekday = weekdayOfDate(date);
  const hours = params.businessHours.find((entry) => entry.weekday === weekday && entry.active);
  if (!hours) return [];

  const earliestStart = now.getTime() + params.leadMinutes * 60_000;
  const slots = new Map<number, AvailabilitySlot>();

  for (const member of params.staff) {
    for (const rule of member.rules) {
      if (rule.weekday !== weekday || rule.active === false) continue;

      for (const [segmentStart, segmentEnd] of shiftSegments(rule, hours)) {
        const firstStart = Math.ceil(segmentStart / slotStepMin) * slotStepMin;
        const lastStart = segmentEnd - durationMin;

        for (let minute = firstStart; minute <= lastStart; minute += slotStepMin) {
          const startAt = zonedTimeToUtc(date, minute, timezone);
          if (startAt.getTime() < earliestStart) continue;

          const endAt = zonedTimeToUtc(date, minute + durationMin, timezone);
          if (member.timeOffs.some((entry) => overlaps(startAt, endAt, entry))) continue;
          if (member.appointments.some((entry) => overlaps(startAt, endAt, entry))) continue;

          const existing = slots.get(startAt.getTime());
          if (existing) {
            if (!existing.staffIds.includes(member.id)) existing.staffIds.push(member.id);
          } else {
            slots.set(startAt.getTime(), { startAt, endAt, staffIds: [member.id] });
          }
        }
      }
    }
  }

  return [...slots.values()].sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
}
