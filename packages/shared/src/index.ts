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

export const APPOINTMENT_SOURCES = ["ONLINE", "RECEPTION"] as const;
export type AppointmentSource = (typeof APPOINTMENT_SOURCES)[number];

export const BUSINESS_STATUSES = ["ACTIVE", "SUSPENDED"] as const;
export type BusinessStatus = (typeof BUSINESS_STATUSES)[number];

export const PLAN_CODES = ["FREE", "PRO"] as const;
export type PlanCode = (typeof PLAN_CODES)[number];

export const USER_ROLES = ["OWNER", "RECEPTION", "STAFF", "SUPER_ADMIN"] as const;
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
  staffId: string | null;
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
  whatsappPhone: string | null;
  email: string | null;
  instagram: string | null;
  facebookUrl: string | null;
  tiktokUrl: string | null;
  websiteUrl: string | null;
  logoUrl: string | null;
  accentColor: string;
  timezone: string;
  currency: string;
  plan: PlanCode;
  status: BusinessStatus;
  autoConfirmAppointments: boolean;
  remindersEnabled: boolean;
  reminderHoursBefore: number;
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
  requiresApproval: boolean;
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
  access: { email: string; active: boolean } | null;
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

export type PublicBusinessPhoto = {
  id: string;
  url: string;
  caption: string | null;
};

export type PublicBusiness = {
  name: string;
  slug: string;
  description: string | null;
  address: string | null;
  phone: string | null;
  whatsappPhone: string | null;
  email: string | null;
  instagram: string | null;
  facebookUrl: string | null;
  tiktokUrl: string | null;
  websiteUrl: string | null;
  logoUrl: string | null;
  accentColor: string;
  timezone: string;
  currency: string;
  businessHours: BusinessHourView[];
  photos: PublicBusinessPhoto[];
};

export type PublicService = {
  id: string;
  name: string;
  description: string | null;
  durationMin: number;
  bufferMin: number;
  priceCents: number;
  photoUrl: string | null;
  requiresApproval: boolean;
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

export type PublicAppointmentService = {
  id: string;
  name: string;
  durationMin: number;
  priceCents: number;
};

export type PublicAppointment = {
  token: string;
  status: AppointmentStatus;
  startAt: string;
  endAt: string;
  createdAt: string;
  timezone: string;
  client: { name: string; phone: string; email: string | null; notes: string | null };
  staff: { id: string; name: string };
  business: {
    name: string;
    slug: string;
    address: string | null;
    phone: string | null;
    whatsappPhone: string | null;
    instagram: string | null;
    facebookUrl: string | null;
    tiktokUrl: string | null;
    websiteUrl: string | null;
    logoUrl: string | null;
    accentColor: string;
  };
  services: PublicAppointmentService[];
  canCancel: boolean;
  cancelDeadline: string;
  canReschedule: boolean;
  canReview: boolean;
  review: PublicAppointmentReview | null;
};

export type PublicAppointmentReview = {
  rating: number;
  comment: string | null;
  approved: boolean;
  createdAt: string;
};

export type PublicReview = {
  id: string;
  rating: number;
  comment: string | null;
  clientName: string;
  staffName: string | null;
  services: string[];
  createdAt: string;
};

export type PublicReviewsResponse = {
  average: number | null;
  count: number;
  reviews: PublicReview[];
};

export type AdminReview = {
  id: string;
  rating: number;
  comment: string | null;
  approved: boolean;
  createdAt: string;
  clientName: string;
  clientPhone: string;
  staffName: string;
  appointmentStartAt: string;
  services: string[];
};

export type AdminPhoto = {
  id: string;
  url: string;
  caption: string | null;
  sortOrder: number;
  createdAt: string;
};

export type SuperAdminOwner = {
  name: string;
  email: string;
};

export type SuperAdminBusiness = {
  id: string;
  name: string;
  slug: string;
  status: BusinessStatus;
  plan: PlanCode;
  createdAt: string;
  contactEmail: string | null;
  contactPhone: string | null;
  owner: SuperAdminOwner | null;
  counts: { staff: number; services: number; appointments: number };
};

export type SuperAdminSummary = {
  total: number;
  active: number;
  suspended: number;
  pro: number;
};

export type SuperAdminBusinessesResponse = {
  summary: SuperAdminSummary;
  businesses: SuperAdminBusiness[];
};

export type AdminAppointmentSummary = {
  id: string;
  status: AppointmentStatus;
  source: string;
  startAt: string;
  endAt: string;
  createdAt: string;
  notes: string | null;
  clientName: string;
  clientPhone: string;
  staffId: string;
  staffName: string;
  services: string[];
};

export type AdminAgendaStaff = {
  id: string;
  name: string;
  title: string | null;
  rules: Array<{
    startMinute: number;
    endMinute: number;
    breakStartMinute: number | null;
    breakEndMinute: number | null;
  }>;
  timeOffs: Array<{ startAt: string; endAt: string; reason: string | null }>;
};

export type AdminAgendaAppointment = {
  id: string;
  status: AppointmentStatus;
  source: AppointmentSource;
  startAt: string;
  endAt: string;
  createdAt: string;
  notes: string | null;
  cancelToken: string;
  client: { name: string; phone: string; email: string | null; notes: string | null };
  staffId: string;
  staffName: string;
  items: Array<{ serviceId: string; serviceName: string; durationMin: number; priceCents: number }>;
};

export type AdminAgenda = {
  date: string;
  timezone: string;
  businessHour: BusinessHourView | null;
  staff: AdminAgendaStaff[];
  appointments: AdminAgendaAppointment[];
};

export const REMINDER_STATUSES = ["PENDING", "SENT", "FAILED", "SKIPPED"] as const;
export type ReminderStatus = (typeof REMINDER_STATUSES)[number];

export type AdminReminder = {
  id: string;
  appointmentId: string;
  status: ReminderStatus;
  scheduledAt: string;
  sentAt: string | null;
  error: string | null;
  clientName: string;
  clientPhone: string;
  staffName: string;
  startAt: string;
  timezone: string;
  services: string[];
  message: string;
  whatsappUrl: string | null;
  cancelUrl: string | null;
};

export type RemindersResponse = {
  reminders: AdminReminder[];
  summary: { pending: number; sent: number; skipped: number; failed: number };
  whatsappConfigured: boolean;
};

/** Datos que necesita el panel del profesional autenticado. */
export type StaffProfile = {
  staffId: string;
  name: string;
  title: string | null;
  business: {
    name: string;
    slug: string;
    timezone: string;
    currency: string;
    accentColor: string;
  };
  services: Array<{ id: string; name: string; durationMin: number; bufferMin: number; priceCents: number }>;
};

export type StaffAgenda = {
  date: string;
  timezone: string;
  businessHour: BusinessHourView | null;
  staff: AdminAgendaStaff | null;
  appointments: AdminAgendaAppointment[];
};
