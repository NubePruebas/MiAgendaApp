import { useAuth } from "../lib/auth";

const STEPS = [
  { title: "Agrega tus servicios", text: "Nombre, precio, duración y descanso entre citas." },
  { title: "Registra a tu equipo", text: "Quién atiende y qué servicios hace cada persona." },
  { title: "Define tus horarios", text: "Días y horas de atención, con descansos." },
  { title: "Comparte tu enlace", text: "Tus clientes reservan solos desde su celular." },
];

export function AdminHomePage() {
  const { user } = useAuth();
  const business = user?.business;
  const firstName = user?.name.split(" ")[0] ?? "";

  return (
    <div className="mx-auto max-w-5xl">
      <header>
        <p className="text-sm font-medium text-stone-500">{business?.name}</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Hola, {firstName}</h1>
        <p className="mt-2 text-stone-600">
          Tu cuenta está lista. Estos son los siguientes pasos para empezar a recibir citas.
        </p>
      </header>

      <div className="mt-8 grid gap-4 md:grid-cols-2">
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
            Cuando actives servicios y horarios, este enlace será el que compartas con tus clientes.
          </p>
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-6">
          <p className="text-sm font-semibold text-stone-500">Plan actual</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight">
            {business?.plan === "PRO" ? "Pro" : "Gratis"}
          </p>
          <p className="mt-2 text-sm text-stone-600">
            Estás en la etapa de lanzamiento: todas las funciones están incluidas sin costo.
          </p>
        </section>
      </div>

      <section className="mt-4 rounded-2xl border border-stone-200 bg-white p-6">
        <h2 className="text-lg font-semibold">Primeros pasos</h2>
        <ol className="mt-4 grid gap-3 sm:grid-cols-2">
          {STEPS.map((step, index) => (
            <li key={step.title} className="flex gap-3 rounded-xl bg-stone-50 p-4">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-700 text-xs font-semibold text-white">
                {index + 1}
              </span>
              <span>
                <span className="block text-sm font-semibold">{step.title}</span>
                <span className="mt-0.5 block text-sm text-stone-600">{step.text}</span>
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-4 rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-900">
          La configuración de servicios, equipo y horarios se habilita en la siguiente fase del proyecto.
        </p>
      </section>
    </div>
  );
}
