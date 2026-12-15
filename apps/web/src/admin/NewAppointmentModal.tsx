import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { AdminService, AdminStaff, AvailabilityResponse } from "@miagendaapp/shared";
import { ApiError, api, errorMessage } from "../lib/api";
import { formatMoney, formatTimeInZone } from "../lib/format";
import { Banner, btnPrimary, btnSecondary, inputClass, labelClass, Loading, Modal } from "./ui";

type Props = {
  /** Fecha preseleccionada (la que se está viendo en la agenda). */
  defaultDate: string;
  timezone: string;
  onClose: () => void;
  /** Recibe la fecha en la que quedó la cita para que la agenda la muestre. */
  onDone: (date: string) => void;
};

const MAX_SERVICES = 5;

function todayInZone(timezone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/**
 * Alta manual de citas desde el panel: cliente que llama o llega al local.
 * Reutiliza la disponibilidad real y permite agendar para dentro de unos minutos.
 */
export function NewAppointmentModal({ defaultDate, timezone, onClose, onDone }: Props) {
  const [services, setServices] = useState<AdminService[]>([]);
  const [staff, setStaff] = useState<AdminStaff[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadKey, setLoadKey] = useState(0);

  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [staffId, setStaffId] = useState("");
  const [date, setDate] = useState(() => {
    const today = todayInZone(timezone);
    return defaultDate < today ? today : defaultDate;
  });
  const [availability, setAvailability] = useState<AvailabilityResponse | null>(null);
  const [selectedStart, setSelectedStart] = useState("");
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotsKey, setSlotsKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([api.get<AdminService[]>("/admin/services"), api.get<AdminStaff[]>("/admin/staff")])
      .then(([nextServices, nextStaff]) => {
        if (!active) return;
        setServices(nextServices.filter((service) => service.active));
        const activeStaff = nextStaff.filter((member) => member.active);
        setStaff(activeStaff);
        if (activeStaff.length === 1) setStaffId(activeStaff[0]!.id);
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
  }, [loadKey]);

  /** Solo se ofrecen profesionales que pueden realizar todos los servicios elegidos. */
  const eligibleStaff = useMemo(() => {
    if (serviceIds.length === 0) return staff;
    return staff.filter((member) =>
      serviceIds.every((serviceId) => services.find((service) => service.id === serviceId)?.staffIds.includes(member.id)),
    );
  }, [serviceIds, services, staff]);

  useEffect(() => {
    if (staffId && !eligibleStaff.some((member) => member.id === staffId)) setStaffId("");
  }, [eligibleStaff, staffId]);

  useEffect(() => {
    if (serviceIds.length === 0 || !date) {
      setAvailability(null);
      setSelectedStart("");
      setLoadingSlots(false);
      return;
    }
    let active = true;
    setLoadingSlots(true);
    setSelectedStart("");
    const params = new URLSearchParams({ date, serviceIds: serviceIds.join(",") });
    if (staffId) params.set("staffId", staffId);
    api
      .get<AvailabilityResponse>(`/admin/appointments/availability?${params.toString()}`)
      .then((data) => {
        if (active) setAvailability(data);
      })
      .catch((caught) => {
        if (active) {
          setAvailability(null);
          setError(errorMessage(caught));
        }
      })
      .finally(() => {
        if (active) setLoadingSlots(false);
      });
    return () => {
      active = false;
    };
  }, [date, serviceIds, staffId, slotsKey]);

  const selectedSlot = availability?.slots.find((slot) => slot.startAt === selectedStart) ?? null;
  const assignedStaffId = staffId || selectedSlot?.staffIds[0] || "";
  const assignedStaffName = staff.find((member) => member.id === assignedStaffId)?.name ?? "";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedStart) {
      setError("Elige un horario disponible.");
      return;
    }
    if (!assignedStaffId) {
      setError("Elige quién va a atender la cita.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api.post("/admin/appointments", {
        clientName,
        clientPhone,
        clientEmail: clientEmail || null,
        notes: notes || null,
        serviceIds,
        staffId: assignedStaffId,
        startAt: selectedStart,
      });
      onDone(date);
    } catch (caught) {
      setError(errorMessage(caught));
      setSaving(false);
      if (caught instanceof ApiError && caught.status === 409) {
        setSelectedStart("");
        setSlotsKey((key) => key + 1);
      }
    }
  }

  return (
    <Modal title="Nueva cita" onClose={onClose}>
      {loading ? (
        <Loading />
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {error ? <Banner tone="error">{error}</Banner> : null}

          {error && services.length === 0 && staff.length === 0 ? (
            <button type="button" onClick={() => setLoadKey((key) => key + 1)} className={btnSecondary}>
              Reintentar
            </button>
          ) : null}

          {staff.length === 0 ? (
            <Banner tone="info">
              Antes de registrar citas, agrega a quién atiende en <strong>Equipo</strong>. Si trabajas solo, usa
              “Registrarme a mí mismo”.
            </Banner>
          ) : null}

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
                inputMode="tel"
                minLength={7}
                maxLength={30}
                className={inputClass}
                value={clientPhone}
                onChange={(event) => setClientPhone(event.target.value)}
                placeholder="55 1234 5678"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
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
          </div>

          <fieldset>
            <legend className={labelClass}>
              Servicios *
              <span className="ml-2 text-xs font-normal text-stone-400">
                {serviceIds.length}/{MAX_SERVICES}
              </span>
            </legend>
            {services.length === 0 ? (
              <p className="mt-2 text-sm text-stone-500">Primero crea al menos un servicio.</p>
            ) : (
              <>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {services.map((service) => {
                    const checked = serviceIds.includes(service.id);
                    const hasStaff = staff.some((member) => service.staffIds.includes(member.id));
                    const disabled = !hasStaff || (!checked && serviceIds.length >= MAX_SERVICES);
                    return (
                      <label
                        key={service.id}
                        className={`flex items-center gap-2 rounded-xl border border-stone-200 px-3 py-2 text-sm ${
                          disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={disabled}
                          title={
                            !hasStaff
                              ? "Agrega a un profesional activo que realice este servicio."
                              : undefined
                          }
                          onChange={(event) => {
                            setError(null);
                            setServiceIds(
                              event.target.checked
                                ? [...serviceIds, service.id]
                                : serviceIds.filter((id) => id !== service.id),
                            );
                          }}
                        />
                        <span className="min-w-0 flex-1 truncate">{service.name}</span>
                        <span className="text-xs text-stone-400">{formatMoney(service.priceCents)}</span>
                      </label>
                    );
                  })}
                </div>
                {services.some((service) => !staff.some((member) => service.staffIds.includes(member.id))) ? (
                  <p className="mt-2 text-xs text-stone-500">
                    Los servicios en gris no tienen un profesional activo que los realice.
                  </p>
                ) : null}
              </>
            )}
          </fieldset>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className={labelClass}>
              Quién atiende
              <select
                className={inputClass}
                value={staffId}
                onChange={(event) => {
                  setError(null);
                  setStaffId(event.target.value);
                }}
                disabled={eligibleStaff.length === 0}
              >
                <option value="">Cualquiera disponible</option>
                {eligibleStaff.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={labelClass}>
              Fecha
              <input
                type="date"
                required
                min={todayInZone(timezone)}
                className={inputClass}
                value={date}
                onChange={(event) => {
                  setError(null);
                  setDate(event.target.value);
                }}
              />
            </label>
          </div>

          <div>
            <p className={labelClass}>Horario *</p>
            {!date ? (
              <p className="mt-2 text-sm text-stone-500">Elige una fecha para ver horarios.</p>
            ) : serviceIds.length === 0 ? (
              <p className="mt-2 text-sm text-stone-500">Elige al menos un servicio para ver horarios.</p>
            ) : loadingSlots ? (
              <p className="mt-2 text-sm text-stone-500">Buscando horarios…</p>
            ) : availability && availability.slots.length > 0 ? (
              <>
                <div className="mt-2 flex flex-wrap gap-2">
                  {availability.slots.map((slot) => {
                    const active = selectedStart === slot.startAt;
                    return (
                      <button
                        key={slot.startAt}
                        type="button"
                        onClick={() => {
                          setError(null);
                          setSelectedStart(slot.startAt);
                        }}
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
                {assignedStaffName ? (
                  <p className="mt-2 text-xs text-stone-500">Atiende: {assignedStaffName}</p>
                ) : null}
              </>
            ) : (
              <p className="mt-2 text-sm text-stone-500">No hay horarios disponibles ese día.</p>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className={btnSecondary}>
              Cancelar
            </button>
            <button type="submit" disabled={saving || !selectedStart || !assignedStaffId} className={btnPrimary}>
              {saving ? "Guardando…" : "Registrar cita"}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
