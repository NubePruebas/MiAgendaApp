import { useEffect, useState } from "react";
import { Link } from "react-router";
import type { HealthResponse } from "@miagendaapp/shared";

type HealthState = "loading" | "up" | "down";

function useHealth(): HealthState {
  const [state, setState] = useState<HealthState>("loading");

  useEffect(() => {
    const controller = new AbortController();

    fetch("/api/health", { signal: controller.signal })
      .then((response) => response.json() as Promise<HealthResponse>)
      .then((data) => setState(data.database === "up" ? "up" : "down"))
      .catch(() => {
        if (!controller.signal.aborted) setState("down");
      });

    return () => controller.abort();
  }, []);

  return state;
}

function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2.5">
      <span className="grid size-9 place-items-center rounded-xl bg-brand-700 text-white shadow-sm">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-5">
          <rect x="3" y="5" width="18" height="16" rx="3" />
          <path d="M8 3v4M16 3v4M3 10h18" strokeLinecap="round" />
          <path d="m9 15 2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="text-lg font-semibold tracking-tight">MiAgendaApp</span>
    </Link>
  );
}

function HealthBadge() {
  const health = useHealth();
  const label =
    health === "loading" ? "Conectando…" : health === "up" ? "Servidor y base de datos en línea" : "Servidor sin conexión";
  const dot = health === "loading" ? "bg-amber-400" : health === "up" ? "bg-emerald-500" : "bg-rose-500";

  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-stone-200 bg-white/80 px-3 py-1 text-xs font-medium text-stone-600">
      <span className={`size-1.5 rounded-full ${dot}`} />
      {label}
    </span>
  );
}

const FEATURES = [
  {
    title: "Reservas 24/7",
    text: "Tus clientes eligen servicio, profesional y hora desde su celular, sin llamadas ni mensajes.",
    icon: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="3" />
        <path d="M8 3v4M16 3v4M3 10h18" strokeLinecap="round" />
      </>
    ),
  },
  {
    title: "Agenda sin choques",
    text: "Una cita por profesional a la vez. El sistema impide dobles reservas al instante.",
    icon: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" strokeLinecap="round" strokeLinejoin="round" />
      </>
    ),
  },
  {
    title: "Recordatorios simples",
    text: "Un botón abre WhatsApp con el mensaje listo para enviar. Sin plantillas ni costos extra.",
    icon: (
      <>
        <path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9 9 0 0 1-4-.9L3 21l1.9-4.7A8.4 8.4 0 1 1 21 11.5Z" />
        <path d="M8.5 10.5c.5 2 2 3.5 4 4" strokeLinecap="round" />
      </>
    ),
  },
  {
    title: "Tu marca, tu página",
    text: "Comparte un enlace propio con tu logo y tu color. Tus clientes reservan en segundos.",
    icon: (
      <>
        <path d="M4 7h16M4 12h10M4 17h7" strokeLinecap="round" />
        <circle cx="17.5" cy="16" r="3.5" />
      </>
    ),
  },
];

const STEPS = [
  { n: "1", title: "Crea tu cuenta", text: "Nombre del negocio, tu correo y tu zona horaria. Listo en un minuto." },
  { n: "2", title: "Configura servicios y horarios", text: "Agrega precios, duración y a tu equipo con sus días de atención." },
  { n: "3", title: "Comparte tu link", text: "Tus clientes reservan solos y tú ves todo en la agenda del día." },
];

const DAY_APPOINTMENTS = [
  { time: "09:00", name: "Ana López", service: "Corte + peinado", staff: "Mariana", color: "bg-brand-500" },
  { time: "10:30", name: "Carlos Ruiz", service: "Corte clásico", staff: "Diego", color: "bg-sky-500" },
  { time: "12:00", name: "Sofía Méndez", service: "Uñas gel", staff: "Paola", color: "bg-rose-400" },
  { time: "13:15", name: "Luis Torres", service: "Barba", staff: "Diego", color: "bg-amber-400" },
];

export function HomePage() {
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <nav className="hidden items-center gap-8 text-sm font-medium text-stone-600 md:flex">
          <a href="#funciones" className="hover:text-stone-900">
            Funciones
          </a>
          <a href="#como-funciona" className="hover:text-stone-900">
            Cómo funciona
          </a>
          <a href="#negocios" className="hover:text-stone-900">
            Para negocios
          </a>
        </nav>
        <Link
          to="/login"
          className="rounded-full bg-stone-900 px-4 py-2 text-sm font-semibold text-white hover:bg-stone-800"
        >
          Entrar
        </Link>
      </header>

      <main>
        <section className="bg-hero">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-16 md:grid-cols-2 md:py-24">
            <div>
              <HealthBadge />
              <h1 className="mt-5 text-4xl font-semibold leading-tight tracking-tight text-stone-900 sm:text-5xl">
                Tus citas, ordenadas.
                <span className="block text-brand-700">Tus clientes, felices.</span>
              </h1>
              <p className="mt-5 max-w-md text-lg leading-relaxed text-stone-600">
                Agenda online para salones de belleza, barberías, uñas y spa. Tus clientes reservan solos y tú te
                enfocas en atender.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  to="/registro"
                  className="rounded-full bg-brand-700 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-brand-800"
                >
                  Empezar gratis
                </Link>
                <a
                  href="#como-funciona"
                  className="rounded-full border border-stone-300 bg-white px-6 py-3 text-sm font-semibold text-stone-800 hover:border-stone-400"
                >
                  Ver cómo funciona
                </a>
              </div>
              <p className="mt-4 text-xs text-stone-500">Gratis por tiempo limitado · Sin tarjeta · Hecho en México</p>
            </div>

            <div className="relative mx-auto w-full max-w-md">
              <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-xl shadow-brand-900/5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-widest text-stone-400">Agenda de hoy</p>
                    <p className="text-xl font-semibold tracking-tight">Estética Mariana</p>
                  </div>
                  <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                    4 citas
                  </span>
                </div>

                <ul className="mt-5 space-y-2.5">
                  {DAY_APPOINTMENTS.map((appointment) => (
                    <li
                      key={appointment.time}
                      className="flex items-center gap-3 rounded-2xl border border-stone-100 bg-stone-50/70 p-3"
                    >
                      <span className={`h-10 w-1 rounded-full ${appointment.color}`} />
                      <span className="w-11 text-sm font-semibold tabular-nums text-stone-500">
                        {appointment.time}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{appointment.name}</span>
                        <span className="block truncate text-xs text-stone-500">{appointment.service}</span>
                      </span>
                      <span className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-stone-600 ring-1 ring-stone-200">
                        {appointment.staff}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="absolute -bottom-5 -left-4 rounded-2xl border border-stone-200 bg-white px-4 py-3 shadow-lg">
                <p className="text-xs text-stone-500">Nueva reserva</p>
                <p className="text-sm font-semibold text-emerald-600">Confirmada ✓</p>
              </div>
            </div>
          </div>
        </section>

        <section id="funciones" className="mx-auto max-w-6xl px-6 py-20">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-widest text-brand-700">Todo en un lugar</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
              Lo necesario para llenar tu agenda, sin complicaciones
            </h2>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((feature) => (
              <article
                key={feature.title}
                className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-700">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    className="size-5"
                  >
                    {feature.icon}
                  </svg>
                </span>
                <h3 className="mt-4 font-semibold">{feature.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-stone-600">{feature.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="como-funciona" className="border-y border-stone-200 bg-white">
          <div className="mx-auto max-w-6xl px-6 py-20">
            <div className="max-w-2xl">
              <p className="text-sm font-semibold uppercase tracking-widest text-brand-700">Cómo funciona</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">De cero a tu primera cita hoy</h2>
            </div>

            <ol className="mt-10 grid gap-6 md:grid-cols-3">
              {STEPS.map((step) => (
                <li key={step.n} className="relative rounded-2xl bg-stone-50 p-6">
                  <span className="grid size-9 place-items-center rounded-full bg-brand-700 text-sm font-semibold text-white">
                    {step.n}
                  </span>
                  <h3 className="mt-4 text-lg font-semibold">{step.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-stone-600">{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="negocios" className="mx-auto max-w-6xl px-6 py-20">
          <div className="overflow-hidden rounded-3xl bg-stone-900 px-6 py-12 text-center sm:px-12">
            <h2 className="mx-auto max-w-2xl text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              Tu agenda merece verse tan bien como tu negocio
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-stone-300">
              Crea tu página, comparte el enlace y empieza a recibir reservas. Sin instalaciones ni tarjetas.
            </p>
            <Link
              to="/registro"
              className="mt-8 inline-flex rounded-full bg-white px-6 py-3 text-sm font-semibold text-stone-900 hover:bg-stone-100"
            >
              Crear mi agenda gratis
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-6 py-8 text-sm text-stone-500 sm:flex-row">
          <Logo />
          <p>© {new Date().getFullYear()} MiAgendaApp · Citas para negocios de belleza</p>
          <Link to="/privacidad" className="hover:underline">
            Aviso de privacidad
          </Link>
        </div>
      </footer>
    </div>
  );
}
