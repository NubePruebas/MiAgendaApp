import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { api, errorMessage } from "../lib/api";

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (password !== confirmation) {
      setError("Las dos contraseñas no coinciden.");
      return;
    }

    setSubmitting(true);
    try {
      await api.post("/auth/reset-password", { token, password });
      setDone(true);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-stone-100 px-6 py-12">
      <div className="w-full max-w-sm">
        <Link to="/login" className="text-sm font-semibold text-stone-500 hover:text-stone-800">
          ← Volver a entrar
        </Link>

        {!token ? (
          <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
            <h1 className="text-2xl font-semibold tracking-tight">Enlace incompleto</h1>
            <p className="mt-3 text-sm text-stone-600">
              Este enlace no incluye el código de recuperación. Solicita uno nuevo.
            </p>
            <Link
              to="/recuperar"
              className="mt-6 inline-block rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800"
            >
              Solicitar enlace
            </Link>
          </div>
        ) : done ? (
          <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
            <h1 className="text-2xl font-semibold tracking-tight">Contraseña actualizada</h1>
            <p className="mt-3 text-sm text-stone-600">
              Ya puedes entrar con tu contraseña nueva. Por seguridad cerramos todas las sesiones
              abiertas de esta cuenta.
            </p>
            <Link
              to="/login"
              className="mt-6 inline-block rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800"
            >
              Entrar
            </Link>
          </div>
        ) : (
          <>
            <h1 className="mt-6 text-3xl font-semibold tracking-tight">Nueva contraseña</h1>
            <p className="mt-2 text-sm text-stone-600">
              Elige una contraseña de al menos 8 caracteres que no uses en otro sitio.
            </p>

            <form onSubmit={handleSubmit} className="mt-8 space-y-4">
              <label className="block">
                <span className="text-sm font-medium text-stone-700">Contraseña nueva</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                  placeholder="••••••••"
                />
              </label>

              <label className="block">
                <span className="text-sm font-medium text-stone-700">Repite la contraseña</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmation}
                  onChange={(event) => setConfirmation(event.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                  placeholder="••••••••"
                />
              </label>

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
                {submitting ? "Guardando…" : "Guardar contraseña"}
              </button>
            </form>
          </>
        )}
      </div>
    </main>
  );
}
