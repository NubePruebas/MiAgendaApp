import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import type {
  AvailabilityResponse,
  PublicAppointment,
  PublicBusiness,
  PublicReviewsResponse,
  PublicService,
  PublicStaff,
} from "@miagendaapp/shared";
import { api, errorMessage } from "../lib/api";
import { formatDateInZone, formatDuration, formatMoney, formatTimeInZone } from "../lib/format";
import { facebookUrl, instagramUrl, tiktokUrl, websiteUrl, whatsappUrl } from "../lib/social";
import { Stars } from "../components/Stars";

function dateInZone(timezone: string, offsetDays: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000));
}

const inputClass =
  "mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-stone-500 focus:ring-2 focus:ring-stone-200";

type Step = 1 | 2 | 3 | 4;

export function PublicBookingPage() {
  const { slug = "" } = useParams();
  const navigate = useNavigate();

  const [business, setBusiness] = useState<PublicBusiness | null>(null);
  const [services, setServices] = useState<PublicService[]>([]);
  const [staff, setStaff] = useState<PublicStaff[]>([]);
  const [reviews, setReviews] = useState<PublicReviewsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [step, setStep] = useState<Step>(1);
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [staffId, setStaffId] = useState("");
  const [date, setDate] = useState("");
  const [availability, setAvailability] = useState<AvailabilityResponse | null>(null);
  const [selectedStart, setSelectedStart] = useState("");
  const [searching, setSearching] = useState(false);

  const [client, setClient] = useState({ name: "", phone: "", email: "", notes: "" });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const [nextBusiness, nextServices, nextStaff, nextReviews] = await Promise.all([
          api.get<PublicBusiness>(`/public/b/${slug}`),
          api.get<PublicService[]>(`/public/b/${slug}/services`),
          api.get<PublicStaff[]>(`/public/b/${slug}/staff`),
          api.get<PublicReviewsResponse>(`/public/b/${slug}/reviews`),
        ]);
        setBusiness(nextBusiness);
        setServices(nextServices);
        setStaff(nextStaff);
        setReviews(nextReviews);
        setDate(dateInZone(nextBusiness.timezone, 1));
      } catch (caught) {
        setError(errorMessage(caught));
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [slug]);

  const selectedServices = useMemo(
    () => services.filter((service) => selectedServiceIds.includes(service.id)),
    [services, selectedServiceIds],
  );
  const totalDuration = selectedServices.reduce((total, service) => total + service.durationMin + service.bufferMin, 0);
  const totalPrice = selectedServices.reduce((total, service) => total + service.priceCents, 0);
  const requiresApproval = selectedServices.some((service) => service.requiresApproval);

  const eligibleStaff = staff.filter((member) =>
    selectedServiceIds.every((serviceId) => member.serviceIds.includes(serviceId)),
  );

  const grouped = useMemo(() => {
    const groups: Array<{ name: string; services: PublicService[] }> = [];
    for (const service of services) {
      const name = service.category?.name ?? "Otros servicios";
      const group = groups.find((entry) => entry.name === name);
      if (group) group.services.push(service);
      else groups.push({ name, services: [service] });
    }
    return groups;
  }, [services]);

  function toggleService(serviceId: string) {
    const next = selectedServiceIds.includes(serviceId)
      ? selectedServiceIds.filter((id) => id !== serviceId)
      : [...selectedServiceIds, serviceId];
    setSelectedServiceIds(next);
    setAvailability(null);
    setSelectedStart("");
    if (staffId) {
      const stillEligible = staff.some(
        (member) => member.id === staffId && next.every((id) => member.serviceIds.includes(id)),
      );
      if (!stillEligible) setStaffId("");
    }
  }

  async function searchAvailability(nextDate = date) {
    if (!business || selectedServiceIds.length === 0) return;
    setSearching(true);
    setError(null);
    setAvailability(null);
    setSelectedStart("");
    try {
      const params = new URLSearchParams({ serviceIds: selectedServiceIds.join(","), date: nextDate });
      if (staffId) params.set("staffId", staffId);
      const data = await api.get<AvailabilityResponse>(`/public/b/${business.slug}/availability?${params.toString()}`);
      setAvailability(data);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSearching(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!business || !selectedStart) return;
    setSubmitting(true);
    setError(null);
    try {
      const created = await api.post<PublicAppointment>(`/public/b/${business.slug}/appointments`, {
        serviceIds: selectedServiceIds,
        staffId: staffId || null,
        startAt: selectedStart,
        client: {
          name: client.name,
          phone: client.phone,
          email: client.email || null,
          notes: client.notes || null,
        },
      });
      navigate(`/cita/${created.token}`, { replace: true });
    } catch (caught) {
      setError(errorMessage(caught));
      setSubmitting(false);
      await searchAvailability();
      setStep(3);
    }
  }

  const accent = business?.accentColor ?? "#a21caf";

  if (loading) {
    return <div className="grid min-h-dvh place-items-center text-sm text-stone-500">Cargando…</div>;
  }

  if (!business) {
    return (
      <main className="grid min-h-dvh place-items-center px-6">
        <div className="max-w-md rounded-2xl border border-stone-200 bg-white p-8 text-center">
          <h1 className="text-xl font-semibold">Negocio no disponible</h1>
          <p className="mt-2 text-sm text-stone-600">{error ?? "No encontramos este negocio."}</p>
          <Link to="/" className="mt-6 inline-block text-sm font-semibold text-stone-700 hover:underline">
            Ir a MiAgendaApp
          </Link>
        </div>
      </main>
    );
  }

  const staffName = (id: string) => staff.find((member) => member.id === id)?.name ?? "Profesional";

  const whatsappHref = whatsappUrl(
    business.whatsappPhone ?? business.phone,
    `Hola ${business.name}, quiero información sobre una cita.`,
  );
  const socialLinks = [
    { label: "WhatsApp", href: whatsappHref },
    { label: "Instagram", href: instagramUrl(business.instagram) },
    { label: "Facebook", href: facebookUrl(business.facebookUrl) },
    { label: "TikTok", href: tiktokUrl(business.tiktokUrl) },
    { label: "Sitio web", href: websiteUrl(business.websiteUrl) },
  ].filter((link): link is { label: string; href: string } => Boolean(link.href));

  return (
    <div className="min-h-dvh bg-stone-50" style={{ ["--accent" as string]: accent }}>
      <header className="border-b border-stone-200 bg-white" style={{ borderTopColor: accent, borderTopWidth: 4 }}>
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-4 px-4 py-5 sm:px-6">
          {business.logoUrl ? (
            <img src={business.logoUrl} alt={business.name} className="size-14 rounded-2xl object-cover" />
          ) : (
            <span
              className="grid size-14 place-items-center rounded-2xl text-xl font-semibold text-white"
              style={{ backgroundColor: accent }}
            >
              {business.name.slice(0, 1)}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-semibold tracking-tight">{business.name}</h1>
            {business.description ? <p className="mt-0.5 line-clamp-2 text-sm text-stone-500">{business.description}</p> : null}
          </div>
          {whatsappHref ? (
            <a
              href={whatsappHref}
              target="_blank"
              rel="noreferrer"
              className="rounded-xl px-3 py-2 text-sm font-semibold text-white"
              style={{ backgroundColor: accent }}
            >
              WhatsApp
            </a>
          ) : null}
          {business.phone ? (
            <a
              href={`tel:${business.phone}`}
              className="rounded-xl border border-stone-300 px-3 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50"
            >
              Llamar
            </a>
          ) : null}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        {error ? (
          <p role="alert" className="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </p>
        ) : null}

        <ol className="mb-6 flex flex-wrap gap-2 text-xs font-semibold">
          {["Servicios", "Profesional", "Fecha y hora", "Tus datos"].map((label, index) => {
            const number = (index + 1) as Step;
            return (
              <li
                key={label}
                className={`rounded-full px-3 py-1.5 ${
                  step === number ? "text-white" : step > number ? "bg-stone-200 text-stone-700" : "bg-white text-stone-400 ring-1 ring-stone-200"
                }`}
                style={step === number ? { backgroundColor: accent } : undefined}
              >
                {number}. {label}
              </li>
            );
          })}
        </ol>

        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
            {step === 1 ? (
              <div>
                <h2 className="text-lg font-semibold">Elige tus servicios</h2>
                <p className="mt-1 text-sm text-stone-500">Puedes combinar varios servicios en una misma cita.</p>
                <div className="mt-5 space-y-5">
                  {grouped.map((group) => (
                    <div key={group.name}>
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-400">{group.name}</h3>
                      <div className="mt-2 space-y-2">
                        {group.services.map((service) => {
                          const checked = selectedServiceIds.includes(service.id);
                          return (
                            <label
                              key={service.id}
                              className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 ${
                                checked ? "border-stone-400 bg-stone-50" : "border-stone-200"
                              }`}
                            >
                              <input
                                type="checkbox"
                                className="mt-1"
                                checked={checked}
                                onChange={() => toggleService(service.id)}
                              />
                              <span className="min-w-0 flex-1">
                                <span className="flex flex-wrap items-center gap-2">
                                  <span className="font-medium">{service.name}</span>
                                  {service.requiresApproval ? (
                                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700">
                                      Sujeto a confirmación
                                    </span>
                                  ) : null}
                                </span>
                                {service.description ? (
                                  <span className="mt-0.5 block text-sm text-stone-500">{service.description}</span>
                                ) : null}
                                <span className="mt-0.5 block text-xs text-stone-500">
                                  {formatDuration(service.durationMin)}
                                  {service.bufferMin > 0 ? ` + ${service.bufferMin} min` : ""} ·{" "}
                                  {formatMoney(service.priceCents, business.currency)}
                                </span>
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={selectedServiceIds.length === 0}
                  onClick={() => setStep(2)}
                  className="mt-6 w-full rounded-xl px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
                  style={{ backgroundColor: accent }}
                >
                  Continuar
                </button>
              </div>
            ) : null}

            {step === 2 ? (
              <div>
                <h2 className="text-lg font-semibold">¿Con quién quieres tu cita?</h2>
                <p className="mt-1 text-sm text-stone-500">Elige a una persona o deja que te asignemos a quien esté libre.</p>
                <div className="mt-5 space-y-2">
                  <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-stone-200 px-4 py-3">
                    <input type="radio" name="staff" checked={staffId === ""} onChange={() => setStaffId("")} />
                    <span className="font-medium">Cualquiera disponible</span>
                  </label>
                  {eligibleStaff.map((member) => (
                    <label
                      key={member.id}
                      className="flex cursor-pointer items-center gap-3 rounded-xl border border-stone-200 px-4 py-3"
                    >
                      <input
                        type="radio"
                        name="staff"
                        checked={staffId === member.id}
                        onChange={() => setStaffId(member.id)}
                      />
                      <span>
                        <span className="block font-medium">{member.name}</span>
                        {member.title ? <span className="text-sm text-stone-500">{member.title}</span> : null}
                      </span>
                    </label>
                  ))}
                </div>
                <div className="mt-6 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="rounded-xl border border-stone-300 px-4 py-3 text-sm font-semibold text-stone-700"
                  >
                    Atrás
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStep(3);
                      void searchAvailability();
                    }}
                    className="flex-1 rounded-xl px-4 py-3 text-sm font-semibold text-white"
                    style={{ backgroundColor: accent }}
                  >
                    Ver horarios
                  </button>
                </div>
              </div>
            ) : null}

            {step === 3 ? (
              <div>
                <h2 className="text-lg font-semibold">Elige fecha y hora</h2>
                <p className="mt-1 text-sm text-stone-500">
                  Hora de {business.timezone.replace("America/", "").replace("_", " ")} · citas cada 15 minutos.
                </p>
                <div className="mt-4 flex flex-wrap items-end gap-3">
                  <label className="flex-1 text-sm font-medium text-stone-700">
                    Fecha
                    <input
                      type="date"
                      className={inputClass}
                      min={dateInZone(business.timezone, 0)}
                      max={dateInZone(business.timezone, 30)}
                      value={date}
                      onChange={(event) => {
                        setDate(event.target.value);
                        void searchAvailability(event.target.value);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => searchAvailability()}
                    className="rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-semibold text-stone-700"
                    disabled={searching}
                  >
                    {searching ? "Buscando…" : "Actualizar"}
                  </button>
                </div>

                <div className="mt-5">
                  {searching ? (
                    <p className="text-sm text-stone-500">Buscando horas…</p>
                  ) : availability && availability.slots.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-stone-300 px-4 py-8 text-center text-sm text-stone-500">
                      No hay horas disponibles ese día. Prueba otra fecha.
                    </p>
                  ) : availability ? (
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                      {availability.slots.map((slot) => {
                        const value = slot.startAt;
                        const active = selectedStart === value;
                        return (
                          <button
                            key={value}
                            type="button"
                            onClick={() => setSelectedStart(value)}
                            className={`rounded-xl border px-2 py-2.5 text-center text-sm font-semibold tabular-nums ${
                              active ? "text-white" : "border-stone-200 bg-stone-50/60 text-stone-700 hover:border-stone-400"
                            }`}
                            style={active ? { backgroundColor: accent, borderColor: accent } : undefined}
                          >
                            {formatTimeInZone(value, availability.timezone)}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>

                <div className="mt-6 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="rounded-xl border border-stone-300 px-4 py-3 text-sm font-semibold text-stone-700"
                  >
                    Atrás
                  </button>
                  <button
                    type="button"
                    disabled={!selectedStart}
                    onClick={() => setStep(4)}
                    className="flex-1 rounded-xl px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
                    style={{ backgroundColor: accent }}
                  >
                    Continuar
                  </button>
                </div>
              </div>
            ) : null}

            {step === 4 ? (
              <form onSubmit={submit}>
                <h2 className="text-lg font-semibold">Tus datos</h2>
                <p className="mt-1 text-sm text-stone-500">Solo necesitamos tu nombre y teléfono para apartar la cita.</p>
                <div className="mt-4 space-y-3">
                  <label className="block text-sm font-medium text-stone-700">
                    Nombre completo *
                    <input
                      required
                      minLength={2}
                      maxLength={80}
                      className={inputClass}
                      value={client.name}
                      onChange={(event) => setClient({ ...client, name: event.target.value })}
                    />
                  </label>
                  <label className="block text-sm font-medium text-stone-700">
                    Teléfono (WhatsApp) *
                    <input
                      required
                      inputMode="tel"
                      className={inputClass}
                      placeholder="55 1234 5678"
                      value={client.phone}
                      onChange={(event) => setClient({ ...client, phone: event.target.value })}
                    />
                  </label>
                  <label className="block text-sm font-medium text-stone-700">
                    Correo (opcional)
                    <input
                      type="email"
                      className={inputClass}
                      value={client.email}
                      onChange={(event) => setClient({ ...client, email: event.target.value })}
                    />
                  </label>
                  <label className="block text-sm font-medium text-stone-700">
                    Notas (opcional)
                    <textarea
                      rows={3}
                      maxLength={500}
                      className={inputClass}
                      placeholder="Alergias, preferencias, primera vez…"
                      value={client.notes}
                      onChange={(event) => setClient({ ...client, notes: event.target.value })}
                    />
                  </label>
                </div>

                {requiresApproval || !selectedStart ? null : null}
                <p className="mt-4 rounded-xl bg-stone-50 px-4 py-3 text-xs text-stone-500">
                  {requiresApproval
                    ? "Este servicio requiere que el negocio confirme tu cita. Te avisaremos por WhatsApp."
                    : "Tu cita quedará confirmada al enviarla."}
                </p>

                <div className="mt-6 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="rounded-xl border border-stone-300 px-4 py-3 text-sm font-semibold text-stone-700"
                  >
                    Atrás
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || !selectedStart}
                    className="flex-1 rounded-xl px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
                    style={{ backgroundColor: accent }}
                  >
                    {submitting ? "Reservando…" : "Confirmar reserva"}
                  </button>
                </div>
              </form>
            ) : null}
          </section>

          <aside className="h-fit rounded-2xl border border-stone-200 bg-white p-5 lg:sticky lg:top-4">
            <h2 className="text-sm font-semibold text-stone-500">Resumen</h2>
            {selectedServices.length === 0 ? (
              <p className="mt-2 text-sm text-stone-400">Aún no eliges servicios.</p>
            ) : (
              <ul className="mt-2 space-y-1 text-sm">
                {selectedServices.map((service) => (
                  <li key={service.id} className="flex justify-between gap-3">
                    <span className="text-stone-600">{service.name}</span>
                    <span className="tabular-nums text-stone-500">{formatMoney(service.priceCents, business.currency)}</span>
                  </li>
                ))}
              </ul>
            )}
            <dl className="mt-4 space-y-1 border-t border-stone-100 pt-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-stone-500">Duración</dt>
                <dd className="font-medium">{formatDuration(totalDuration)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-stone-500">Total</dt>
                <dd className="font-semibold">{formatMoney(totalPrice, business.currency)}</dd>
              </div>
              {selectedStart && availability ? (
                <div className="flex justify-between">
                  <dt className="text-stone-500">Cita</dt>
                  <dd className="text-right font-medium">
                    {formatDateInZone(selectedStart, availability.timezone)}
                    <span className="block text-xs text-stone-500">
                      {formatTimeInZone(selectedStart, availability.timezone)} ·{" "}
                      {staffId ? staffName(staffId) : "cualquiera disponible"}
                    </span>
                  </dd>
                </div>
              ) : null}
            </dl>
            {business.address ? <p className="mt-4 text-xs text-stone-500">📍 {business.address}</p> : null}
            {business.email ? (
              <p className="mt-1 truncate text-xs text-stone-500">
                ✉️{" "}
                <a href={`mailto:${business.email}`} className="hover:underline">
                  {business.email}
                </a>
              </p>
            ) : null}
            {socialLinks.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-1.5 border-t border-stone-100 pt-3">
                {socialLinks.map((link) => (
                  <a
                    key={link.label}
                    href={link.href}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-full bg-stone-100 px-2.5 py-1 text-[11px] font-semibold text-stone-600 hover:bg-stone-200"
                  >
                    {link.label}
                  </a>
                ))}
              </div>
            ) : null}
          </aside>
        </div>

        {(business.photos.length > 0 || reviews) && (
          <div className="mt-10 space-y-8">
            {business.photos.length > 0 ? (
              <section>
                <h2 className="text-lg font-semibold tracking-tight">Conoce el lugar</h2>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {business.photos.map((photo) => (
                    <figure key={photo.id} className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
                      <img
                        src={photo.url}
                        alt={photo.caption ?? `Foto de ${business.name}`}
                        className="h-36 w-full object-cover sm:h-44"
                        loading="lazy"
                      />
                      {photo.caption ? (
                        <figcaption className="px-3 py-2 text-xs text-stone-500">{photo.caption}</figcaption>
                      ) : null}
                    </figure>
                  ))}
                </div>
              </section>
            ) : null}

            {reviews ? (
              <section>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-semibold tracking-tight">Opiniones</h2>
                  {reviews.count > 0 ? (
                    <div className="flex items-center gap-2 text-sm">
                      <Stars value={reviews.average ?? 0} size={17} />
                      <span className="font-semibold">{reviews.average}</span>
                      <span className="text-stone-500">({reviews.count})</span>
                    </div>
                  ) : null}
                </div>

                {reviews.count === 0 ? (
                  <p className="mt-3 rounded-2xl border border-dashed border-stone-300 bg-white px-4 py-8 text-center text-sm text-stone-500">
                    Todavía no hay reseñas publicadas. ¡Sé la primera persona en opinar!
                  </p>
                ) : (
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {reviews.reviews.map((review) => (
                      <article key={review.id} className="rounded-2xl border border-stone-200 bg-white p-4">
                        <div className="flex items-center justify-between gap-2">
                          <Stars value={review.rating} size={15} />
                          <span className="text-xs text-stone-400">
                            {new Intl.DateTimeFormat("es-MX", { month: "short", year: "numeric" }).format(
                              new Date(review.createdAt),
                            )}
                          </span>
                        </div>
                        {review.comment ? (
                          <p className="mt-2 text-sm leading-relaxed text-stone-700">“{review.comment}”</p>
                        ) : null}
                        <p className="mt-2 text-xs text-stone-500">
                          {review.clientName} · {review.services.join(", ")}
                        </p>
                        <p className="text-xs text-stone-400">Atendida por {review.staffName}</p>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            ) : null}
          </div>
        )}
      </main>
    </div>
  );
}
