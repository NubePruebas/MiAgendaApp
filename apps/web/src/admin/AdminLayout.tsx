import { useState } from "react";
import { Link, Navigate, NavLink, Outlet, useNavigate } from "react-router";
import { useAuth } from "../lib/auth";

const NAV_LINKS = [
  { to: "/admin", label: "Inicio", end: true },
  { to: "/admin/agenda", label: "Agenda" },
  { to: "/admin/servicios", label: "Servicios" },
  { to: "/admin/equipo", label: "Equipo" },
  { to: "/admin/horarios", label: "Horarios" },
  { to: "/admin/disponibilidad", label: "Disponibilidad" },
  { to: "/admin/resenas", label: "Reseñas" },
  { to: "/admin/fotos", label: "Fotos" },
  { to: "/admin/recordatorios", label: "Recordatorios" },
  { to: "/admin/configuracion", label: "Configuración" },
];

const MOBILE_LINKS = [
  { to: "/admin", label: "Inicio", end: true, icon: "home" as const },
  { to: "/admin/agenda", label: "Agenda", end: false, icon: "calendar" as const },
  { to: "/admin/recordatorios", label: "Avisos", end: false, icon: "bell" as const },
  { to: "/admin/equipo", label: "Equipo", end: false, icon: "users" as const },
];

function MobileIcon({ name }: { name: "home" | "calendar" | "bell" | "users" | "menu" }) {
  const paths: Record<typeof name, string> = {
    home: "M3 10.5 12 3l9 7.5M5 9.5V21h14V9.5",
    calendar: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
    bell: "M6 9a6 6 0 1 1 12 0c0 4 2 5 2 5H4s2-1 2-5M10 20h4",
    users: "M16 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M9.5 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M21 20v-2a4 4 0 0 0-3-3.87M16 3.13A4 4 0 0 1 16 11",
    menu: "M4 7h16M4 12h16M4 17h16",
  };
  return (
    <svg
      viewBox="0 0 24 24"
      width={20}
      height={20}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}

function navClass(isActive: boolean): string {
  return `block rounded-xl px-3 py-2 text-sm font-medium ${
    isActive ? "bg-brand-50 text-brand-800" : "text-stone-600 hover:bg-stone-50"
  }`;
}

export function AdminLayout() {
  const { user, loading, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  if (loading) {
    return <div className="grid min-h-dvh place-items-center text-sm text-stone-500">Cargando tu agenda…</div>;
  }
  if (!user) return <Navigate to="/login" replace />;

  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  if (user.role === "SUPER_ADMIN") {
    return <Navigate to="/super-admin" replace />;
  }

  if (user.role === "STAFF") {
    return <Navigate to="/staff" replace />;
  }

  if (user.business?.status === "SUSPENDED") {
    return (
      <main className="grid min-h-dvh place-items-center px-6">
        <div className="max-w-md rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-sm">
          <p className="text-sm font-semibold uppercase tracking-widest text-rose-600">Negocio suspendido</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">{user.business.name}</h1>
          <p className="mt-3 text-sm text-stone-600">
            Tu página pública y el panel están pausados. Escribe a soporte de MiAgendaApp para revisar tu cuenta y
            reactivarla.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link to="/" className="rounded-full border border-stone-300 px-4 py-2 text-sm font-semibold">
              Ir al inicio
            </Link>
            <button
              onClick={handleLogout}
              className="rounded-full bg-stone-900 px-4 py-2 text-sm font-semibold text-white"
            >
              Cerrar sesión
            </button>
          </div>
        </div>
      </main>
    );
  }

  const business = user.business;

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[260px_1fr]">
      <aside className="hidden border-r border-stone-200 bg-white lg:flex lg:flex-col">
        <div className="border-b border-stone-100 px-6 py-5">
          <Link to="/admin" className="text-lg font-semibold tracking-tight">
            MiAgendaApp
          </Link>
          <p className="mt-1 truncate text-sm text-stone-500">{business?.name}</p>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {NAV_LINKS.map((link) => (
            <NavLink key={link.to} to={link.to} end={link.end} className={({ isActive }) => navClass(isActive)}>
              {link.label}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-stone-100 p-3">
          <div className="rounded-xl bg-stone-50 px-3 py-2">
            <p className="truncate text-sm font-semibold">{user.name}</p>
            <p className="truncate text-xs text-stone-500">{user.email}</p>
          </div>
          <button
            onClick={handleLogout}
            className="mt-2 w-full rounded-xl px-3 py-2 text-left text-sm font-medium text-stone-600 hover:bg-stone-50"
          >
            Cerrar sesión
          </button>
        </div>
      </aside>

      <div className="flex min-h-dvh flex-col">
        <header className="flex items-center justify-between border-b border-stone-200 bg-white px-4 py-3 lg:hidden">
          <Link to="/admin" className="font-semibold tracking-tight">
            MiAgendaApp
          </Link>
          <button
            onClick={() => setMenuOpen((open) => !open)}
            className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium"
          >
            Menú
          </button>
        </header>

        {menuOpen ? (
          <div className="border-b border-stone-200 bg-white px-4 py-3 lg:hidden">
            <p className="mb-2 text-sm font-semibold">{business?.name}</p>
            <nav className="space-y-1">
              {NAV_LINKS.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.end}
                  className={({ isActive }) => navClass(isActive)}
                  onClick={() => setMenuOpen(false)}
                >
                  {link.label}
                </NavLink>
              ))}
            </nav>
            <button onClick={handleLogout} className="mt-3 text-sm font-medium text-stone-600">
              Cerrar sesión
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              className="mt-3 block w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm font-semibold text-stone-700"
            >
              Cerrar menú
            </button>
          </div>
        ) : null}

        <main className="flex-1 bg-stone-50 px-4 py-6 pb-24 sm:px-8 sm:py-10 lg:pb-10">
          <Outlet />
        </main>
      </div>

      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-stone-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
        aria-label="Navegación principal"
      >
        <div className="mx-auto flex max-w-lg items-stretch justify-around px-1">
          {MOBILE_LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) =>
                `flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium ${
                  isActive ? "text-brand-700" : "text-stone-500"
                }`
              }
            >
              <MobileIcon name={link.icon} />
              <span>{link.label}</span>
            </NavLink>
          ))}
          <button
            type="button"
            onClick={() => {
              setMenuOpen(true);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium text-stone-500"
          >
            <MobileIcon name="menu" />
            <span>Menú</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
