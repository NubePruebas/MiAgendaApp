export type HealthResponse = {
  status: "ok";
  database: "up" | "down";
};

export type ApiErrorBody = {
  error: string;
};

/** Zona horaria por defecto de la plataforma (México). */
export const DEFAULT_TIMEZONE = "America/Mexico_City";

/** Moneda por defecto de la plataforma. */
export const DEFAULT_CURRENCY = "MXN";

/** El cliente puede cancelar por su cuenta hasta este número de horas antes. */
export const CANCEL_LIMIT_HOURS = 24;

/** Anticipación mínima para reservar, en minutos. */
export const BOOKING_MIN_LEAD_MINUTES = 60;

/** Máxima anticipación para reservar, en días. */
export const BOOKING_MAX_DAYS_AHEAD = 30;

export const APPOINTMENT_STATUSES = [
  "PENDING",
  "CONFIRMED",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export const BUSINESS_STATUSES = ["ACTIVE", "SUSPENDED"] as const;
export type BusinessStatus = (typeof BUSINESS_STATUSES)[number];

export const PLAN_CODES = ["FREE", "PRO"] as const;
export type PlanCode = (typeof PLAN_CODES)[number];

export const USER_ROLES = ["OWNER", "RECEPTION", "SUPER_ADMIN"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export type AuthBusiness = {
  id: string;
  name: string;
  slug: string;
  status: BusinessStatus;
  plan: PlanCode;
  timezone: string;
  currency: string;
  accentColor: string;
};

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  businessId: string | null;
  business: AuthBusiness | null;
};

export type AuthSession = {
  user: AuthUser | null;
};

export type AdminBusiness = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  instagram: string | null;
  logoUrl: string | null;
  accentColor: string;
  timezone: string;
  currency: string;
  plan: PlanCode;
  status: BusinessStatus;
};

export type AdminCategory = {
  id: string;
  name: string;
  sortOrder: number;
  active: boolean;
  serviceCount: number;
};

export type AdminService = {
  id: string;
  categoryId: string | null;
  name: string;
  description: string | null;
  durationMin: number;
  bufferMin: number;
  priceCents: number;
  active: boolean;
  sortOrder: number;
  staffIds: string[];
};

export type AdminStaff = {
  id: string;
  name: string;
  title: string | null;
  bio: string | null;
  photoUrl: string | null;
  active: boolean;
  sortOrder: number;
  serviceIds: string[];
};

export type ScheduleRuleView = {
  id: string;
  weekday: number;
  startMinute: number;
  endMinute: number;
  breakStartMinute: number | null;
  breakEndMinute: number | null;
};

export type TimeOffView = {
  id: string;
  startAt: string;
  endAt: string;
  reason: string | null;
};

/** Horario de apertura y cierre del negocio. Días sin registro están cerrados. */
export type BusinessHourView = {
  weekday: number;
  openMinute: number;
  closeMinute: number;
  active: boolean;
};

/** Intervalo entre horas ofrecidas al reservar. */
export const SLOT_STEP_MINUTES = 15;

export type PublicBusiness = {
  name: string;
  slug: string;
  description: string | null;
  address: string | null;
  phone: string | null;
  instagram: string | null;
  logoUrl: string | null;
  accentColor: string;
  timezone: string;
  currency: string;
  businessHours: BusinessHourView[];
};

export type PublicService = {
  id: string;
  name: string;
  description: string | null;
  durationMin: number;
  bufferMin: number;
  priceCents: number;
  photoUrl: string | null;
  category: { id: string; name: string } | null;
  staffIds: string[];
};

export type PublicStaff = {
  id: string;
  name: string;
  title: string | null;
  bio: string | null;
  photoUrl: string | null;
  serviceIds: string[];
};

export type AvailabilitySlotView = {
  startAt: string;
  endAt: string;
  staffIds: string[];
};

export type AvailabilityResponse = {
  date: string;
  timezone: string;
  durationMin: number;
  slotStepMin: number;
  slots: AvailabilitySlotView[];
};
