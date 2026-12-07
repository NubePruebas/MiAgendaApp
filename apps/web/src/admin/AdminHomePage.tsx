import { useEffect, useState } from "react";
import { Link } from "react-router";
import type { AdminBusiness, AdminCategory, AdminService, AdminStaff } from "@miagendaapp/shared";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Banner, Loading } from "./ui";

type Counts = { categories: number; services: number; staff: number; profileDone: boolean };

export function AdminHomePage() {
  const { user } = useAuth();
  const business = user?.business;
  const firstName = user?.name.split(" ")[0] ?? "";

  const [counts, setCounts] = useState<Counts | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const [categories, services, staff, businessData] = await Promise.all([
          api.get<AdminCategory[]>("/admin/categories"),
          api.get<AdminService[]>("/admin/services"),
          api.get<AdminStaff[]>("/admin/staff"),
          api.get<AdminBusiness>("/admin/business"),
        ]);
        setCounts({
          categories: categories.length,
          services: services.filter((service) => service.active).length,
          staff: staff.filter((member) => member.active).length,
          profileDone: Boolean(businessData.description && (businessData.phone || businessData.address)),
        });
      } catch (caught) {
        setError(errorMessage(caught));
      }
    }
    void load();
  }, []);

  const steps = [
    { title: "Crea tus servicios", done: (counts?.services ?? 0) > 0, to: "/admin/servicios", hint: "Precio, duración y descanso." },
    { title: "Registra a tu equipo", done: (counts?.staff ?? 0) > 0, to: "/admin/equipo", hint: "Quién atiende y qué hace." },
    { title: "Define tus horarios", done: false, to: "/admin/horarios", hint: "Días, horas y descansos." },
    { title: "Completa tu perfil", done: counts?.profileDone ?? false, to: "/admin/configuracion", hint: "Logo, color y contacto." },
  ];

  return (
    <div className="mx-auto max-w-5xl">
      <header>
        <p className="text-sm font-medium text-stone-500">{business?.name}</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Hola, {firstName}</h1>
        <p className="mt-2 text-stone-600">Este es el resumen de tu negocio.</p>
      </header>

      {error ? (
        <div className="mt-4">
          <Banner tone="error">{error}</Banner>
        </div>
      ) : null}

      {!counts ? (
        <Loading />
      ) : (
        <>
          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            <Link
              to="/admin/servicios"
              className="rounded-2xl border border-stone-200 bg-white p-5 transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <p className="text-sm font-semibold text-stone-500">Servicios activos</p>
              <p className="mt-1 text-3xl font-semibold tabular-nums">{counts.services}</p>
              <p className="mt-1 text-xs text-stone-500">Gestionar servicios →</p>
            </Link>
            <Link
              to="/admin/equipo"
              className="rounded-2xl border border-stone-200 bg-white p-5 transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <p className="text-sm font-semibold text-stone-500">Profesionales activos</p>
              <p className="mt-1 text-3xl font-semibold tabular-nums">{counts.staff}</p>
              <p className="mt-1 text-xs text-stone-500">Ver equipo →</p>
            </Link>
            <Link
              to="/admin/servicios"
              className="rounded-2xl border border-stone-200 bg-white p-5 transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <p className="text-sm font-semibold text-stone-500">Categorías</p>
              <p className="mt-1 text-3xl font-semibold tabular-nums">{counts.categories}</p>
              <p className="mt-1 text-xs text-stone-500">Organizar catálogo →</p>
            </Link>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <section className="rounded-2xl border border-stone-200 bg-white p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-stone-500">Tu página pública</p>
                  <p className="mt-1 font-mono text-sm text-brand-700">/b/{business?.slug}</p>
                </div>
                <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                  Próximamente
                </span>
              </div>
              <p className="mt-3 text-sm text-stone-600">
                Se activará cuando publiquemos la reserva online. Mientras tanto, configura tu negocio.
              </p>
            </section>

            <section className="rounded-2xl border border-stone-200 bg-white p-6">
              <p className="text-sm font-semibold text-stone-500">Plan actual</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight">
                {business?.plan === "PRO" ? "Pro" : "Gratis"}
              </p>
              <p className="mt-2 text-sm text-stone-600">
                Etapa de lanzamiento: todas las funciones incluidas sin costo.
              </p>
            </section>
          </div>

          <section className="mt-4 rounded-2xl border border-stone-200 bg-white p-6">
            <h2 className="text-lg font-semibold">Primeros pasos</h2>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {steps.map((step) => (
                <li key={step.title}>
                  <Link
                    to={step.to}
                    className="flex gap-3 rounded-xl border border-stone-100 bg-stone-50 p-4 hover:border-stone-300"
                  >
                    <span
                      className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold ${
                        step.done ? "bg-emerald-600 text-white" : "bg-white text-stone-500 ring-1 ring-stone-300"
                      }`}
                    >
                      {step.done ? "✓" : "→"}
                    </span>
                    <span>
                      <span className="block text-sm font-semibold">{step.title}</span>
                      <span className="mt-0.5 block text-sm text-stone-600">{step.hint}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
