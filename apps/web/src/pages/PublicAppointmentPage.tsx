import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import type { AvailabilityResponse, PublicAppointment } from "@miagendaapp/shared";
import { api, errorMessage } from "../lib/api";
import { formatDateInZone, formatDuration, formatMoney, formatTimeInZone } from "../lib/format";
import { whatsappUrl } from "../lib/social";
import { Stars } from "../components/Stars";

const STATUS_LABEL: Record<PublicAppointment["status"], string> = {
  PENDING: "Pendiente de confirmación",
  CONFIRMED: "Cita confirmada",
  CANCELLED: "Cita cancelada",
  COMPLETED: "Cita completada",
  NO_SHOW: "No asistió",
};

export function PublicAppointmentPage() {
  const { token = "" } = useParams();
  const [appointment, setAppointment] = useState<PublicAppointment | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [reviewRating, setReviewRating] = useState(0);
  const [reviewComment, setReviewComment] = useState("");
  const [sendingReview, setSendingReview] = useState(false);
  const [rescheduling, setRescheduling] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [availability, setAvailability] = useState<AvailabilityResponse | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedStart, setSelectedStart] = useState("");
  const [moving, setMoving] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        setAppointment(await api.get<PublicAppointment>(`/public/appointments/${token}`));
      } catch (caught) {
        setError(errorMessage(caught));
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [token]);

  async function cancel() {
    setCancelling(true);
    setError(null);
    try {
      setAppointment(await api.post<PublicAppointment>(`/public/appointments/${token}/cancel`));
      setConfirmingCancel(false);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setCancelling(false);
    }
  }

  async function submitReview() {
    if (reviewRating < 1) return;
    setSendingReview(true);
    setError(null);
    try {
      setAppointment(
        await api.post<PublicAppointment>(`/public/appointments/${token}/review`, {
          rating: reviewRating,
          comment: reviewComment.trim() || null,
        }),
      );
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSendingReview(false);
    }
  }

  useEffect(() => {
    if (!rescheduling || !rescheduleDate) return;
    let active = true;
    setLoadingSlots(true);
    setAvailability(null);
    setSelectedStart("");
    setError(null);
    api
      .get<AvailabilityResponse>(`/public/appointments/${token}/availability?date=${rescheduleDate}`)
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
  }, [rescheduling, rescheduleDate, token]);

  function openReschedule() {
    if (!appointment) return;
    const first = new Intl.DateTimeFormat("en-CA", {
      timeZone: appointment.timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(appointment.startAt));
    setRescheduleDate(first);
    setRescheduling(true);
    setConfirmingCancel(false);
  }

  async function move() {
    if (!selectedStart) return;
    setMoving(true);
    setError(null);
    try {
      setAppointment(
        await api.post<PublicAppointment>(`/public/appointments/${token}/reschedule`, {
          startAt: selectedStart,
        }),
      );
      setRescheduling(false);
      setAvailability(null);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setMoving(false);
    }
  }

  if (loading) {
    return <div className="grid min-h-dvh place-items-center text-sm text-stone-500">Cargando tu cita…</div>;
  }

  if (!appointment) {
    return (
      <main className="grid min-h-dvh place-items-center px-6">
        <div className="max-w-md rounded-2xl border border-stone-200 bg-white p-8 text-center">
          <h1 className="text-xl font-semibold">No encontramos la cita</h1>
          <p className="mt-2 text-sm text-stone-600">{error ?? "Revisa el enlace o contacta al negocio."}</p>
          <Link to="/" className="mt-6 inline-block text-sm font-semibold text-stone-700 hover:underline">
            Ir a MiAgendaApp
          </Link>
        </div>
      </main>
    );
  }

  const accent = appointment.business.accentColor;
  const total = appointment.services.reduce((sum, service) => sum + service.priceCents, 0);
  const whatsappHref = whatsappUrl(
    appointment.business.whatsappPhone ?? appointment.business.phone,
    `Hola ${appointment.business.name}, reservé una cita para ${formatDateInZone(
      appointment.startAt,
      appointment.timezone,
    )} a las ${formatTimeInZone(appointment.startAt, appointment.timezone)}. Mi nombre es ${appointment.client.name}.`,
  );

  return (
    <div className="min-h-dvh bg-stone-50 px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-lg">
        <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8" style={{ borderTopColor: accent, borderTopWidth: 4 }}>
          <p className="text-sm font-semibold" style={{ color: accent }}>
            {STATUS_LABEL[appointment.status]}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">{appointment.business.name}</h1>
          {appointment.status === "PENDING" ? (
            <p className="mt-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
              Tu solicitud fue recibida. El negocio confirmará la cita y te avisará por WhatsApp.
            </p>
          ) : null}
          {appointment.status === "CONFIRMED" ? (
            <p className="mt-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              ¡Todo listo! Te esperamos el {formatDateInZone(appointment.startAt, appointment.timezone)}.
            </p>
          ) : null}
          {appointment.status === "CANCELLED" ? (
            <p className="mt-2 rounded-xl bg-stone-100 px-4 py-3 text-sm text-stone-600">
              Esta cita fue cancelada y el horario quedó libre.
            </p>
          ) : null}

          <dl className="mt-6 space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-stone-500">Fecha</dt>
              <dd className="text-right font-medium capitalize">
                {formatDateInZone(appointment.startAt, appointment.timezone)}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-stone-500">Hora</dt>
              <dd className="text-right font-medium">
                {formatTimeInZone(appointment.startAt, appointment.timezone)} –{" "}
                {formatTimeInZone(appointment.endAt, appointment.timezone)}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-stone-500">Profesional</dt>
              <dd className="text-right font-medium">{appointment.staff.name}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-stone-500">A nombre de</dt>
              <dd className="text-right font-medium">{appointment.client.name}</dd>
            </div>
            {appointment.business.address ? (
              <div className="flex justify-between gap-4">
                <dt className="text-stone-500">Dirección</dt>
                <dd className="text-right font-medium">{appointment.business.address}</dd>
              </div>
            ) : null}
          </dl>

          <div className="mt-5 border-t border-stone-100 pt-4">
            <h2 className="text-sm font-semibold text-stone-500">Servicios</h2>
            <ul className="mt-2 space-y-1 text-sm">
              {appointment.services.map((service) => (
                <li key={service.id} className="flex justify-between gap-3">
                  <span className="text-stone-700">
                    {service.name}
                    <span className="ml-1 text-xs text-stone-400">({formatDuration(service.durationMin)})</span>
                  </span>
                  <span className="tabular-nums text-stone-500">{formatMoney(service.priceCents)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-2 flex justify-between border-t border-stone-100 pt-2 text-sm font-semibold">
              <span>Total</span>
              <span>{formatMoney(total)}</span>
            </div>
          </div>

          {appointment.client.notes ? (
            <p className="mt-4 rounded-xl bg-stone-50 px-4 py-3 text-xs text-stone-500">
              Nota: {appointment.client.notes}
            </p>
          ) : null}

          {appointment.canReview ? (
            <div className="mt-5 rounded-2xl border border-stone-200 p-4">
              <h2 className="text-sm font-semibold text-stone-700">¿Cómo te fue en tu cita?</h2>
              <p className="mt-0.5 text-xs text-stone-500">
                Tu opinión ayuda a otros clientes. El negocio la revisará antes de publicarla.
              </p>
              <div className="mt-3 flex items-center gap-1" role="radiogroup" aria-label="Calificación">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={reviewRating === value}
                    aria-label={`${value} de 5 estrellas`}
                    onClick={() => setReviewRating(value)}
                    className="rounded-md p-0.5 transition hover:scale-110"
                  >
                    <svg
                      viewBox="0 0 20 20"
                      width={28}
                      height={28}
                      fill="currentColor"
                      className={value <= reviewRating ? "text-amber-400" : "text-stone-200"}
                      aria-hidden="true"
                    >
                      <path d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L1.5 7.7l5.9-.9L10 1.5z" />
                    </svg>
                  </button>
                ))}
              </div>
              <textarea
                rows={3}
                maxLength={600}
                value={reviewComment}
                onChange={(event) => setReviewComment(event.target.value)}
                placeholder="Cuéntanos qué te gustó (opcional)"
                className="mt-3 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-stone-500 focus:ring-2 focus:ring-stone-200"
              />
              <button
                type="button"
                onClick={submitReview}
                disabled={reviewRating < 1 || sendingReview}
                className="mt-3 w-full rounded-xl px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                style={{ backgroundColor: accent }}
              >
                {sendingReview ? "Enviando…" : "Enviar reseña"}
              </button>
            </div>
          ) : appointment.review ? (
            <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
              <div className="flex items-center gap-2">
                <Stars value={appointment.review.rating} size={16} />
                <span className="text-sm font-semibold text-emerald-900">Gracias por tu reseña</span>
              </div>
              {appointment.review.comment ? (
                <p className="mt-1.5 text-sm text-emerald-900">“{appointment.review.comment}”</p>
              ) : null}
              <p className="mt-1.5 text-xs text-emerald-700">
                {appointment.review.approved
                  ? "Ya está publicada en la página del negocio."
                  : "Está pendiente de revisión por el negocio."}
              </p>
            </div>
          ) : null}

          {error ? (
            <p role="alert" className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </p>
          ) : null}

          <div className="mt-6 space-y-2">
            {whatsappHref ? (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noreferrer"
                className="block rounded-xl bg-emerald-600 px-4 py-3 text-center text-sm font-semibold text-white hover:bg-emerald-700"
              >
                Escribir por WhatsApp
              </a>
            ) : null}

            {rescheduling ? (
              <div className="rounded-xl border border-stone-200 p-4">
                <p className="text-sm font-semibold text-stone-700">
                  Elige tu nueva fecha (con {appointment.staff.name})
                </p>
                <input
                  type="date"
                  value={rescheduleDate}
                  onChange={(event) => setRescheduleDate(event.target.value)}
                  className="mt-3 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-stone-500 focus:ring-2 focus:ring-stone-200"
                />
                <div className="mt-3">
                  {loadingSlots ? (
                    <p className="text-sm text-stone-500">Buscando horarios…</p>
                  ) : availability && availability.slots.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {availability.slots.map((slot) => {
                        const active = selectedStart === slot.startAt;
                        return (
                          <button
                            key={slot.startAt}
                            type="button"
                            onClick={() => setSelectedStart(slot.startAt)}
                            className="rounded-xl border px-3 py-2 text-sm font-semibold"
                            style={
                              active
                                ? { backgroundColor: accent, borderColor: accent, color: "#fff" }
                                : { borderColor: "#d6d3d1", color: "#44403c" }
                            }
                          >
                            {formatTimeInZone(slot.startAt, appointment.timezone)}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-sm text-stone-500">No hay horarios disponibles ese día.</p>
                  )}
                </div>
                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRescheduling(false);
                      setSelectedStart("");
                    }}
                    className="flex-1 rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-semibold text-stone-700"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={move}
                    disabled={!selectedStart || moving}
                    className="flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                    style={{ backgroundColor: accent }}
                  >
                    {moving ? "Moviendo…" : "Confirmar cambio"}
                  </button>
                </div>
              </div>
            ) : appointment.canReschedule ? (
              <button
                type="button"
                onClick={openReschedule}
                className="w-full rounded-xl border border-stone-300 px-4 py-3 text-sm font-semibold text-stone-700 hover:bg-stone-50"
              >
                Cambiar fecha u hora
              </button>
            ) : null}

            {rescheduling ? null : appointment.canCancel ? (
              confirmingCancel ? (
                <div className="rounded-xl border border-rose-200 p-4">
                  <p className="text-sm text-stone-700">¿Seguro que quieres cancelar tu cita?</p>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmingCancel(false)}
                      className="flex-1 rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-semibold text-stone-700"
                    >
                      Conservar
                    </button>
                    <button
                      type="button"
                      onClick={cancel}
                      disabled={cancelling}
                      className="flex-1 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
                    >
                      {cancelling ? "Cancelando…" : "Sí, cancelar"}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingCancel(true)}
                  className="w-full rounded-xl border border-stone-300 px-4 py-3 text-sm font-semibold text-stone-600 hover:bg-stone-50"
                >
                  Cancelar cita
                </button>
              )
            ) : appointment.status === "PENDING" || appointment.status === "CONFIRMED" ? (
              <p className="text-center text-xs text-stone-500">
                Ya no se puede cancelar en línea (menos de 24 h). Contacta directamente al negocio.
              </p>
            ) : null}

            <Link
              to={`/b/${appointment.business.slug}`}
              className="block rounded-xl px-4 py-3 text-center text-sm font-semibold text-stone-600 hover:bg-stone-50"
            >
              Reservar otra cita
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
