import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { api, errorMessage } from "../lib/api";

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await api.post("/auth/forgot-password", { email });
      setSent(true);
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

        {sent ? (
          <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
            <h1 className="text-2xl font-semibold tracking-tight">Revisa tu correo</h1>
            <p className="mt-3 text-sm text-stone-600">
              Si <strong>{email}</strong> está registrado, te enviamos un enlace para crear una
              contraseña nueva. El enlace vence en 45 minutos y solo se puede usar una vez.
            </p>
            <p className="mt-3 text-sm text-stone-600">
              Si no llega, revisa la carpeta de spam o vuelve a intentarlo en unos minutos.
            </p>
            <Link
              to="/login"
              className="mt-6 inline-block rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800"
            >
              Volver a entrar
            </Link>
          </div>
        ) : (
          <>
            <h1 className="mt-6 text-3xl font-semibold tracking-tight">Recuperar contraseña</h1>
            <p className="mt-2 text-sm text-stone-600">
              Escribe el correo de tu cuenta y te enviaremos un enlace para crear una nueva.
            </p>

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
                {submitting ? "Enviando…" : "Enviar enlace"}
              </button>
            </form>
          </>
        )}
      </div>
    </main>
  );
}
