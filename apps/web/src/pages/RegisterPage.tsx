import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router";
import { errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";

export function RegisterPage() {
  const { user, loading, register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    businessName: "",
    ownerName: "",
    email: "",
    phone: "",
    password: "",
    confirm: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!loading && user) return <Navigate to="/admin" replace />;

  function update(field: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (form.password !== form.confirm) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    if (form.password.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }

    setSubmitting(true);
    try {
      await register({
        businessName: form.businessName,
        ownerName: form.ownerName,
        email: form.email,
        password: form.password,
        phone: form.phone.trim() || undefined,
      });
      navigate("/admin", { replace: true });
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  }

  const inputClass =
    "mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100";

  return (
    <main className="min-h-dvh bg-hero px-6 py-12">
      <div className="mx-auto w-full max-w-xl">
        <Link to="/" className="text-sm font-semibold text-stone-500 hover:text-stone-800">
          ← Volver al inicio
        </Link>

        <div className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xl shadow-brand-900/5 sm:p-9">
          <p className="text-sm font-semibold uppercase tracking-widest text-brand-700">Gratis por tiempo limitado</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Crea la agenda de tu negocio</h1>
          <p className="mt-2 text-sm text-stone-600">
            En un minuto tendrás tu cuenta. Después configuras servicios, equipo y horarios.
          </p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="text-sm font-medium text-stone-700">Nombre del negocio</span>
                <input
                  required
                  minLength={2}
                  maxLength={80}
                  value={form.businessName}
                  onChange={(event) => update("businessName", event.target.value)}
                  className={inputClass}
                  placeholder="Estética Mariana"
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-stone-700">Tu nombre</span>
                <input
                  required
                  minLength={2}
                  maxLength={80}
                  autoComplete="name"
                  value={form.ownerName}
                  onChange={(event) => update("ownerName", event.target.value)}
                  className={inputClass}
                  placeholder="Mariana Torres"
                />
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="text-sm font-medium text-stone-700">Correo</span>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={form.email}
                  onChange={(event) => update("email", event.target.value)}
                  className={inputClass}
                  placeholder="tu@correo.com"
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-stone-700">
                  Teléfono <span className="font-normal text-stone-400">(opcional)</span>
                </span>
                <input
                  type="tel"
                  autoComplete="tel"
                  value={form.phone}
                  onChange={(event) => update("phone", event.target.value)}
                  className={inputClass}
                  placeholder="+52 55 1234 5678"
                />
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="text-sm font-medium text-stone-700">Contraseña</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={form.password}
                  onChange={(event) => update("password", event.target.value)}
                  className={inputClass}
                  placeholder="Mínimo 8 caracteres"
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-stone-700">Repite la contraseña</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={form.confirm}
                  onChange={(event) => update("confirm", event.target.value)}
                  className={inputClass}
                  placeholder="Otra vez"
                />
              </label>
            </div>

            {error ? (
              <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700" role="alert">
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-brand-700 px-4 py-3 text-sm font-semibold text-white hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? "Creando tu cuenta…" : "Crear mi agenda gratis"}
            </button>

            <p className="text-center text-xs text-stone-500">
              Al crear tu cuenta aceptas que usemos tus datos solo para operar tu agenda. Lee el{" "}
              <Link to="/privacidad" className="font-semibold text-brand-700 hover:underline">
                aviso de privacidad
              </Link>
              .
            </p>
          </form>

          <p className="mt-6 text-center text-sm text-stone-600">
            ¿Ya tienes cuenta?{" "}
            <Link to="/login" className="font-semibold text-brand-700 hover:underline">
              Entrar
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
