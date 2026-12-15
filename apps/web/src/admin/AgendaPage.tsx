import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router";
import type {
  AdminAgenda,
  AdminAgendaAppointment,
  AdminStaff,
  AvailabilityResponse,
  AppointmentStatus,
} from "@miagendaapp/shared";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { formatDuration, formatMoney, formatTimeInZone } from "../lib/format";
import { Banner, btnDanger, btnPrimary, btnSecondary, EmptyState, inputClass, Loading, Modal } from "./ui";
import { NewAppointmentModal } from "./NewAppointmentModal";

const PX_PER_MINUTE = 1.15;

const STATUS_META: Record<
  AppointmentStatus,
  { label: string; badge: string; block: string; dot: string }
> = {
  PENDING: {
    label: "Pendiente",
    badge: "bg-amber-100 text-amber-800",
    block: "border-amber-300 bg-amber-50 hover:bg-amber-100",
    dot: "bg-amber-500",
  },
  CONFIRMED: {
    label: "Confirmada",
    badge: "bg-emerald-100 text-emerald-800",
    block: "border-emerald-300 bg-emerald-50 hover:bg-emerald-100",
    dot: "bg-emerald-500",
  },
  COMPLETED: {
    label: "Completada",
    badge: "bg-sky-100 text-sky-800",
    block: "border-sky-300 bg-sky-50 hover:bg-sky-100",
    dot: "bg-sky-500",
  },
  CANCELLED: {
    label: "Cancelada",
    badge: "bg-stone-200 text-stone-600",
    block: "border-stone-300 bg-stone-100 hover:bg-stone-200",
    dot: "bg-stone-400",
  },
  NO_SHOW: {
    label: "No asistió",
    badge: "bg-rose-100 text-rose-700",
    block: "border-rose-300 bg-rose-50 hover:bg-rose-100",
    dot: "bg-rose-500",
  },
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
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T12:00:00Z`));
}

function minutesInZone(iso: string, timezone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const values = new Map(parts.map((part) => [part.type, part.value]));
  return Number(values.get("hour")) * 60 + Number(values.get("minute"));
}

function appointmentTotal(appointment: AdminAgendaAppointment): number {
  return appointment.items.reduce((total, item) => total + item.priceCents, 0);
}

export function AgendaPage() {
  const { user } = useAuth();
  const timezone = user?.business?.timezone ?? "America/Mexico_City";

  const [date, setDate] = useState(() => dateInZone(timezone));
  const [staffFilter, setStaffFilter] = useState("");
  const [staffList, setStaffList] = useState<AdminStaff[]>([]);
  const [agenda, setAgenda] = useState<AdminAgenda | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [selected, setSelected] = useState<AdminAgendaAppointment | null>(null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  useEffect(() => {
    async function loadStaff() {
      try {
        setStaffList(await api.get<AdminStaff[]>("/admin/staff"));
      } catch {
        // El filtro es opcional; la agenda sigue funcionando sin él.
      }
    }
    void loadStaff();
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ date });
    if (staffFilter) params.set("staffId", staffFilter);
    api
      .get<AdminAgenda>(`/admin/agenda?${params.toString()}`)
      .then((data) => {
        if (active) setAgenda(data);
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
  }, [date, staffFilter, reloadKey]);

  const counts = useMemo(() => {
    const result: Record<AppointmentStatus, number> = {
      PENDING: 0,
      CONFIRMED: 0,
      COMPLETED: 0,
      CANCELLED: 0,
      NO_SHOW: 0,
    };
    for (const appointment of agenda?.appointments ?? []) result[appointment.status] += 1;
    return result;
  }, [agenda]);

  const timelineAppointments = (agenda?.appointments ?? []).filter(
    (appointment) => appointment.status === "PENDING" || appointment.status === "CONFIRMED" || appointment.status === "COMPLETED",
  );

  const openMinute = agenda?.businessHour?.active ? agenda.businessHour.openMinute : 9 * 60;
  const closeMinute = agenda?.businessHour?.active ? agenda.businessHour.closeMinute : 20 * 60;
  const closed = !agenda?.businessHour?.active;
  const timelineHeight = Math.max(closeMinute - openMinute, 60) * PX_PER_MINUTE;

  const hourMarks: number[] = [];
  for (let minute = openMinute; minute < closeMinute; minute += 60) hourMarks.push(minute);

  async function updateStatus(appointment: AdminAgendaAppointment, status: AppointmentStatus) {
    setBusy(true);
    setError(null);
    try {
      await api.patch(`/admin/appointments/${appointment.id}/status`, { status });
      if (selected?.id === appointment.id) setSelected(null);
      reload();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(status: AppointmentStatus) {
    if (!selected) return;
    await updateStatus(selected, status);
  }

  const isToday = agenda ? date === dateInZone(agenda.timezone) : false;

  return (
    <div className="mx-auto max-w-6xl">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Agenda</h1>
          <p className="mt-1.5 text-stone-600">
            Las citas del día por profesional. Registra, confirma, completa o mueve citas.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setNotice(null);
              setCreating(true);
            }}
            className={btnPrimary}
          >
            + Nueva cita
          </button>
          <Link
            to="/admin/disponibilidad"
            className="text-sm font-semibold text-brand-700 hover:underline"
          >
            Ver disponibilidad →
          </Link>
        </div>
      </header>

      {notice ? (
        <div className="mt-4">
          <Banner tone="success">{notice}</Banner>
        </div>
      ) : null}

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 rounded-xl border border-stone-300 bg-white p-1">
          <button
            type="button"
            onClick={() => setDate((current) => shiftDate(current, -1))}
            className="rounded-lg px-2.5 py-1.5 text-sm font-semibold text-stone-600 hover:bg-stone-100"
            aria-label="Día anterior"
          >
            ←
          </button>
          <input
            type="date"
            value={date}
            onChange={(event) => {
              if (event.target.value) setDate(event.target.value);
            }}
            className="border-0 bg-transparent px-1 text-sm font-medium outline-none"
          />
          <button
            type="button"
            onClick={() => setDate((current) => shiftDate(current, 1))}
            className="rounded-lg px-2.5 py-1.5 text-sm font-semibold text-stone-600 hover:bg-stone-100"
            aria-label="Día siguiente"
          >
            →
          </button>
        </div>
        <button
          type="button"
          onClick={() => setDate(dateInZone(timezone))}
          disabled={isToday}
          className={`${btnSecondary} px-3 py-2`}
        >
          Hoy
        </button>
        <select
          className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-700"
          value={staffFilter}
          onChange={(event) => setStaffFilter(event.target.value)}
        >
          <option value="">Todo el equipo</option>
          {staffList.map((member) => (
            <option key={member.id} value={member.id}>
              {member.name}
            </option>
          ))}
        </select>
        <button type="button" onClick={reload} className={`${btnSecondary} px-3 py-2`}>
          Actualizar
        </button>
      </div>

      <p className="mt-3 text-sm text-stone-500 first-letter:uppercase">{dayLabel(date)}</p>

      {error ? (
        <div className="mt-4">
          <Banner tone="error">{error}</Banner>
        </div>
      ) : null}

      {agenda ? (
        <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
          <span className="rounded-full bg-white px-3 py-1 text-stone-600 ring-1 ring-stone-200">
            {agenda.appointments.length} citas
          </span>
          <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-800">{counts.PENDING} pendientes</span>
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-emerald-800">{counts.CONFIRMED} confirmadas</span>
          <span className="rounded-full bg-sky-100 px-3 py-1 text-sky-800">{counts.COMPLETED} completadas</span>
          {counts.NO_SHOW > 0 ? (
            <span className="rounded-full bg-rose-100 px-3 py-1 text-rose-700">{counts.NO_SHOW} no asistió</span>
          ) : null}
          {counts.CANCELLED > 0 ? (
            <span className="rounded-full bg-stone-200 px-3 py-1 text-stone-600">{counts.CANCELLED} canceladas</span>
          ) : null}
        </div>
      ) : null}

      {loading ? (
        <Loading />
      ) : !agenda ? null : closed ? (
        <div className="mt-4 space-y-4">
          <Banner tone="info">El negocio está cerrado este día según el horario de apertura.</Banner>
          <AppointmentList
            appointments={agenda.appointments}
            timezone={agenda.timezone}
            onSelect={setSelected}
          />
        </div>
      ) : agenda.staff.length === 0 ? (
        <div className="mt-4">
          <EmptyState title="Sin profesionales" text="Agrega o activa profesionales para ver la agenda por columnas. Si trabajas solo, regístrate a ti mismo." />
        </div>
      ) : (
        <>
          <div className="mt-4 space-y-3 md:hidden">
            {timelineAppointments.length === 0 ? (
              <EmptyState
                title="No hay citas activas"
                text="Las citas canceladas o con no-show aparecen al final del día."
              />
            ) : (
              [...timelineAppointments]
                .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime())
                .map((appointment) => (
                  <MobileAppointmentCard
                    key={appointment.id}
                    appointment={appointment}
                    timezone={agenda.timezone}
                    busy={busy}
                    onOpen={() => setSelected(appointment)}
                    onStatus={(status) => void updateStatus(appointment, status)}
                  />
                ))
            )}
          </div>

          <div className="mt-4 hidden overflow-x-auto rounded-2xl border border-stone-200 bg-white md:block">
            <div className="min-w-fit">
              <div className="flex border-b border-stone-200 bg-stone-50/80">
                <div className="w-14 shrink-0 border-r border-stone-200" />
                {agenda.staff.map((member) => (
                  <div key={member.id} className="min-w-[190px] flex-1 border-r border-stone-200 px-3 py-2 last:border-r-0">
                    <p className="text-sm font-semibold">{member.name}</p>
                    <p className="text-[11px] text-stone-500">
                      {member.rules.length === 0
                        ? "Sin turno"
                        : member.rules
                            .map((rule) => `${formatMinutes(rule.startMinute)}–${formatMinutes(rule.endMinute)}`)
                            .join(" · ")}
                    </p>
                  </div>
                ))}
              </div>

              <div className="flex">
                <div className="relative w-14 shrink-0 border-r border-stone-200 bg-stone-50/50" style={{ height: timelineHeight }}>
                  {hourMarks.map((minute) => (
                    <span
                      key={minute}
                      className="absolute right-1.5 -translate-y-1/2 text-[10px] tabular-nums text-stone-400"
                      style={{ top: (minute - openMinute) * PX_PER_MINUTE }}
                    >
                      {formatMinutes(minute)}
                    </span>
                  ))}
                </div>

                {agenda.staff.map((member) => {
                  const blocks = timelineAppointments.filter((appointment) => appointment.staffId === member.id);
                  return (
                    <div
                      key={member.id}
                      className="relative min-w-[190px] flex-1 border-r border-stone-100 last:border-r-0"
                      style={{ height: timelineHeight }}
                    >
                      {hourMarks.map((minute) => (
                        <div
                          key={minute}
                          className="absolute inset-x-0 border-t border-stone-100"
                          style={{ top: (minute - openMinute) * PX_PER_MINUTE }}
                        />
                      ))}

                      {member.timeOffs.map((timeOff) => {
                        const start = Math.max(minutesInZone(timeOff.startAt, agenda.timezone) - openMinute, 0);
                        const end = Math.min(minutesInZone(timeOff.endAt, agenda.timezone) - openMinute, closeMinute - openMinute);
                        if (end <= start) return null;
                        return (
                          <div
                            key={`${timeOff.startAt}-${timeOff.endAt}`}
                            className="absolute inset-x-0 bg-stone-100/80"
                            style={{ top: start * PX_PER_MINUTE, height: (end - start) * PX_PER_MINUTE }}
                            title={timeOff.reason ?? "Ausencia"}
                          >
                            <span className="px-2 text-[10px] font-medium text-stone-400">Ausencia</span>
                          </div>
                        );
                      })}

                      {blocks.map((appointment) => {
                        const start = Math.max(minutesInZone(appointment.startAt, agenda.timezone) - openMinute, 0);
                        const end = Math.min(minutesInZone(appointment.endAt, agenda.timezone) - openMinute, closeMinute - openMinute);
                        if (end <= start) return null;
                        const meta = STATUS_META[appointment.status];
                        return (
                          <button
                            key={appointment.id}
                            type="button"
                            onClick={() => setSelected(appointment)}
                            className={`absolute inset-x-1 overflow-hidden rounded-lg border px-2 py-1 text-left text-[11px] leading-tight shadow-sm transition ${meta.block}`}
                            style={{
                              top: start * PX_PER_MINUTE + 1,
                              height: Math.max((end - start) * PX_PER_MINUTE - 2, 26),
                            }}
                          >
                            <span className="flex items-center gap-1 font-semibold">
                              <span className={`size-1.5 rounded-full ${meta.dot}`} />
                              {formatTimeInZone(appointment.startAt, agenda.timezone)}
                            </span>
                            <span className="mt-0.5 block truncate font-medium text-stone-800">{appointment.client.name}</span>
                            <span className="hidden truncate text-stone-500 sm:block">
                              {appointment.items.map((item) => item.serviceName).join(", ")}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      )}

      {agenda && (counts.CANCELLED > 0 || counts.NO_SHOW > 0) ? (
        <details className="mt-4 rounded-2xl border border-stone-200 bg-white p-4">
          <summary className="cursor-pointer text-sm font-semibold text-stone-600">
            Canceladas y no asistidas ({counts.CANCELLED + counts.NO_SHOW})
          </summary>
          <div className="mt-3">
            <AppointmentList
              appointments={agenda.appointments.filter(
                (appointment) => appointment.status === "CANCELLED" || appointment.status === "NO_SHOW",
              )}
              timezone={agenda.timezone}
              onSelect={setSelected}
            />
          </div>
        </details>
      ) : null}

      {creating ? (
        <NewAppointmentModal
          defaultDate={date}
          timezone={agenda?.timezone ?? timezone}
          onClose={() => setCreating(false)}
          onDone={(createdDate) => {
            setCreating(false);
            setStaffFilter("");
            setDate(createdDate);
            setNotice("Cita registrada.");
            reload();
          }}
        />
      ) : null}

      {selected ? (
        <AppointmentDetail
          appointment={selected}
          timezone={agenda?.timezone ?? timezone}
          busy={busy}
          error={error}
          onClose={() => setSelected(null)}
          onStatus={changeStatus}
          onRescheduled={() => {
            setSelected(null);
            reload();
          }}
        />
      ) : null}
    </div>
  );
}

function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

function MobileAppointmentCard({
  appointment,
  timezone,
  busy,
  onOpen,
  onStatus,
}: {
  appointment: AdminAgendaAppointment;
  timezone: string;
  busy: boolean;
  onOpen: () => void;
  onStatus: (status: AppointmentStatus) => void;
}) {
  const meta = STATUS_META[appointment.status];
  const phoneDigits = appointment.client.phone.replace(/\D/g, "");
  const callHref = phoneDigits ? `tel:${appointment.client.phone.replace(/[^\d+]/g, "")}` : null;

  return (
    <article className="rounded-2xl border border-stone-200 bg-white p-4">
      <button type="button" onClick={onOpen} className="flex w-full items-start gap-3 text-left">
        <span className="shrink-0 rounded-xl bg-stone-100 px-3 py-2 text-center">
          <span className="block text-sm font-semibold tabular-nums text-stone-800">
            {formatTimeInZone(appointment.startAt, timezone)}
          </span>
          <span className="block text-[11px] tabular-nums text-stone-500">
            {formatTimeInZone(appointment.endAt, timezone)}
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-stone-900">{appointment.client.name}</span>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${meta.badge}`}>
              {meta.label}
            </span>
          </span>
          <span className="mt-1 block truncate text-sm text-stone-500">{appointment.client.phone}</span>
          <span className="mt-0.5 block text-sm text-stone-600">
            {appointment.staffName} · {appointment.items.map((item) => item.serviceName).join(", ")}
          </span>
          <span className="mt-1 block text-xs font-medium text-stone-500">
            {formatMoney(appointmentTotal(appointment))}
          </span>
        </span>
      </button>

      <div className="mt-3 flex flex-wrap gap-2 border-t border-stone-100 pt-3">
        {appointment.status === "PENDING" ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => onStatus("CONFIRMED")}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-brand-700 px-3 text-sm font-semibold text-white disabled:opacity-60"
          >
            Confirmar
          </button>
        ) : null}
        {appointment.status === "CONFIRMED" ? (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => onStatus("COMPLETED")}
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-emerald-600 px-3 text-sm font-semibold text-white disabled:opacity-60"
            >
              Completar
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onStatus("NO_SHOW")}
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-stone-300 px-3 text-sm font-semibold text-stone-700 disabled:opacity-60"
            >
              No asistió
            </button>
          </>
        ) : null}
        {callHref ? (
          <a
            href={callHref}
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-stone-300 px-3 text-sm font-semibold text-stone-700"
          >
            Llamar
          </a>
        ) : null}
        {phoneDigits ? (
          <a
            href={`https://wa.me/${phoneDigits}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-emerald-200 px-3 text-sm font-semibold text-emerald-700"
          >
            WhatsApp
          </a>
        ) : null}
        <button
          type="button"
          onClick={onOpen}
          className="inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-semibold text-stone-500 hover:bg-stone-50"
        >
          Ver detalle
        </button>
      </div>
    </article>
  );
}

function AppointmentList({
  appointments,
  timezone,
  onSelect,
}: {
  appointments: AdminAgendaAppointment[];
  timezone: string;
  onSelect: (appointment: AdminAgendaAppointment) => void;
}) {
  if (appointments.length === 0) {
    return <EmptyState title="Sin citas" text="No hay citas registradas para este día." />;
  }
  return (
    <ul className="divide-y divide-stone-100">
      {appointments.map((appointment) => {
        const meta = STATUS_META[appointment.status];
        return (
          <li key={appointment.id}>
            <button
              type="button"
              onClick={() => onSelect(appointment)}
              className="flex w-full flex-wrap items-center gap-3 py-3 text-left hover:bg-stone-50"
            >
              <span className="w-16 shrink-0 text-sm font-semibold tabular-nums text-stone-700">
                {formatTimeInZone(appointment.startAt, timezone)}
              </span>
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${meta.badge}`}>
                {meta.label}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{appointment.client.name}</span>
                <span className="block truncate text-xs text-stone-500">
                  {appointment.staffName} · {appointment.items.map((item) => item.serviceName).join(", ")}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function AppointmentDetail({
  appointment,
  timezone,
  busy,
  error,
  onClose,
  onStatus,
  onRescheduled,
}: {
  appointment: AdminAgendaAppointment;
  timezone: string;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onStatus: (status: AppointmentStatus) => void;
  onRescheduled: () => void;
}) {
  const [rescheduling, setRescheduling] = useState(false);
  const meta = STATUS_META[appointment.status];
  const canReschedule = appointment.status === "PENDING" || appointment.status === "CONFIRMED";
  const whatsappDigits = appointment.client.phone.replace(/\D/g, "");

  if (rescheduling) {
    return (
      <RescheduleModal
        appointment={appointment}
        timezone={timezone}
        onClose={() => setRescheduling(false)}
        onDone={onRescheduled}
      />
    );
  }

  return (
    <Modal title="Detalle de la cita" onClose={onClose}>
      <div className="space-y-4">
        {error ? <Banner tone="error">{error}</Banner> : null}
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${meta.badge}`}>{meta.label}</span>
          <span className="rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-600">
            {appointment.source === "ONLINE" ? "Reserva en línea" : "Mostrador"}
          </span>
        </div>

        <div>
          <p className="text-lg font-semibold capitalize">
            {new Intl.DateTimeFormat("es-MX", {
              weekday: "long",
              day: "numeric",
              month: "long",
              timeZone: timezone,
            }).format(new Date(appointment.startAt))}
          </p>
          <p className="text-stone-600">
            {formatTimeInZone(appointment.startAt, timezone)} – {formatTimeInZone(appointment.endAt, timezone)} ·{" "}
            {appointment.staffName}
          </p>
        </div>

        <div className="rounded-xl bg-stone-50 p-4 text-sm">
          <p className="font-semibold">{appointment.client.name}</p>
          <p className="mt-0.5 text-stone-600">{appointment.client.phone}</p>
          {appointment.client.email ? <p className="text-stone-500">{appointment.client.email}</p> : null}
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
            {whatsappDigits ? (
              <a
                href={`tel:${appointment.client.phone.replace(/[^\d+]/g, "")}`}
                className="text-xs font-semibold text-stone-700 hover:underline"
              >
                Llamar →
              </a>
            ) : null}
            {whatsappDigits ? (
              <a
                href={`https://wa.me/${whatsappDigits}`}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-semibold text-emerald-700 hover:underline"
              >
                Escribir por WhatsApp →
              </a>
            ) : null}
          </div>
        </div>

        <div>
          <p className="text-sm font-semibold text-stone-500">Servicios</p>
          <ul className="mt-1 space-y-1 text-sm">
            {appointment.items.map((item) => (
              <li key={item.serviceId} className="flex justify-between gap-3">
                <span>
                  {item.serviceName}
                  <span className="ml-1 text-xs text-stone-400">({formatDuration(item.durationMin)})</span>
                </span>
                <span className="tabular-nums text-stone-500">{formatMoney(item.priceCents)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 flex justify-between border-t border-stone-100 pt-2 text-sm font-semibold">
            <span>Total</span>
            <span>{formatMoney(appointmentTotal(appointment))}</span>
          </p>
        </div>

        {appointment.notes || appointment.client.notes ? (
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
            {appointment.notes ?? appointment.client.notes}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2">
          {appointment.status === "PENDING" ? (
            <>
              <ActionButton tone="primary" disabled={busy} onClick={() => onStatus("CONFIRMED")}>
                Confirmar
              </ActionButton>
              <ActionButton tone="danger" disabled={busy} onClick={() => onStatus("CANCELLED")}>
                Rechazar
              </ActionButton>
            </>
          ) : null}
          {appointment.status === "CONFIRMED" ? (
            <>
              <ActionButton tone="primary" disabled={busy} onClick={() => onStatus("COMPLETED")}>
                Marcar completada
              </ActionButton>
              <ActionButton tone="secondary" disabled={busy} onClick={() => onStatus("NO_SHOW")}>
                No asistió
              </ActionButton>
              <ActionButton tone="danger" disabled={busy} onClick={() => onStatus("CANCELLED")}>
                Cancelar
              </ActionButton>
            </>
          ) : null}
          {appointment.status === "NO_SHOW" ? (
            <ActionButton tone="secondary" disabled={busy} onClick={() => onStatus("CONFIRMED")}>
              Reabrir como confirmada
            </ActionButton>
          ) : null}
          {canReschedule ? (
            <ActionButton tone="secondary" disabled={busy} onClick={() => setRescheduling(true)}>
              Reprogramar
            </ActionButton>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}

function ActionButton({
  tone,
  disabled,
  onClick,
  children,
}: {
  tone: "primary" | "secondary" | "danger";
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  const className = tone === "primary" ? btnPrimary : tone === "danger" ? btnDanger : btnSecondary;
  return (
    <button type="button" className={className} disabled={disabled} onClick={onClick}>
      {children}
    </button>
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
  const [date, setDate] = useState(() => {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(appointment.startAt));
    return parts;
  });
  const [staffId, setStaffId] = useState(appointment.staffId);
  const [availability, setAvailability] = useState<AvailabilityResponse | null>(null);
  const [selectedStart, setSelectedStart] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setAvailability(null);
    setSelectedStart("");
    const params = new URLSearchParams({ date, appointmentId: appointment.id });
    if (staffId) params.set("staffId", staffId);
    api
      .get<AvailabilityResponse>(`/admin/agenda/availability?${params.toString()}`)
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
  }, [date, staffId, appointment.id]);

  async function move() {
    if (!selectedStart) return;
    setSaving(true);
    setError(null);
    try {
      await api.patch(`/admin/appointments/${appointment.id}/reschedule`, {
        startAt: selectedStart,
        ...(staffId ? { staffId } : {}),
      });
      onDone();
    } catch (caught) {
      setError(errorMessage(caught));
      setSaving(false);
    }
  }

  return (
    <Modal title="Reprogramar cita" onClose={onClose}>
      <div className="space-y-4">
        <p className="rounded-xl bg-stone-50 px-4 py-3 text-sm text-stone-600">
          Ahora: {formatTimeInZone(appointment.startAt, timezone)}–{formatTimeInZone(appointment.endAt, timezone)} ·{" "}
          {appointment.staffName}
        </p>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm font-medium text-stone-700">
            Nueva fecha
            <input
              type="date"
              className={inputClass}
              value={date}
              min={dateInZone(timezone)}
              max={dateInZone(timezone, 30)}
              onChange={(event) => {
                if (event.target.value) setDate(event.target.value);
              }}
            />
          </label>
          <label className="block text-sm font-medium text-stone-700">
            Profesional
            <select className={inputClass} value={staffId} onChange={(event) => setStaffId(event.target.value)}>
              <option value="">Cualquiera disponible</option>
              <option value={appointment.staffId}>{appointment.staffName}</option>
            </select>
          </label>
        </div>

        {error ? <Banner tone="error">{error}</Banner> : null}

        {loading ? (
          <p className="text-sm text-stone-500">Buscando horas…</p>
        ) : !availability || availability.slots.length === 0 ? (
          <p className="rounded-xl border border-dashed border-stone-300 px-4 py-8 text-center text-sm text-stone-500">
            No hay horas disponibles ese día. Prueba otra fecha.
          </p>
        ) : (
          <div className="grid max-h-64 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-4">
            {availability.slots.map((slot) => {
              const active = selectedStart === slot.startAt;
              return (
                <button
                  key={slot.startAt}
                  type="button"
                  onClick={() => setSelectedStart(slot.startAt)}
                  className={`rounded-xl border px-2 py-2 text-sm font-semibold tabular-nums ${
                    active
                      ? "border-brand-700 bg-brand-700 text-white"
                      : "border-stone-200 bg-stone-50/60 text-stone-700 hover:border-stone-400"
                  }`}
                >
                  {formatTimeInZone(slot.startAt, availability.timezone)}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" className={btnSecondary} onClick={onClose}>
            Cerrar
          </button>
          <button type="button" className={btnPrimary} disabled={!selectedStart || saving} onClick={move}>
            {saving ? "Moviendo…" : "Mover cita"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
