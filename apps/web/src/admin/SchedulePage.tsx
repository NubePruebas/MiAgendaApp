import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import type { AdminStaff, BusinessHourView, ScheduleRuleView, TimeOffView } from "@miagendaapp/shared";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { formatDateTime, minutesToTime, timeToMinutes, WEEKDAYS } from "../lib/format";
import {
  Banner,
  btnPrimary,
  btnSecondary,
  EmptyState,
  inputClass,
  labelClass,
  Loading,
  PageHeader,
} from "./ui";

type Block = {
  key: string;
  weekday: number;
  start: string;
  end: string;
  hasBreak: boolean;
  breakStart: string;
  breakEnd: string;
};

function toBlocks(rules: ScheduleRuleView[]): Block[] {
  return [...rules]
    .sort((a, b) => a.weekday - b.weekday || a.startMinute - b.startMinute)
    .map((rule) => ({
      key: crypto.randomUUID(),
      weekday: rule.weekday,
      start: minutesToTime(rule.startMinute),
      end: minutesToTime(rule.endMinute),
      hasBreak: rule.breakStartMinute !== null && rule.breakEndMinute !== null,
      breakStart: minutesToTime(rule.breakStartMinute ?? 0),
      breakEnd: minutesToTime(rule.breakEndMinute ?? 0),
    }));
}

function toLocalInput(iso: string): string {
  const date = new Date(iso);
  const pad = (value: number) => value.toString().padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function defaultTimeOffRange(): { start: string; end: string } {
  const start = new Date();
  start.setDate(start.getDate() + 1);
  start.setHours(9, 0, 0, 0);
  const end = new Date(start);
  end.setHours(18, 0, 0, 0);
  return { start: toLocalInput(start.toISOString()), end: toLocalInput(end.toISOString()) };
}

function emptyBusinessHours(): BusinessHourView[] {
  return WEEKDAYS.map((day) => ({
    weekday: day.value,
    openMinute: 9 * 60,
    closeMinute: 20 * 60,
    active: false,
  }));
}

export function SchedulePage() {
  const { user } = useAuth();
  const canEdit = user?.role === "OWNER";
  const [searchParams] = useSearchParams();
  const requestedStaff = searchParams.get("staff");

  const [staff, setStaff] = useState<AdminStaff[]>([]);
  const [businessHours, setBusinessHours] = useState<BusinessHourView[]>(emptyBusinessHours());
  const [selectedId, setSelectedId] = useState<string>("");
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [timeOffs, setTimeOffs] = useState<TimeOffView[]>([]);
  const [loading, setLoading] = useState(true);
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [hoursSaving, setHoursSaving] = useState(false);

  const [timeOffForm, setTimeOffForm] = useState(defaultTimeOffRange());
  const [timeOffReason, setTimeOffReason] = useState("");

  useEffect(() => {
    async function loadStaff() {
      try {
        const [members, hours] = await Promise.all([
          api.get<AdminStaff[]>("/admin/staff"),
          api.get<BusinessHourView[]>("/admin/business-hours"),
        ]);
        setStaff(members);
        setBusinessHours(hours);
        const matched = members.find((member) => member.id === requestedStaff);
        setSelectedId(matched?.id ?? members[0]?.id ?? "");
      } catch (caught) {
        setError(errorMessage(caught));
      } finally {
        setLoading(false);
      }
    }
    void loadStaff();
  }, [requestedStaff]);

  useEffect(() => {
    if (!selectedId) {
      setBlocks([]);
      setTimeOffs([]);
      return;
    }

    async function loadSchedule() {
      setScheduleLoading(true);
      try {
        const [rules, entries] = await Promise.all([
          api.get<ScheduleRuleView[]>(`/admin/staff/${selectedId}/schedule`),
          api.get<TimeOffView[]>(`/admin/staff/${selectedId}/time-off`),
        ]);
        setBlocks(toBlocks(rules));
        setTimeOffs(entries);
        setError(null);
      } catch (caught) {
        setError(errorMessage(caught));
      } finally {
        setScheduleLoading(false);
      }
    }
    void loadSchedule();
  }, [selectedId]);

  function addBlock(weekday: number) {
    setBlocks((current) => [
      ...current,
      {
        key: crypto.randomUUID(),
        weekday,
        start: "09:00",
        end: "18:00",
        hasBreak: false,
        breakStart: "14:00",
        breakEnd: "15:00",
      },
    ]);
    setNotice(null);
  }

  function updateBlock(key: string, patch: Partial<Block>) {
    setBlocks((current) => current.map((block) => (block.key === key ? { ...block, ...patch } : block)));
  }

  function removeBlock(key: string) {
    setBlocks((current) => current.filter((block) => block.key !== key));
  }

  function updateBusinessHour(weekday: number, patch: Partial<BusinessHourView>) {
    setBusinessHours((current) =>
      current.map((hour) => (hour.weekday === weekday ? { ...hour, ...patch } : hour)),
    );
  }

  async function saveBusinessHours() {
    setError(null);
    setNotice(null);

    for (const hour of businessHours) {
      if (hour.active && hour.closeMinute <= hour.openMinute) {
        setError(`El cierre del ${WEEKDAYS.find((day) => day.value === hour.weekday)?.label ?? "día"} debe ser después de la apertura.`);
        return;
      }
    }

    setHoursSaving(true);
    try {
      const saved = await api.put<BusinessHourView[]>("/admin/business-hours", businessHours);
      setBusinessHours(saved);
      setNotice("Horario del negocio guardado.");
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setHoursSaving(false);
    }
  }

  async function saveSchedule() {
    setError(null);
    setNotice(null);

    for (const block of blocks) {
      const start = timeToMinutes(block.start);
      const end = timeToMinutes(block.end);
      const dayHours = businessHours.find((hour) => hour.weekday === block.weekday && hour.active);
      if (!dayHours) {
        setError(`El negocio está cerrado el ${WEEKDAYS.find((day) => day.value === block.weekday)?.label.toLowerCase() ?? "día"}.`);
        return;
      }
      if (start < dayHours.openMinute || end > dayHours.closeMinute) {
        setError(
          `El turno del ${WEEKDAYS.find((day) => day.value === block.weekday)?.label.toLowerCase() ?? "día"} debe estar dentro del horario del negocio (${minutesToTime(dayHours.openMinute)}–${minutesToTime(dayHours.closeMinute)}).`,
        );
        return;
      }
      if (end <= start) {
        setError(`El horario del ${WEEKDAYS.find((day) => day.value === block.weekday)?.label ?? "día"} termina antes de empezar.`);
        return;
      }
      if (block.hasBreak) {
        const breakStart = timeToMinutes(block.breakStart);
        const breakEnd = timeToMinutes(block.breakEnd);
        if (breakEnd <= breakStart || breakStart < start || breakEnd > end) {
          setError("El descanso debe estar dentro del horario y terminar después de empezar.");
          return;
        }
      }
    }

    setSaving(true);
    try {
      const saved = await api.put<ScheduleRuleView[]>(
        `/admin/staff/${selectedId}/schedule`,
        blocks.map((block) => ({
          weekday: block.weekday,
          startMinute: timeToMinutes(block.start),
          endMinute: timeToMinutes(block.end),
          breakStartMinute: block.hasBreak ? timeToMinutes(block.breakStart) : null,
          breakEndMinute: block.hasBreak ? timeToMinutes(block.breakEnd) : null,
        })),
      );
      setBlocks(toBlocks(saved));
      setNotice("Horario guardado.");
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  async function addTimeOff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const entry = await api.post<TimeOffView>(`/admin/staff/${selectedId}/time-off`, {
        startAt: new Date(timeOffForm.start).toISOString(),
        endAt: new Date(timeOffForm.end).toISOString(),
        reason: timeOffReason || null,
      });
      setTimeOffs((current) => [entry, ...current]);
      setTimeOffReason("");
      setNotice("Ausencia agregada.");
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  async function removeTimeOff(entry: TimeOffView) {
    if (!window.confirm("¿Eliminar esta ausencia?")) return;
    try {
      await api.delete(`/admin/staff/${selectedId}/time-off/${entry.id}`);
      setTimeOffs((current) => current.filter((item) => item.id !== entry.id));
      setNotice("Ausencia eliminada.");
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  if (loading) return <Loading />;

  if (staff.length === 0) {
    return (
      <div className="mx-auto max-w-6xl">
        <PageHeader title="Horarios" description="Define los días y horas en que trabaja cada profesional." />
        <div className="mt-8">
          <EmptyState title="Primero registra a quien atiende" text="Los horarios se configuran por persona. Si trabajas solo, regístrate a ti mismo en Equipo." />
          <div className="mt-4 text-center">
            <Link to="/admin/equipo" className={btnPrimary}>
              Ir a Equipo
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Horarios"
        description="Define los días y horas de atención, los descansos y las ausencias de cada profesional."
      />

      {!canEdit ? (
        <div className="mt-6">
          <Banner>Estás viendo la información en modo solo lectura. Solo el dueño puede editarla.</Banner>
        </div>
      ) : null}
      {error ? (
        <div className="mt-4">
          <Banner tone="error">{error}</Banner>
        </div>
      ) : null}
      {notice ? (
        <div className="mt-4">
          <Banner tone="success">{notice}</Banner>
        </div>
      ) : null}

      <section className="mt-6 rounded-2xl border border-stone-200 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold">Horario del negocio</h2>
            <p className="mt-1 text-sm text-stone-500">
              Define cuándo abre y cierra. Los turnos de cada profesional deben quedar dentro de este horario.
            </p>
          </div>
          {canEdit ? (
            <button type="button" className={btnSecondary} onClick={() => void saveBusinessHours()} disabled={hoursSaving}>
              {hoursSaving ? "Guardando…" : "Guardar horario del negocio"}
            </button>
          ) : null}
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {WEEKDAYS.map((day) => {
            const hour =
              businessHours.find((entry) => entry.weekday === day.value) ?? {
                weekday: day.value,
                openMinute: 9 * 60,
                closeMinute: 20 * 60,
                active: false,
              };

            return (
              <div
                key={day.value}
                className={`rounded-xl border border-stone-100 p-3 ${hour.active ? "bg-stone-50/60" : "bg-white opacity-70"}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-sm font-semibold">
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={hour.active}
                      onChange={(event) => updateBusinessHour(day.value, { active: event.target.checked })}
                    />
                    {day.label}
                  </label>
                  <span className={`text-xs font-medium ${hour.active ? "text-emerald-700" : "text-stone-400"}`}>
                    {hour.active ? "Abierto" : "Cerrado"}
                  </span>
                </div>

                {hour.active ? (
                  <div className="mt-2 flex items-center gap-2">
                    <label className="flex-1 text-xs font-medium text-stone-500">
                      Abre
                      <input
                        type="time"
                        step={900}
                        disabled={!canEdit}
                        className={`${inputClass} mt-1`}
                        value={minutesToTime(hour.openMinute)}
                        onChange={(event) =>
                          updateBusinessHour(day.value, { openMinute: timeToMinutes(event.target.value) })
                        }
                      />
                    </label>
                    <label className="flex-1 text-xs font-medium text-stone-500">
                      Cierra
                      <input
                        type="time"
                        step={900}
                        disabled={!canEdit}
                        className={`${inputClass} mt-1`}
                        value={minutesToTime(hour.closeMinute)}
                        onChange={(event) =>
                          updateBusinessHour(day.value, { closeMinute: timeToMinutes(event.target.value) })
                        }
                      />
                    </label>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      <div className="mt-6 flex flex-wrap gap-2">
        {staff.map((member) => (
          <button
            key={member.id}
            type="button"
            onClick={() => {
              setSelectedId(member.id);
              setNotice(null);
            }}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${
              member.id === selectedId
                ? "bg-brand-700 text-white"
                : "border border-stone-300 bg-white text-stone-700 hover:border-stone-400"
            }`}
          >
            {member.name}
          </button>
        ))}
      </div>

      {scheduleLoading ? (
        <Loading />
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
          <section className="rounded-2xl border border-stone-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Semana</h2>
              {canEdit ? (
                <button type="button" className={btnPrimary} onClick={() => void saveSchedule()} disabled={saving}>
                  {saving ? "Guardando…" : "Guardar horario"}
                </button>
              ) : null}
            </div>

            <div className="mt-4 space-y-3">
              {WEEKDAYS.map((day) => {
                const dayBlocks = blocks.filter((block) => block.weekday === day.value);
                const dayHours = businessHours.find((hour) => hour.weekday === day.value && hour.active);
                return (
                  <div key={day.value} className="rounded-xl border border-stone-100 bg-stone-50/60 p-3">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold">
                        {day.label}
                        {!dayHours ? <span className="ml-2 text-xs font-normal text-stone-400">Negocio cerrado</span> : null}
                      </p>
                      {canEdit && dayHours ? (
                        <button
                          type="button"
                          className="text-xs font-semibold text-brand-700 hover:underline"
                          onClick={() => addBlock(day.value)}
                        >
                          + Agregar horario
                        </button>
                      ) : null}
                    </div>

                    {dayBlocks.length === 0 ? (
                      <p className="mt-1 text-xs text-stone-400">Sin atención</p>
                    ) : (
                      <div className="mt-2 space-y-2">
                        {dayBlocks.map((block) => (
                          <div key={block.key} className="rounded-lg border border-stone-200 bg-white p-2.5">
                            <div className="flex flex-wrap items-end gap-2">
                              <label className="text-xs font-medium text-stone-500">
                                Inicio
                                <input
                                  type="time"
                                  step={900}
                                  disabled={!canEdit}
                                  className={`${inputClass} mt-1`}
                                  value={block.start}
                                  onChange={(event) => updateBlock(block.key, { start: event.target.value })}
                                />
                              </label>
                              <label className="text-xs font-medium text-stone-500">
                                Fin
                                <input
                                  type="time"
                                  step={900}
                                  disabled={!canEdit}
                                  className={`${inputClass} mt-1`}
                                  value={block.end}
                                  onChange={(event) => updateBlock(block.key, { end: event.target.value })}
                                />
                              </label>
                              <label className="flex items-center gap-1.5 pb-3 text-xs font-medium text-stone-600">
                                <input
                                  type="checkbox"
                                  disabled={!canEdit}
                                  checked={block.hasBreak}
                                  onChange={(event) => updateBlock(block.key, { hasBreak: event.target.checked })}
                                />
                                Descanso
                              </label>
                              {canEdit ? (
                                <button
                                  type="button"
                                  className="mb-0.5 ml-auto rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                                  onClick={() => removeBlock(block.key)}
                                >
                                  Quitar
                                </button>
                              ) : null}
                            </div>

                            {block.hasBreak ? (
                              <div className="mt-2 flex flex-wrap gap-2">
                                <label className="text-xs font-medium text-stone-500">
                                  Descanso desde
                                  <input
                                    type="time"
                                    step={900}
                                    disabled={!canEdit}
                                    className={`${inputClass} mt-1`}
                                    value={block.breakStart}
                                    onChange={(event) => updateBlock(block.key, { breakStart: event.target.value })}
                                  />
                                </label>
                                <label className="text-xs font-medium text-stone-500">
                                  hasta
                                  <input
                                    type="time"
                                    step={900}
                                    disabled={!canEdit}
                                    className={`${inputClass} mt-1`}
                                    value={block.breakEnd}
                                    onChange={(event) => updateBlock(block.key, { breakEnd: event.target.value })}
                                  />
                                </label>
                              </div>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          <section className="h-fit space-y-4">
            <div className="rounded-2xl border border-stone-200 bg-white p-5">
              <h2 className="font-semibold">Ausencias y vacaciones</h2>
              <p className="mt-1 text-sm text-stone-500">Bloquea fechas en las que esta persona no atenderá.</p>

              <ul className="mt-3 space-y-2">
                {timeOffs.length === 0 ? <li className="text-sm text-stone-400">Sin ausencias programadas.</li> : null}
                {timeOffs.map((entry) => (
                  <li key={entry.id} className="rounded-xl border border-stone-100 bg-stone-50/60 px-3 py-2 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-medium">
                          {formatDateTime(entry.startAt)} → {formatDateTime(entry.endAt)}
                        </p>
                        {entry.reason ? <p className="text-xs text-stone-500">{entry.reason}</p> : null}
                      </div>
                      {canEdit ? (
                        <button
                          type="button"
                          className="rounded-lg px-1.5 py-0.5 text-xs font-semibold text-rose-600 hover:bg-white"
                          onClick={() => void removeTimeOff(entry)}
                        >
                          Quitar
                        </button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            {canEdit ? (
              <form onSubmit={addTimeOff} className="rounded-2xl border border-stone-200 bg-white p-5">
                <h3 className="text-sm font-semibold text-stone-700">Nueva ausencia</h3>
                <label className={labelClass}>
                  Desde
                  <input
                    type="datetime-local"
                    required
                    className={inputClass}
                    value={timeOffForm.start}
                    onChange={(event) => setTimeOffForm({ ...timeOffForm, start: event.target.value })}
                  />
                </label>
                <label className={labelClass}>
                  Hasta
                  <input
                    type="datetime-local"
                    required
                    className={inputClass}
                    value={timeOffForm.end}
                    onChange={(event) => setTimeOffForm({ ...timeOffForm, end: event.target.value })}
                  />
                </label>
                <label className={labelClass}>
                  Motivo <span className="font-normal text-stone-400">(opcional)</span>
                  <input
                    maxLength={200}
                    className={inputClass}
                    value={timeOffReason}
                    onChange={(event) => setTimeOffReason(event.target.value)}
                    placeholder="Vacaciones, capacitación…"
                  />
                </label>
                <button type="submit" className={`${btnSecondary} mt-4 w-full`}>
                  Agregar ausencia
                </button>
              </form>
            ) : null}
          </section>
        </div>
      )}
    </div>
  );
}
