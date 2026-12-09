import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router";
import type {
  AdminAgendaAppointment,
  AvailabilityResponse,
  StaffAgenda,
  StaffProfile,
} from "@miagendaapp/shared";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { formatMoney, formatTimeInZone } from "../lib/format";
import { whatsappUrl } from "../lib/social";
import { Banner, btnPrimary, btnSecondary, inputClass, labelClass, Loading, Modal } from "../admin/ui";

const STATUS_LABEL: Record<AdminAgendaAppointment["status"], string> = {
  PENDING: "Pendiente",
  CONFIRMED: "Confirmada",
  COMPLETED: "Completada",
  CANCELLED: "Cancelada",
  NO_SHOW: "No asistió",
};

const STATUS_STYLE: Record<AdminAgendaAppointment["status"], string> = {
  PENDING: "bg-amber-50 text-amber-800",
  CONFIRMED: "bg-emerald-50 text-emerald-800",
  COMPLETED: "bg-sky-50 text-sky-800",
  CANCELLED: "bg-stone-100 text-stone-500",
  NO_SHOW: "bg-rose-50 text-rose-700",
};

function dateInZone(timezone: string, offsetDays = 0): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000));
}

function shiftDate(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const next = new Date(Date.UTC(year || 1970, (month || 1) - 1, (day || 1) + days));
  return next.toISOString().slice(0, 10);
}

function dayLabel(date: string): string {
  return new Intl.DateTimeFormat("es-MX", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${date}T12:00:00Z`));
}

export function StaffPanel() {
  const { user, loading: authLoading, logout } = useAuth();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<StaffProfile | null>(null);
  const [agenda, setAgenda] = useState<StaffAgenda | null>(null);
  const [date, setDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [creating, setCreating] = useState(false);
  const [rescheduling, setRescheduling] = useState<AdminAgendaAppointment | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    api
      .get<StaffProfile>("/staff/profile")
      .then((data) => {
        if (!active) return;
        setProfile(data);
        setDate((current) => current || dateInZone(data.business.timezone));
      })
      .catch((caught) => {
        if (active) setError(errorMessage(caught));
      });
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (!date) return;
    let active = true;
    setLoading(true);
    api
      .get<StaffAgenda>(`/staff/agenda?date=${date}`)
      .then((data) => {
        if (!active) return;
        setAgenda(data);
        setError(null);
      })
      .catch((caught) => {
        if (active) setError(errorMessage(caught));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [date, reloadKey]);

  const timezone = agenda?.timezone ?? profile?.business.timezone ?? "America/Mexico_City";
  const appointments = agenda?.appointments ?? [];

  const summary = useMemo(() => {
    const active = appointments.filter((item) => item.status !== "CANCELLED");
    return {
      total: active.length,
      confirmed: active.filter((item) => item.status === "CONFIRMED").length,
      revenue: active
        .filter((item) => item.status !== "NO_SHOW")
        .reduce((sum, item) => sum + item.items.reduce((value, service) => value + service.priceCents, 0), 0),
    };
  }, [appointments]);

  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  async function changeStatus(appointment: AdminAgendaAppointment, status: AdminAgendaAppointment["status"]) {
    setBusyId(appointment.id);
    setError(null);
    setNotice(null);
    try {
      await api.patch(`/staff/appointments/${appointment.id}/status`, { status });
      setNotice(`Cita de ${appointment.client.name}: ${STATUS_LABEL[status].toLowerCase()}.`);
      setReloadKey((key) => key + 1);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusyId(null);
    }
  }

  if (authLoading) return <Loading />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === "SUPER_ADMIN") return <Navigate to="/super-admin" replace />;
  if (user.role !== "STAFF") return <Navigate to="/admin" replace />;

  return (
    <div className="min-h-dvh bg-stone-50">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-widest text-brand-700">Panel del profesional</p>
            <h1 className="truncate text-lg font-semibold tracking-tight">
              {profile?.business.name ?? user.business?.name ?? "Mi agenda"}
            </h1>
            <p className="truncate text-sm text-stone-500">
              {user.name}
              {profile?.title ? ` · ${profile.title}` : ""}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {profile ? (
              <Link to={`/b/${profile.business.slug}`} className={btnSecondary}>
                Ver página pública
              </Link>
            ) : null}
            <button type="button" onClick={handleLogout} className={btnSecondary}>
              Cerrar sesión
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDate((current) => shiftDate(current, -1))}
              className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-semibold text-stone-600"
              aria-label="Día anterior"
            >
              ←
            </button>
            <input
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
              aria-label="Elegir día"
            />
            <button
              type="button"
              onClick={() => setDate((current) => shiftDate(current, 1))}
              className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-semibold text-stone-600"
              aria-label="Día siguiente"
            >
              →
            </button>
            <button
              type="button"
              onClick={() => setDate(dateInZone(timezone))}
              className="rounded-xl px-3 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50"
            >
              Hoy
            </button>
          </div>
          <button type="button" onClick={() => setCreating(true)} className={btnPrimary}>
            Registrar cita por teléfono
          </button>
        </div>

        <p className="text-sm text-stone-500 first-letter:uppercase">{date ? dayLabel(date) : ""}</p>

        {error ? <Banner tone="error">{error}</Banner> : null}
        {notice ? <Banner tone="success">{notice}</Banner> : null}

        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {[
            { label: "Citas", value: String(summary.total) },
            { label: "Confirmadas", value: String(summary.confirmed) },
            { label: "Ingresos", value: formatMoney(summary.revenue) },
          ].map((card) => (
            <div key={card.label} className="rounded-2xl border border-stone-200 bg-white p-3 sm:p-4">
              <p className="text-[10px] font-medium uppercase leading-tight tracking-wide text-stone-400 sm:text-xs">
                {card.label}
              </p>
              <p className="mt-1 text-lg font-semibold tracking-tight sm:text-xl">{card.value}</p>
            </div>
          ))}
        </div>

        {loading ? (
          <Loading />
        ) : appointments.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-12 text-center">
            <p className="font-semibold">No tienes citas este día</p>
            <p className="mt-1 text-sm text-stone-500">
              Si te llaman por teléfono, regístralas aquí para que queden en tu agenda.
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {appointments.map((appointment) => (
              <li key={appointment.id} className="rounded-2xl border border-stone-200 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="rounded-xl bg-stone-100 px-3 py-2 text-center">
                      <p className="text-sm font-semibold">{formatTimeInZone(appointment.startAt, timezone)}</p>
                      <p className="text-[11px] text-stone-500">
                        {formatTimeInZone(appointment.endAt, timezone)}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold">{appointment.client.name}</p>
                      <p className="text-sm text-stone-500">{appointment.client.phone}</p>
                      <p className="mt-1 text-sm text-stone-600">
                        {appointment.items.map((item) => item.serviceName).join(", ")}
                      </p>
                      {appointment.notes ? (
                        <p className="mt-1 text-xs text-stone-500">Nota: {appointment.notes}</p>
                      ) : null}
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_STYLE[appointment.status]}`}
                  >
                    {STATUS_LABEL[appointment.status]}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3">
                  {appointment.status === "PENDING" ? (
                    <button
                      type="button"
                      disabled={busyId === appointment.id}
                      onClick={() => void changeStatus(appointment, "CONFIRMED")}
                      className="inline-flex min-h-10 items-center rounded-lg bg-brand-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
                    >
                      Confirmar
                    </button>
                  ) : null}
                  {appointment.status === "CONFIRMED" ? (
                    <>
                      <button
                        type="button"
                        disabled={busyId === appointment.id}
                        onClick={() => void changeStatus(appointment, "COMPLETED")}
                        className="inline-flex min-h-10 items-center rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
                      >
                        Completar
                      </button>
                      <button
                        type="button"
                        disabled={busyId === appointment.id}
                        onClick={() => void changeStatus(appointment, "NO_SHOW")}
                        className="inline-flex min-h-10 items-center rounded-lg border border-stone-300 px-3 py-2 text-sm font-semibold text-stone-600 disabled:opacity-60"
                      >
                        No asistió
                      </button>
                    </>
                  ) : null}
                  {appointment.status === "PENDING" || appointment.status === "CONFIRMED" ? (
                    <>
                      <button
                        type="button"
                        disabled={busyId === appointment.id}
                        onClick={() => setRescheduling(appointment)}
                        className="inline-flex min-h-10 items-center rounded-lg border border-stone-300 px-3 py-2 text-sm font-semibold text-stone-600 disabled:opacity-60"
                      >
                        Mover
                      </button>
                      <button
                        type="button"
                        disabled={busyId === appointment.id}
                        onClick={() => void changeStatus(appointment, "CANCELLED")}
                        className="inline-flex min-h-10 items-center rounded-lg px-3 py-2 text-sm font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-60"
                      >
                        Cancelar
                      </button>
                    </>
                  ) : null}
                  <a
                    href={`tel:${appointment.client.phone.replace(/[^\d+]/g, "")}`}
                    className="inline-flex min-h-10 items-center rounded-lg px-3 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50"
                  >
                    Llamar
                  </a>
                  <a
                    href={whatsappUrl(appointment.client.phone) ?? "#"}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-10 items-center rounded-lg px-3 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-50"
                  >
                    WhatsApp
                  </a>
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>

      {creating && profile ? (
        <CreateAppointmentModal
          profile={profile}
          defaultDate={date}
          onClose={() => setCreating(false)}
          onDone={() => {
            setCreating(false);
            setNotice("Cita registrada.");
            setReloadKey((key) => key + 1);
          }}
        />
      ) : null}

      {rescheduling && profile ? (
        <RescheduleModal
          appointment={rescheduling}
          timezone={timezone}
          onClose={() => setRescheduling(null)}
          onDone={() => {
            setRescheduling(null);
            setNotice("Cita movida.");
            setReloadKey((key) => key + 1);
          }}
        />
      ) : null}
    </div>
  );
}

function CreateAppointmentModal({
  profile,
  defaultDate,
  onClose,
  onDone,
}: {
  profile: StaffProfile;
  defaultDate: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const timezone = profile.business.timezone;
  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [date, setDate] = useState(defaultDate || dateInZone(timezone));
  const [availability, setAvailability] = useState<AvailabilityResponse | null>(null);
  const [selectedStart, setSelectedStart] = useState("");
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (serviceIds.length === 0) {
      setAvailability(null);
      setSelectedStart("");
      return;
    }
    let active = true;
    setLoadingSlots(true);
    setError(null);
    setSelectedStart("");
    const params = new URLSearchParams({ date, serviceIds: serviceIds.join(",") });
    api
      .get<AvailabilityResponse>(`/staff/availability?${params.toString()}`)
      .then((data) => {
        if (active) setAvailability(data);
      })
      .catch((caught) => {
        if (active) setError(errorMessage(caught));
      })
      .finally(() => {
        if (active) setLoadingSlots(false);
      });
    return () => {
      active = false;
    };
  }, [date, serviceIds]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedStart) {
      setError("Elige un horario disponible.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api.post("/staff/appointments", {
        clientName,
        clientPhone,
        clientEmail: clientEmail || null,
        notes: notes || null,
        serviceIds,
        startAt: selectedStart,
      });
      onDone();
    } catch (caught) {
      setError(errorMessage(caught));
      setSaving(false);
    }
  }

  return (
    <Modal title="Registrar cita por teléfono" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        {error ? <Banner tone="error">{error}</Banner> : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={labelClass}>
            Nombre del cliente *
            <input
              required
              minLength={2}
              maxLength={80}
              className={inputClass}
              value={clientName}
              onChange={(event) => setClientName(event.target.value)}
              placeholder="Ana López"
            />
          </label>
          <label className={labelClass}>
            Teléfono *
            <input
              required
              minLength={7}
              maxLength={30}
              className={inputClass}
              value={clientPhone}
              onChange={(event) => setClientPhone(event.target.value)}
              placeholder="55 1234 5678"
            />
          </label>
        </div>
        <label className={labelClass}>
          Correo <span className="font-normal text-stone-400">(opcional)</span>
          <input
            type="email"
            maxLength={120}
            className={inputClass}
            value={clientEmail}
            onChange={(event) => setClientEmail(event.target.value)}
          />
        </label>
        <label className={labelClass}>
          Nota <span className="font-normal text-stone-400">(opcional)</span>
          <input
            maxLength={500}
            className={inputClass}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Alergias, preferencias…"
          />
        </label>

        <fieldset>
          <legend className={labelClass}>Servicios *</legend>
          {profile.services.length === 0 ? (
            <p className="mt-2 text-sm text-stone-500">Todavía no tienes servicios asignados.</p>
          ) : (
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {profile.services.map((service) => (
                <label
                  key={service.id}
                  className="flex cursor-pointer items-center gap-2 rounded-xl border border-stone-200 px-3 py-2 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={serviceIds.includes(service.id)}
                    onChange={(event) =>
                      setServiceIds(
                        event.target.checked
                          ? [...serviceIds, service.id]
                          : serviceIds.filter((id) => id !== service.id),
                      )
                    }
                  />
                  <span className="min-w-0 flex-1 truncate">{service.name}</span>
                  <span className="text-xs text-stone-400">{formatMoney(service.priceCents)}</span>
                </label>
              ))}
            </div>
          )}
        </fieldset>

        <label className={labelClass}>
          Fecha
          <input
            type="date"
            className={inputClass}
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </label>

        <div>
          <p className={labelClass}>Horario</p>
          {serviceIds.length === 0 ? (
            <p className="mt-2 text-sm text-stone-500">Elige al menos un servicio para ver horarios.</p>
          ) : loadingSlots ? (
            <p className="mt-2 text-sm text-stone-500">Buscando horarios…</p>
          ) : availability && availability.slots.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-2">
              {availability.slots.map((slot) => {
                const active = selectedStart === slot.startAt;
                return (
                  <button
                    key={slot.startAt}
                    type="button"
                    onClick={() => setSelectedStart(slot.startAt)}
                    className={`rounded-xl border px-3 py-2 text-sm font-semibold ${
                      active
                        ? "border-brand-600 bg-brand-700 text-white"
                        : "border-stone-300 bg-white text-stone-700 hover:border-stone-400"
                    }`}
                  >
                    {formatTimeInZone(slot.startAt, timezone)}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="mt-2 text-sm text-stone-500">No hay horarios disponibles ese día.</p>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className={btnSecondary}>
            Cancelar
          </button>
          <button type="submit" disabled={saving || !selectedStart} className={btnPrimary}>
            {saving ? "Guardando…" : "Registrar cita"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function RescheduleModal({
  appointment,
  timezone,
  onClose,
  onDone,
}: {
  appointment: AdminAgendaAppointment;
  timezone: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [date, setDate] = useState(() =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(appointment.startAt)),
  );
  const [availability, setAvailability] = useState<AvailabilityResponse | null>(null);
  const [selectedStart, setSelectedStart] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setAvailability(null);
    setSelectedStart("");
    api
      .get<AvailabilityResponse>(`/staff/availability?date=${date}&serviceIds=${appointment.items.map((item) => item.serviceId).join(",")}`)
      .then((data) => {
        if (active) setAvailability(data);
      })
      .catch((caught) => {
        if (active) setError(errorMessage(caught));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [date, appointment]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedStart) return;
    setSaving(true);
    setError(null);
    try {
      await api.patch(`/staff/appointments/${appointment.id}/reschedule`, { startAt: selectedStart });
      onDone();
    } catch (caught) {
      setError(errorMessage(caught));
      setSaving(false);
    }
  }

  return (
    <Modal title={`Mover cita de ${appointment.client.name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        {error ? <Banner tone="error">{error}</Banner> : null}
        <label className={labelClass}>
          Nueva fecha
          <input type="date" className={inputClass} value={date} onChange={(event) => setDate(event.target.value)} />
        </label>
        <div>
          <p className={labelClass}>Horario</p>
          {loading ? (
            <p className="mt-2 text-sm text-stone-500">Buscando horarios…</p>
          ) : availability && availability.slots.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-2">
              {availability.slots.map((slot) => {
                const active = selectedStart === slot.startAt;
                return (
                  <button
                    key={slot.startAt}
                    type="button"
                    onClick={() => setSelectedStart(slot.startAt)}
                    className={`rounded-xl border px-3 py-2 text-sm font-semibold ${
                      active
                        ? "border-brand-600 bg-brand-700 text-white"
                        : "border-stone-300 bg-white text-stone-700 hover:border-stone-400"
                    }`}
                  >
                    {formatTimeInZone(slot.startAt, timezone)}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="mt-2 text-sm text-stone-500">No hay horarios disponibles ese día.</p>
          )}
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className={btnSecondary}>
            Cancelar
          </button>
          <button type="submit" disabled={saving || !selectedStart} className={btnPrimary}>
            {saving ? "Moviendo…" : "Mover cita"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
