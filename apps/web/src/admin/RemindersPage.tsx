import { useEffect, useState } from "react";
import type { AdminReminder, RemindersResponse } from "@miagendaapp/shared";
import { api, errorMessage } from "../lib/api";
import { formatDateInZone, formatTimeInZone } from "../lib/format";
import { Banner, EmptyState, Loading, Modal, PageHeader, btnPrimary, btnSecondary } from "./ui";

const STATUS_LABEL: Record<AdminReminder["status"], string> = {
  PENDING: "Pendiente",
  SENT: "Enviado",
  FAILED: "Falló",
  SKIPPED: "Omitido",
};

const STATUS_STYLE: Record<AdminReminder["status"], string> = {
  PENDING: "bg-amber-50 text-amber-800",
  SENT: "bg-emerald-50 text-emerald-800",
  FAILED: "bg-rose-50 text-rose-700",
  SKIPPED: "bg-stone-100 text-stone-500",
};

type Filter = "PENDING" | "ALL";

export function RemindersPage() {
  const [data, setData] = useState<RemindersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("PENDING");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [preview, setPreview] = useState<AdminReminder | null>(null);

  async function load() {
    try {
      setData(await api.get<RemindersResponse>("/admin/reminders"));
      setError(null);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function markSent(reminder: AdminReminder) {
    setBusyId(reminder.id);
    setError(null);
    setNotice(null);
    try {
      await api.post(`/admin/reminders/${reminder.id}/mark-sent`);
      setNotice(`Recordatorio de ${reminder.clientName} marcado como enviado.`);
      await load();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusyId(null);
    }
  }

  async function sendNow(reminder: AdminReminder) {
    setBusyId(reminder.id);
    setError(null);
    setNotice(null);
    try {
      await api.post(`/admin/reminders/${reminder.id}/send`);
      setNotice(`Recordatorio enviado a ${reminder.clientName}.`);
      await load();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusyId(null);
    }
  }

  if (loading) return <Loading />;

  const reminders = (data?.reminders ?? []).filter((item) => filter === "ALL" || item.status === "PENDING");
  const summary = data?.summary ?? { pending: 0, sent: 0, skipped: 0, failed: 0 };

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Recordatorios"
        description="Avisamos a tus clientes antes de su cita. Revisa aquí los que están por enviarse y los que ya se enviaron."
      />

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

      {data && !data.whatsappConfigured ? (
        <div className="mt-4">
          <Banner tone="info">
            El envío automático por WhatsApp no está conectado. Abre cada recordatorio, envía el mensaje con el botón
            de WhatsApp y márcalo como enviado.
          </Banner>
        </div>
      ) : null}

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Pendientes", value: summary.pending },
          { label: "Enviados", value: summary.sent },
          { label: "Omitidos", value: summary.skipped },
          { label: "Con error", value: summary.failed },
        ].map((card) => (
          <div key={card.label} className="rounded-2xl border border-stone-200 bg-white p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-stone-400">{card.label}</p>
            <p className="mt-1 text-xl font-semibold tracking-tight">{card.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setFilter("PENDING")}
          className={filter === "PENDING" ? btnPrimary : btnSecondary}
        >
          Pendientes
        </button>
        <button
          type="button"
          onClick={() => setFilter("ALL")}
          className={filter === "ALL" ? btnPrimary : btnSecondary}
        >
          Todos
        </button>
      </div>

      <div className="mt-4">
        {reminders.length === 0 ? (
          <EmptyState
            title={filter === "PENDING" ? "No hay recordatorios pendientes" : "Aún no hay recordatorios"}
            text="Los recordatorios aparecen solos para las citas confirmadas, según la anticipación configurada en Ajustes."
          />
        ) : (
          <ul className="space-y-3">
            {reminders.map((reminder) => (
              <li key={reminder.id} className="rounded-2xl border border-stone-200 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">{reminder.clientName}</p>
                    <p className="text-sm text-stone-500">
                      {formatDateInZone(reminder.startAt, reminder.timezone)} ·{" "}
                      {formatTimeInZone(reminder.startAt, reminder.timezone)}
                    </p>
                    <p className="mt-1 text-sm text-stone-600">
                      {reminder.services.join(", ") || "Servicio"} · {reminder.staffName}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_STYLE[reminder.status]}`}
                  >
                    {STATUS_LABEL[reminder.status]}
                  </span>
                </div>

                {reminder.error ? <p className="mt-2 text-xs text-rose-600">{reminder.error}</p> : null}

                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3">
                  <button type="button" onClick={() => setPreview(reminder)} className={btnSecondary}>
                    Ver mensaje
                  </button>
                  {reminder.status === "PENDING" || reminder.status === "FAILED" ? (
                    <>
                      {reminder.whatsappUrl ? (
                        <a
                          href={reminder.whatsappUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center justify-center rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
                        >
                          Enviar por WhatsApp
                        </a>
                      ) : null}
                      <button
                        type="button"
                        disabled={busyId === reminder.id}
                        onClick={() => void markSent(reminder)}
                        className={btnSecondary}
                      >
                        Marcar enviado
                      </button>
                      {data?.whatsappConfigured ? (
                        <button
                          type="button"
                          disabled={busyId === reminder.id}
                          onClick={() => void sendNow(reminder)}
                          className={btnPrimary}
                        >
                          Enviar automático
                        </button>
                      ) : null}
                    </>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {preview ? (
        <Modal title={`Recordatorio para ${preview.clientName}`} onClose={() => setPreview(null)}>
          <p className="whitespace-pre-wrap rounded-xl bg-stone-50 p-4 text-sm text-stone-700">{preview.message}</p>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            {preview.whatsappUrl ? (
              <a href={preview.whatsappUrl} target="_blank" rel="noreferrer" className={btnPrimary}>
                Abrir WhatsApp
              </a>
            ) : null}
            <button type="button" onClick={() => setPreview(null)} className={btnSecondary}>
              Cerrar
            </button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
