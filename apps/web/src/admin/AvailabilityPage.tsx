import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router";
import type {
  AvailabilityResponse,
  PublicBusiness,
  PublicService,
  PublicStaff,
} from "@miagendaapp/shared";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { formatDateInZone, formatDuration, formatMoney, formatTimeInZone } from "../lib/format";
import { Banner, btnPrimary, EmptyState, inputClass, labelClass, Loading, PageHeader } from "./ui";

function dateInZone(timezone: string, offsetDays: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000));
}

export function AvailabilityPage() {
  const { user } = useAuth();
  const slug = user?.business?.slug ?? "";
  const [business, setBusiness] = useState<PublicBusiness | null>(null);
  const [services, setServices] = useState<PublicService[]>([]);
  const [staff, setStaff] = useState<PublicStaff[]>([]);
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [staffId, setStaffId] = useState("");
  const [date, setDate] = useState("");
  const [result, setResult] = useState<AvailabilityResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    async function load() {
      try {
        const [nextBusiness, nextServices, nextStaff] = await Promise.all([
          api.get<PublicBusiness>(`/public/b/${slug}`),
          api.get<PublicService[]>(`/public/b/${slug}/services`),
          api.get<PublicStaff[]>(`/public/b/${slug}/staff`),
        ]);
        setBusiness(nextBusiness);
        setServices(nextServices);
        setStaff(nextStaff);
        setSelectedServiceIds(nextServices[0] ? [nextServices[0].id] : []);
        setDate(dateInZone(nextBusiness.timezone, 1));
      } catch (caught) {
        setError(errorMessage(caught));
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [slug]);

  const eligibleStaff = staff.filter((member) =>
    selectedServiceIds.every((serviceId) => member.serviceIds.includes(serviceId)),
  );

  function toggleService(serviceId: string) {
    const next = selectedServiceIds.includes(serviceId)
      ? selectedServiceIds.filter((id) => id !== serviceId)
      : [...selectedServiceIds, serviceId];

    setSelectedServiceIds(next);
    setResult(null);
    if (staffId) {
      const stillEligible = staff.some(
        (member) => member.id === staffId && next.every((id) => member.serviceIds.includes(id)),
      );
      if (!stillEligible) setStaffId("");
    }
  }

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!business) return;
    if (selectedServiceIds.length === 0) {
      setError("Elige al menos un servicio.");
      return;
    }

    setSearching(true);
    setError(null);
    setResult(null);
    try {
      const params = new URLSearchParams({ serviceIds: selectedServiceIds.join(","), date });
      if (staffId) params.set("staffId", staffId);
      const data = await api.get<AvailabilityResponse>(
        `/public/b/${business.slug}/availability?${params.toString()}`,
      );
      setResult(data);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSearching(false);
    }
  }

  if (loading) return <Loading />;
  if (!business) {
    return (
      <div className="mx-auto max-w-3xl">
        <Banner tone="error">{error ?? "No se pudo cargar el negocio."}</Banner>
      </div>
    );
  }

  const staffName = (id: string) => staff.find((member) => member.id === id)?.name ?? "Profesional";
  const selectedDuration = services
    .filter((service) => selectedServiceIds.includes(service.id))
    .reduce((total, service) => total + service.durationMin + service.bufferMin, 0);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Disponibilidad"
        description="Prueba cómo verán tus clientes las horas disponibles. Esta vista previa usa los mismos datos y reglas que la reserva online."
        action={
          <Link to="/admin/horarios" className="text-sm font-semibold text-brand-700 hover:underline">
            Ajustar horarios →
          </Link>
        }
      />

      {error ? (
        <div className="mt-4">
          <Banner tone="error">{error}</Banner>
        </div>
      ) : null}

      <div className="mt-8 grid gap-6 lg:grid-cols-[340px_1fr]">
        <form onSubmit={search} className="h-fit space-y-5 rounded-2xl border border-stone-200 bg-white p-5">
          <fieldset>
            <legend className="text-sm font-semibold text-stone-700">Servicios</legend>
            <p className="mt-1 text-xs text-stone-500">Puedes combinar varios servicios en una cita.</p>
            <div className="mt-3 space-y-2">
              {services.length === 0 ? <p className="text-sm text-stone-400">No hay servicios activos.</p> : null}
              {services.map((service) => (
                <label
                  key={service.id}
                  className="flex cursor-pointer items-start gap-2 rounded-xl border border-stone-200 px-3 py-2 text-sm"
                >
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={selectedServiceIds.includes(service.id)}
                    onChange={() => toggleService(service.id)}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{service.name}</span>
                    <span className="text-xs text-stone-500">
                      {formatDuration(service.durationMin)}
                      {service.bufferMin > 0 ? ` + ${service.bufferMin} min` : ""} ·{" "}
                      {formatMoney(service.priceCents, business.currency)}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <label className={labelClass}>
            Profesional
            <select className={inputClass} value={staffId} onChange={(event) => setStaffId(event.target.value)}>
              <option value="">Cualquiera disponible</option>
              {eligibleStaff.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}
                  {member.title ? ` · ${member.title}` : ""}
                </option>
              ))}
            </select>
          </label>

          <label className={labelClass}>
            Fecha
            <input
              type="date"
              required
              className={inputClass}
              min={dateInZone(business.timezone, 0)}
              max={dateInZone(business.timezone, 30)}
              value={date}
              onChange={(event) => {
                setDate(event.target.value);
                setResult(null);
              }}
            />
          </label>

          <div className="rounded-xl bg-stone-50 px-3 py-2 text-xs text-stone-500">
            Hora de {business.timezone.replace("America/", "").replace("_", " ")} · citas cada 15 minutos ·
            reserva de 1 h a 30 días.
          </div>

          <button type="submit" className={`${btnPrimary} w-full`} disabled={searching || selectedServiceIds.length === 0}>
            {searching ? "Buscando…" : "Ver disponibilidad"}
          </button>
        </form>

        <section className="rounded-2xl border border-stone-200 bg-white p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold">
                {result ? formatDateInZone(`${result.date}T12:00:00`, result.timezone) : "Elige servicios y fecha"}
              </h2>
              <p className="mt-1 text-sm text-stone-500">
                {result
                  ? `${result.slots.length} ${result.slots.length === 1 ? "hora disponible" : "horas disponibles"} · ${formatDuration(result.durationMin)} por cita`
                  : "Las horas se calculan con el horario del negocio, los turnos, descansos y citas existentes."}
              </p>
            </div>
            {selectedDuration > 0 ? (
              <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800">
                {formatDuration(selectedDuration)} en total
              </span>
            ) : null}
          </div>

          {!result ? (
            <div className="mt-6">
              <EmptyState
                title="Vista previa"
                text="Selecciona uno o varios servicios, el profesional y la fecha para ver las horas que ofrecería la reserva pública."
              />
            </div>
          ) : result.slots.length === 0 ? (
            <div className="mt-6">
              <EmptyState
                title="Sin horarios disponibles"
                text="No queda tiempo libre ese día para esta combinación. Prueba otra fecha, otro profesional o ajusta los horarios."
              />
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
              {result.slots.map((slot) => (
                <div
                  key={slot.startAt}
                  className="rounded-xl border border-stone-200 bg-stone-50/60 px-3 py-2.5 text-center"
                >
                  <p className="text-base font-semibold tabular-nums">
                    {formatTimeInZone(slot.startAt, result.timezone)}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-stone-500">
                    {staffId
                      ? staffName(staffId)
                      : slot.staffIds.length === 1
                        ? staffName(slot.staffIds[0]!)
                        : `${slot.staffIds.length} profesionales`}
                  </p>
                </div>
              ))}
            </div>
          )}

          <p className="mt-6 text-xs text-stone-400">
            La selección de una hora y la creación de la cita llegarán en la siguiente fase.
          </p>
        </section>
      </div>
    </div>
  );
}
