import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router";
import type {
  SuperAdminBusiness,
  SuperAdminBusinessesResponse,
  SuperAdminSummary,
} from "@miagendaapp/shared";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { formatDateTime } from "../lib/format";
import { Banner, Loading, Modal, btnSecondary } from "../admin/ui";

type StatusFilter = "ALL" | "ACTIVE" | "SUSPENDED";

const PLAN_LABEL = { FREE: "Gratis", PRO: "Pro" } as const;
const STATUS_LABEL = { ACTIVE: "Activo", SUSPENDED: "Suspendido" } as const;

function summarize(businesses: SuperAdminBusiness[]): SuperAdminSummary {
  return {
    total: businesses.length,
    active: businesses.filter((business) => business.status === "ACTIVE").length,
    suspended: businesses.filter((business) => business.status === "SUSPENDED").length,
    pro: businesses.filter((business) => business.plan === "PRO").length,
  };
}

export function SuperAdminPage() {
  const { user, loading: authLoading, logout } = useAuth();
  const navigate = useNavigate();

  const [data, setData] = useState<SuperAdminBusinessesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingSuspend, setPendingSuspend] = useState<SuperAdminBusiness | null>(null);

  useEffect(() => {
    if (authLoading || user?.role !== "SUPER_ADMIN") return;
    async function load() {
      try {
        setData(await api.get<SuperAdminBusinessesResponse>("/super-admin/businesses"));
      } catch (caught) {
        setError(errorMessage(caught));
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [authLoading, user?.role]);

  const visible = useMemo(() => {
    if (!data) return [];
    const needle = query.trim().toLowerCase();
    return data.businesses.filter((business) => {
      if (statusFilter !== "ALL" && business.status !== statusFilter) return false;
      if (!needle) return true;
      return (
        business.name.toLowerCase().includes(needle) ||
        business.slug.toLowerCase().includes(needle) ||
        business.owner?.name.toLowerCase().includes(needle) ||
        business.owner?.email.toLowerCase().includes(needle)
      );
    });
  }, [data, query, statusFilter]);

  if (authLoading) {
    return <div className="grid min-h-dvh place-items-center text-sm text-stone-500">Cargando…</div>;
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== "SUPER_ADMIN") return <Navigate to="/admin" replace />;

  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  async function updateBusiness(
    business: SuperAdminBusiness,
    payload: { status?: "ACTIVE" | "SUSPENDED"; plan?: "FREE" | "PRO" },
  ) {
    setBusyId(business.id);
    setError(null);
    try {
      const updated = await api.patch<SuperAdminBusiness>(`/super-admin/businesses/${business.id}`, payload);
      setData((current) => {
        if (!current) return current;
        const businesses = current.businesses.map((item) => (item.id === updated.id ? updated : item));
        return { summary: summarize(businesses), businesses };
      });
      setPendingSuspend(null);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return (
      <main className="grid min-h-dvh place-items-center">
        <Loading />
      </main>
    );
  }

  return (
    <div className="min-h-dvh bg-stone-50">
      <header className="border-b border-stone-200 bg-stone-900 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-brand-300">MiAgendaApp</p>
            <h1 className="text-lg font-semibold tracking-tight">Panel de plataforma</h1>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-stone-300 sm:block">{user.email}</span>
            <Link
              to="/"
              className="rounded-xl border border-stone-600 px-3 py-2 text-sm font-semibold text-stone-200 hover:bg-stone-800"
            >
              Ver sitio
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-xl bg-white px-3 py-2 text-sm font-semibold text-stone-900 hover:bg-stone-100"
            >
              Cerrar sesión
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Negocios</h2>
          <p className="mt-1 text-sm text-stone-600">
            Activa o suspende negocios y asigna su plan. Suspender bloquea la página pública y el panel del negocio.
          </p>
        </div>

        {error ? (
          <div className="mt-4">
            <Banner tone="error">{error}</Banner>
          </div>
        ) : null}

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(
            [
              ["Total de negocios", data?.summary.total ?? 0, "bg-white text-stone-900"],
              ["Activos", data?.summary.active ?? 0, "bg-emerald-50 text-emerald-900"],
              ["Suspendidos", data?.summary.suspended ?? 0, "bg-rose-50 text-rose-900"],
              ["Plan Pro", data?.summary.pro ?? 0, "bg-brand-50 text-brand-900"],
            ] as const
          ).map(([label, value, styles]) => (
            <div key={label} className={`rounded-2xl border border-stone-200 p-5 ${styles}`}>
              <p className="text-sm font-semibold opacity-70">{label}</p>
              <p className="mt-1 text-3xl font-semibold tabular-nums">{value}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar por negocio, slug o dueño…"
            className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-stone-500 focus:ring-2 focus:ring-stone-200 sm:w-80"
          />
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["ALL", `Todos (${data?.summary.total ?? 0})`],
                ["ACTIVE", `Activos (${data?.summary.active ?? 0})`],
                ["SUSPENDED", `Suspendidos (${data?.summary.suspended ?? 0})`],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setStatusFilter(value)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                  statusFilter === value
                    ? "bg-stone-900 text-white"
                    : "bg-white text-stone-600 ring-1 ring-stone-200 hover:bg-stone-50"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 space-y-3">
          {visible.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-12 text-center">
              <p className="font-semibold text-stone-700">No hay negocios con ese filtro</p>
              <p className="mt-1 text-sm text-stone-500">Prueba con otro término de búsqueda.</p>
            </div>
          ) : (
            visible.map((business) => (
              <article key={business.id} className="rounded-2xl border border-stone-200 bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-semibold tracking-tight">{business.name}</h3>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                          business.status === "ACTIVE"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {STATUS_LABEL[business.status]}
                      </span>
                      <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-stone-600">
                        {PLAN_LABEL[business.plan]}
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono text-xs text-stone-500">/b/{business.slug}</p>
                    <dl className="mt-3 grid gap-x-8 gap-y-1 text-sm sm:grid-cols-2">
                      <div className="flex gap-2">
                        <dt className="text-stone-500">Dueño:</dt>
                        <dd className="font-medium">
                          {business.owner ? business.owner.name : "Sin dueño"}
                          {business.owner ? (
                            <span className="block text-xs font-normal text-stone-500">{business.owner.email}</span>
                          ) : null}
                        </dd>
                      </div>
                      <div className="flex gap-2">
                        <dt className="text-stone-500">Contacto:</dt>
                        <dd className="font-medium">
                          {business.contactPhone ?? business.contactEmail ?? "Sin datos"}
                          {business.contactPhone && business.contactEmail ? (
                            <span className="block text-xs font-normal text-stone-500">{business.contactEmail}</span>
                          ) : null}
                        </dd>
                      </div>
                      <div className="flex gap-2">
                        <dt className="text-stone-500">Alta:</dt>
                        <dd>{formatDateTime(business.createdAt)}</dd>
                      </div>
                    </dl>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="text-xs font-semibold text-stone-500">
                      Plan
                      <select
                        value={business.plan}
                        disabled={busyId === business.id}
                        onChange={(event) =>
                          void updateBusiness(business, { plan: event.target.value as "FREE" | "PRO" })
                        }
                        className="ml-2 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm font-medium text-stone-800 disabled:opacity-50"
                      >
                        <option value="FREE">Gratis</option>
                        <option value="PRO">Pro</option>
                      </select>
                    </label>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-stone-50 p-3 text-center">
                  <div>
                    <p className="text-lg font-semibold tabular-nums">{business.counts.staff}</p>
                    <p className="text-xs text-stone-500">Profesionales</p>
                  </div>
                  <div>
                    <p className="text-lg font-semibold tabular-nums">{business.counts.services}</p>
                    <p className="text-xs text-stone-500">Servicios</p>
                  </div>
                  <div>
                    <p className="text-lg font-semibold tabular-nums">{business.counts.appointments}</p>
                    <p className="text-xs text-stone-500">Citas</p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {business.status === "ACTIVE" ? (
                    <>
                      <a
                        href={`/b/${business.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-semibold text-stone-600 hover:bg-stone-50"
                      >
                        Abrir página pública ↗
                      </a>
                      <button
                        type="button"
                        disabled={busyId === business.id}
                        onClick={() => setPendingSuspend(business)}
                        className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                      >
                        Suspender
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === business.id}
                      onClick={() => void updateBusiness(business, { status: "ACTIVE" })}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {busyId === business.id ? "Activando…" : "Reactivar negocio"}
                    </button>
                  )}
                </div>
              </article>
            ))
          )}
        </div>
      </main>

      {pendingSuspend ? (
        <Modal title="Suspender negocio" onClose={() => setPendingSuspend(null)}>
          <p className="text-sm text-stone-600">
            ¿Suspender <strong>{pendingSuspend.name}</strong>? Su página pública dejará de recibir reservas y su
            equipo no podrá entrar al panel hasta que lo reactives.
          </p>
          <div className="mt-5 flex gap-2">
            <button type="button" onClick={() => setPendingSuspend(null)} className={`${btnSecondary} flex-1`}>
              Cancelar
            </button>
            <button
              type="button"
              disabled={busyId === pendingSuspend.id}
              onClick={() => void updateBusiness(pendingSuspend, { status: "SUSPENDED" })}
              className="flex-1 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {busyId === pendingSuspend.id ? "Suspendiendo…" : "Sí, suspender"}
            </button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
