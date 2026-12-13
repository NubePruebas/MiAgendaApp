import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router";
import { errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";

export function LoginPage() {
  const { user, loading, login, demoLogin } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [demoSubmitting, setDemoSubmitting] = useState(false);

  function homeFor(role: string): string {
    if (role === "SUPER_ADMIN") return "/super-admin";
    if (role === "STAFF") return "/staff";
    return "/admin";
  }

  if (!loading && user) {
    return <Navigate to={homeFor(user.role)} replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const logged = await login(email, password);
      navigate(homeFor(logged.role), { replace: true });
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDemo() {
    setError(null);
    setDemoSubmitting(true);
    try {
      const logged = await demoLogin();
      navigate(homeFor(logged.role), { replace: true });
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setDemoSubmitting(false);
    }
  }

  return (
    <main className="grid min-h-dvh lg:grid-cols-2">
      <section className="hidden flex-col justify-between bg-stone-900 p-12 text-white lg:flex">
        <Link to="/" className="text-lg font-semibold tracking-tight">
          MiAgendaApp
        </Link>
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-brand-300">Tu negocio, en orden</p>
          <h1 className="mt-3 max-w-md text-4xl font-semibold leading-tight tracking-tight">
            Vuelve a tu agenda y sigue recibiendo reservas.
          </h1>
          <p className="mt-4 max-w-md text-stone-300">
            Tus citas, tus clientes y tu equipo en un solo lugar. Sin hojas de cálculo ni mensajes perdidos.
          </p>
        </div>
        <p className="text-xs text-stone-400">MiAgendaApp · Citas para negocios de belleza</p>
      </section>

      <section className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <Link to="/" className="text-sm font-semibold text-stone-500 hover:text-stone-800 lg:hidden">
            ← MiAgendaApp
          </Link>
          <h2 className="mt-6 text-3xl font-semibold tracking-tight lg:mt-0">Entrar</h2>
          <p className="mt-2 text-sm text-stone-600">Usa el correo y la contraseña de tu cuenta.</p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-4">
            <label className="block">
              <span className="text-sm font-medium text-stone-700">Correo</span>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                placeholder="tu@correo.com"
              />
            </label>

            <label className="block">
              <span className="text-sm font-medium text-stone-700">Contraseña</span>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                placeholder="••••••••"
              />
            </label>

            <div className="flex justify-end">
              <Link to="/recuperar" className="text-sm font-medium text-brand-700 hover:underline">
                ¿Olvidaste tu contraseña?
              </Link>
            </div>

            {error ? (
              <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700" role="alert">
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? "Entrando…" : "Entrar"}
            </button>
          </form>

          <p className="mt-6 text-sm text-stone-600">
            ¿Aún no tienes cuenta?{" "}
            <Link to="/registro" className="font-semibold text-brand-700 hover:underline">
              Crea tu agenda gratis
            </Link>
          </p>

          <div className="mt-8 rounded-xl border border-dashed border-stone-300 bg-stone-50 px-4 py-3 text-xs text-stone-600">
            <p className="font-semibold text-stone-700">¿Solo quieres conocer la app?</p>
            <p className="mt-1">
              Entra a la demo con datos de ejemplo. Puedes probar la agenda sin afectar a nadie.
            </p>
            <button
              type="button"
              onClick={handleDemo}
              disabled={demoSubmitting}
              className="mt-3 w-full rounded-lg border border-brand-700 bg-white px-3 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {demoSubmitting ? "Entrando a la demo…" : "Probar la demo"}
            </button>
            <p className="mt-2">
              Si te gusta,{" "}
              <Link to="/registro" className="font-semibold text-brand-700 hover:underline">
                crea tu agenda gratis
              </Link>
              .
            </p>
          </div>

          <p className="mt-6 text-center text-xs text-stone-500">
            <Link to="/privacidad" className="hover:underline">
              Aviso de privacidad
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
