import { useEffect, useMemo, useState } from "react";
import type { AdminReview } from "@miagendaapp/shared";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { formatDateTime } from "../lib/format";
import { Stars } from "../components/Stars";
import { Banner, EmptyState, Loading, PageHeader } from "./ui";

type Filter = "all" | "pending" | "published";

export function ReviewsPage() {
  const { user } = useAuth();
  const canEdit = user?.role === "OWNER";
  const [reviews, setReviews] = useState<AdminReview[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  async function load() {
    try {
      setReviews(await api.get<AdminReview[]>("/admin/reviews"));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const summary = useMemo(() => {
    const approved = reviews.filter((review) => review.approved);
    const average = approved.length
      ? Math.round((approved.reduce((total, review) => total + review.rating, 0) / approved.length) * 10) / 10
      : null;
    return {
      average,
      published: approved.length,
      pending: reviews.length - approved.length,
    };
  }, [reviews]);

  const visible = reviews.filter((review) =>
    filter === "all" ? true : filter === "pending" ? !review.approved : review.approved,
  );

  async function setApproved(id: string, approved: boolean) {
    setBusyId(id);
    setError(null);
    try {
      await api.patch(`/admin/reviews/${id}`, { approved });
      setReviews((current) => current.map((review) => (review.id === id ? { ...review, approved } : review)));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusyId(null);
    }
  }

  async function remove(id: string) {
    setBusyId(id);
    setError(null);
    try {
      await api.delete(`/admin/reviews/${id}`);
      setReviews((current) => current.filter((review) => review.id !== id));
      setConfirmDelete(null);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusyId(null);
    }
  }

  if (loading) return <Loading />;

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Reseñas"
        description="Aprueba las reseñas que quieres mostrar en tu página pública. Las nuevas quedan pendientes por defecto."
      />

      {error ? (
        <div className="mt-4">
          <Banner tone="error">{error}</Banner>
        </div>
      ) : null}

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-sm font-semibold text-stone-500">Calificación promedio</p>
          <div className="mt-1 flex items-center gap-2">
            <span className="text-3xl font-semibold tabular-nums">{summary.average ?? "—"}</span>
            {summary.average !== null ? <Stars value={summary.average} size={18} /> : null}
          </div>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-sm font-semibold text-stone-500">Publicadas</p>
          <p className="mt-1 text-3xl font-semibold tabular-nums">{summary.published}</p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-sm font-semibold text-stone-500">Por revisar</p>
          <p className="mt-1 text-3xl font-semibold tabular-nums">{summary.pending}</p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {(
          [
            ["all", `Todas (${reviews.length})`],
            ["pending", `Por revisar (${summary.pending})`],
            ["published", `Publicadas (${summary.published})`],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setFilter(value)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
              filter === value ? "bg-brand-700 text-white" : "bg-white text-stone-600 ring-1 ring-stone-200"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-4 space-y-3">
        {visible.length === 0 ? (
          <EmptyState
            title="Sin reseñas aquí"
            text="Cuando tus clientes califiquen una cita completada, aparecerán en esta sección."
          />
        ) : (
          visible.map((review) => (
            <article key={review.id} className="rounded-2xl border border-stone-200 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Stars value={review.rating} size={17} />
                    <span className="text-sm font-semibold text-stone-600">{review.rating}.0</span>
                  </div>
                  <p className="mt-1.5 font-semibold">{review.clientName}</p>
                  <p className="text-xs text-stone-500">
                    {review.services.join(", ")} · {review.staffName} · {formatDateTime(review.appointmentStartAt)}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide ${
                    review.approved ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {review.approved ? "Publicada" : "Pendiente"}
                </span>
              </div>

              {review.comment ? (
                <p className="mt-3 text-sm leading-relaxed text-stone-700">“{review.comment}”</p>
              ) : (
                <p className="mt-3 text-sm italic text-stone-400">Sin comentario.</p>
              )}

              {canEdit ? (
                <div className="mt-4 flex flex-wrap gap-2">
                  {review.approved ? (
                    <button
                      type="button"
                      disabled={busyId === review.id}
                      onClick={() => setApproved(review.id, false)}
                      className="rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-semibold text-stone-600 hover:bg-stone-50 disabled:opacity-60"
                    >
                      Ocultar
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === review.id}
                      onClick={() => setApproved(review.id, true)}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      Publicar
                    </button>
                  )}
                  {confirmDelete === review.id ? (
                    <>
                      <button
                        type="button"
                        disabled={busyId === review.id}
                        onClick={() => remove(review.id)}
                        className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
                      >
                        Confirmar borrado
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(null)}
                        className="rounded-lg px-3 py-1.5 text-xs font-semibold text-stone-500"
                      >
                        Cancelar
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(review.id)}
                      className="rounded-lg px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                    >
                      Eliminar
                    </button>
                  )}
                </div>
              ) : null}
            </article>
          ))
        )}
      </div>
    </div>
  );
}
