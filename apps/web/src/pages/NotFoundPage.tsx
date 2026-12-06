import { Link } from "react-router";

export function NotFoundPage() {
  return (
    <main className="grid min-h-dvh place-items-center px-6">
      <div className="text-center">
        <p className="text-sm font-semibold uppercase tracking-widest text-brand-700">Error 404</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight">Esta página no existe</h1>
        <p className="mt-2 text-stone-600">Puede que el enlace esté mal escrito o que la página se haya movido.</p>
        <Link
          to="/"
          className="mt-6 inline-flex rounded-full bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-800"
        >
          Volver al inicio
        </Link>
      </div>
    </main>
  );
}
