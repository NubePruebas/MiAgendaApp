const DAY_MS = 24 * 60 * 60 * 1000;

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timezone: string): Intl.DateTimeFormat {
  let formatter = formatterCache.get(timezone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    formatterCache.set(timezone, formatter);
  }
  return formatter;
}

type ZonedParts = { year: number; month: number; day: number; hour: number; minute: number; second: number };

/** Partes de fecha/hora tal como se ven en la zona indicada. */
export function zonedParts(date: Date, timezone: string): ZonedParts {
  const parts = formatterFor(timezone).formatToParts(date);
  const values = new Map(parts.map((part) => [part.type, part.value]));
  return {
    year: Number(values.get("year")),
    month: Number(values.get("month")),
    day: Number(values.get("day")),
    hour: Number(values.get("hour")),
    minute: Number(values.get("minute")),
    second: Number(values.get("second")),
  };
}

/** Diferencia entre la hora de pared de la zona y UTC, en milisegundos. */
function offsetAt(date: Date, timezone: string): number {
  const parts = zonedParts(date, timezone);
  const wallClock = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return wallClock - Math.floor(date.getTime() / 1000) * 1000;
}

/**
 * Convierte una fecha local (YYYY-MM-DD) y un minuto del día a un instante UTC.
 * Hace dos pasadas para resolver el desfase de zona horaria.
 */
export function zonedTimeToUtc(date: string, minuteOfDay: number, timezone: string): Date {
  const parsed = parseDateString(date);
  const guess = Date.UTC(parsed.year, parsed.month - 1, parsed.day, 0, minuteOfDay);
  const first = guess - offsetAt(new Date(guess), timezone);
  const second = guess - offsetAt(new Date(first), timezone);
  return new Date(second);
}

export function parseDateString(value: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new Error("Fecha inválida. Usa el formato YYYY-MM-DD.");

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    throw new Error("La fecha no existe en el calendario.");
  }
  return { year, month, day };
}

/** Fecha local actual en formato YYYY-MM-DD. */
export function localDateString(date: Date, timezone: string): string {
  const parts = zonedParts(date, timezone);
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

/** Día de la semana (0 = domingo) de una fecha de calendario. */
export function weekdayOfDate(date: string): number {
  const parsed = parseDateString(date);
  return new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day)).getUTCDay();
}

/** Suma días a una fecha YYYY-MM-DD sin cruzar zonas horarias. */
export function addDaysToDate(date: string, days: number): string {
  const parsed = parseDateString(date);
  const next = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day) + days * DAY_MS);
  return next.toISOString().slice(0, 10);
}

/** Primer instante del día local, en UTC. */
export function startOfLocalDayUtc(date: string, timezone: string): Date {
  return zonedTimeToUtc(date, 0, timezone);
}

/** Primer instante del día siguiente local, en UTC. */
export function endOfLocalDayUtc(date: string, timezone: string): Date {
  return zonedTimeToUtc(addDaysToDate(date, 1), 0, timezone);
}
