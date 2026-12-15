import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router";
import type { AdminService, AdminStaff } from "@miagendaapp/shared";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { initials } from "../lib/format";
import {
  Banner,
  btnPrimary,
  btnSecondary,
  EmptyState,
  inputClass,
  labelClass,
  Loading,
  Modal,
  PageHeader,
} from "./ui";

type StaffForm = {
  id?: string;
  name: string;
  title: string;
  bio: string;
  photoUrl: string;
  active: boolean;
  serviceIds: string[];
};

const emptyStaff: StaffForm = { name: "", title: "", bio: "", photoUrl: "", active: true, serviceIds: [] };

export function StaffPage() {
  const { user } = useAuth();
  const canEdit = user?.role === "OWNER";

  const [staff, setStaff] = useState<AdminStaff[]>([]);
  const [services, setServices] = useState<AdminService[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState<StaffForm | null>(null);
  const [selfForm, setSelfForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [accessFor, setAccessFor] = useState<AdminStaff | null>(null);
  const [accessForm, setAccessForm] = useState({ email: "", password: "", active: true });
  const [savingAccess, setSavingAccess] = useState(false);

  async function reload() {
    try {
      const [nextStaff, nextServices] = await Promise.all([
        api.get<AdminStaff[]>("/admin/staff"),
        api.get<AdminService[]>("/admin/services"),
      ]);
      setStaff(nextStaff);
      setServices(nextServices);
      setError(null);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void reload();
  }, []);

  function openNew() {
    setNotice(null);
    setError(null);
    setSelfForm(false);
    setForm({ ...emptyStaff });
  }

  /** El dueño que trabaja solo se agrega a sí mismo con un clic. */
  function openSelf() {
    setNotice(null);
    setError(null);
    setSelfForm(true);
    setForm({ ...emptyStaff, name: user?.name ?? "" });
  }

  function openEdit(member: AdminStaff) {
    setNotice(null);
    setError(null);
    setSelfForm(false);
    setForm({
      id: member.id,
      name: member.name,
      title: member.title ?? "",
      bio: member.bio ?? "",
      photoUrl: member.photoUrl ?? "",
      active: member.active,
      serviceIds: member.serviceIds,
    });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form) return;

    setSaving(true);
    setError(null);
    const payload = {
      name: form.name,
      title: form.title || null,
      bio: form.bio || null,
      photoUrl: form.photoUrl || null,
      active: form.active,
      serviceIds: form.serviceIds,
    };

    try {
      if (form.id) {
        await api.patch(`/admin/staff/${form.id}`, payload);
        setNotice("Profesional actualizado.");
        setForm(null);
      } else {
        const created = await api.post<AdminStaff>("/admin/staff", payload);
        setNotice(
          selfForm
            ? "Listo. Ahora márcalo en tus servicios y define tu horario para que puedas recibir citas."
            : `Profesional agregado. Ahora define el acceso al panel de ${created.name}.`,
        );
        setForm(null);
        if (!selfForm) {
          setAccessFor(created);
          setAccessForm({ email: "", password: "", active: true });
        }
      }
      await reload();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  async function remove(member: AdminStaff) {
    if (!window.confirm(`¿Eliminar a ${member.name} del equipo?`)) return;
    setError(null);
    try {
      await api.delete(`/admin/staff/${member.id}`);
      setNotice("Profesional eliminado.");
      await reload();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  function openAccess(member: AdminStaff) {
    setNotice(null);
    setError(null);
    setAccessFor(member);
    setAccessForm({ email: member.access?.email ?? "", password: "", active: member.access?.active ?? true });
  }

  async function saveAccess(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!accessFor) return;
    setSavingAccess(true);
    setError(null);
    try {
      await api.put(`/admin/staff/${accessFor.id}/access`, {
        email: accessForm.email,
        ...(accessForm.password ? { password: accessForm.password } : {}),
        active: accessForm.active,
      });
      setNotice(`Acceso guardado para ${accessFor.name}.`);
      setAccessFor(null);
      await reload();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSavingAccess(false);
    }
  }

  async function removeAccess(member: AdminStaff) {
    if (!window.confirm(`¿Quitar el acceso al panel de ${member.name}?`)) return;
    setError(null);
    try {
      await api.delete(`/admin/staff/${member.id}/access`);
      setNotice("Acceso eliminado.");
      setAccessFor(null);
      await reload();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  if (loading) return <Loading />;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Equipo"
        description="Registra a las personas que atienden y marca qué servicios realiza cada una. Si trabajas solo, regístrate a ti mismo."
        action={
          canEdit ? (
            <button className={btnPrimary} onClick={openNew} type="button">
              Agregar profesional
            </button>
          ) : null
        }
      />

      {!canEdit ? (
        <div className="mt-6">
          <Banner>Estás viendo la información en modo solo lectura. Solo el dueño puede editarla.</Banner>
        </div>
      ) : (
        <div className="mt-6 rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-900">
          <strong>¿Quieres que un profesional use su propio panel?</strong> En su tarjeta pulsa{" "}
          <strong>Dar acceso</strong>, define correo y contraseña, y podrá entrar a <strong>/staff</strong> para ver su
          agenda y registrar citas por teléfono.
        </div>
      )}
      {staff.length === 0 && canEdit ? (
        <div className="mt-4 rounded-2xl border border-brand-200 bg-white p-5">
          <h2 className="font-semibold">¿Trabajas solo?</h2>
          <p className="mt-1 text-sm text-stone-600">
            No necesitas empleados. Regístrate a ti mismo, asígnate tus servicios y define tu horario: tu
            página pública funcionará igual y podrás recibir citas.
          </p>
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-stone-600">
            <li>Agrega tu nombre como profesional.</li>
            <li>Marca los servicios que realizas.</li>
            <li>Define tus días y horas en Horarios.</li>
          </ol>
          <button type="button" className={`${btnPrimary} mt-4`} onClick={openSelf}>
            Registrarme a mí mismo
          </button>
        </div>
      ) : null}
      {error ? (
        <div className="mt-4">
          <Banner tone="error">{error}</Banner>
        </div>
      ) : null}
      {notice ? (
        <div className="mt-4">
          <Banner tone="success">{notice}</Banner>
        </div>
      ) : null}

      <div className="mt-8">
        {staff.length === 0 ? (
          <EmptyState
            title="Aún no hay profesionales"
            text="Si trabajas solo, agrega tu propio nombre. Si tienes equipo, agrega a cada persona que atiende."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {staff.map((member) => {
              const memberServices = services.filter((service) => member.serviceIds.includes(service.id));
              return (
                <article key={member.id} className="flex flex-col rounded-2xl border border-stone-200 bg-white p-5">
                  <div className="flex items-start gap-3">
                    {member.photoUrl ? (
                      <img
                        src={member.photoUrl}
                        alt={member.name}
                        className="size-12 rounded-full object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <span className="grid size-12 place-items-center rounded-full bg-brand-100 text-sm font-semibold text-brand-800">
                        {initials(member.name)}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h2 className="truncate font-semibold">{member.name}</h2>
                        {!member.active ? (
                          <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-stone-500">
                            Inactivo
                          </span>
                        ) : null}
                      </div>
                      <p className="truncate text-sm text-stone-500">{member.title || "Sin puesto"}</p>
                      <p className="mt-1 text-xs">
                        {member.access ? (
                          <span
                            className={`rounded-full px-2 py-0.5 font-semibold ${
                              member.access.active
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-amber-50 text-amber-700"
                            }`}
                          >
                            {member.access.active ? "Con acceso" : "Acceso pausado"}
                          </span>
                        ) : (
                          <span className="rounded-full bg-stone-100 px-2 py-0.5 font-semibold text-stone-500">
                            Sin acceso al panel
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  {member.bio ? <p className="mt-3 line-clamp-3 text-sm text-stone-600">{member.bio}</p> : null}

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {memberServices.length === 0 ? (
                      <span className="text-xs text-stone-400">Sin servicios asignados</span>
                    ) : (
                      memberServices.map((service) => (
                        <span
                          key={service.id}
                          className="rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-600"
                        >
                          {service.name}
                        </span>
                      ))
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3">
                    <Link
                      to={`/admin/horarios?staff=${member.id}`}
                      className="rounded-lg px-2 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-50"
                    >
                      Horario
                    </Link>
                    {canEdit ? (
                      <>
                        <button
                          type="button"
                          className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                            member.access
                              ? "text-stone-600 hover:bg-stone-100"
                              : "bg-brand-700 text-white hover:bg-brand-800"
                          }`}
                          onClick={() => openAccess(member)}
                        >
                          {member.access ? "Gestionar acceso" : "Dar acceso"}
                        </button>
                        <button
                          type="button"
                          className="rounded-lg px-2 py-1 text-xs font-semibold text-stone-600 hover:bg-stone-100"
                          onClick={() => openEdit(member)}
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          className="rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                          onClick={() => void remove(member)}
                        >
                          Eliminar
                        </button>
                      </>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {form ? (
        <Modal title={form.id ? "Editar profesional" : "Nuevo profesional"} onClose={() => setForm(null)}>
          <form onSubmit={save} className="space-y-4">
            {error ? <Banner tone="error">{error}</Banner> : null}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className={labelClass}>
                Nombre
                <input
                  required
                  minLength={2}
                  maxLength={80}
                  className={inputClass}
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  placeholder="Mariana"
                />
              </label>
              <label className={labelClass}>
                Puesto
                <input
                  maxLength={60}
                  className={inputClass}
                  value={form.title}
                  onChange={(event) => setForm({ ...form, title: event.target.value })}
                  placeholder="Estilista"
                />
              </label>
            </div>

            <label className={labelClass}>
              Foto (URL) <span className="font-normal text-stone-400">(opcional)</span>
              <input
                type="url"
                maxLength={500}
                className={inputClass}
                value={form.photoUrl}
                onChange={(event) => setForm({ ...form, photoUrl: event.target.value })}
                placeholder="https://…"
              />
            </label>

            <label className={labelClass}>
              Descripción <span className="font-normal text-stone-400">(opcional)</span>
              <textarea
                rows={3}
                maxLength={500}
                className={inputClass}
                value={form.bio}
                onChange={(event) => setForm({ ...form, bio: event.target.value })}
                placeholder="Especialidad, experiencia…"
              />
            </label>

            <fieldset>
              <legend className="text-sm font-medium text-stone-700">Servicios que realiza</legend>
              {services.length === 0 ? (
                <p className="mt-2 text-sm text-stone-500">Primero crea servicios.</p>
              ) : (
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {services.map((service) => (
                    <label
                      key={service.id}
                      className="flex cursor-pointer items-center gap-2 rounded-xl border border-stone-200 px-3 py-2 text-sm"
                    >
                      <input
                        type="checkbox"
                        checked={form.serviceIds.includes(service.id)}
                        onChange={(event) =>
                          setForm({
                            ...form,
                            serviceIds: event.target.checked
                              ? [...form.serviceIds, service.id]
                              : form.serviceIds.filter((id) => id !== service.id),
                          })
                        }
                      />
                      <span className="min-w-0 truncate">{service.name}</span>
                    </label>
                  ))}
                </div>
              )}
            </fieldset>

            <label className="flex items-center gap-2 text-sm font-medium text-stone-700">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(event) => setForm({ ...form, active: event.target.checked })}
              />
              Activo (disponible para reservar)
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className={btnSecondary} onClick={() => setForm(null)}>
                Cancelar
              </button>
              <button type="submit" className={btnPrimary} disabled={saving}>
                {saving ? "Guardando…" : "Guardar"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
      {accessFor ? (
        <Modal title={`Acceso de ${accessFor.name}`} onClose={() => setAccessFor(null)}>
          <form onSubmit={saveAccess} className="space-y-4">
            {error ? <Banner tone="error">{error}</Banner> : null}
            <p className="text-sm text-stone-600">
              Con este correo y contraseña, {accessFor.name} entra en{" "}
              <strong>{`${window.location.origin}/login`}</strong>, ve solo su agenda y puede registrar citas por
              teléfono.
            </p>
            <label className={labelClass}>
              Correo
              <input
                required
                type="email"
                maxLength={120}
                className={inputClass}
                value={accessForm.email}
                onChange={(event) => setAccessForm({ ...accessForm, email: event.target.value })}
                placeholder="nombre@negocio.mx"
              />
            </label>
            <label className={labelClass}>
              {accessFor.access ? "Nueva contraseña (opcional)" : "Contraseña inicial"}
              <input
                required={!accessFor.access}
                type="password"
                minLength={8}
                maxLength={100}
                className={inputClass}
                value={accessForm.password}
                onChange={(event) => setAccessForm({ ...accessForm, password: event.target.value })}
                placeholder={accessFor.access ? "Déjala vacía para conservarla" : "Mínimo 8 caracteres"}
              />
            </label>
            {accessFor.access ? (
              <label className="flex items-center gap-2 text-sm font-medium text-stone-700">
                <input
                  type="checkbox"
                  checked={accessForm.active}
                  onChange={(event) => setAccessForm({ ...accessForm, active: event.target.checked })}
                />
                Acceso activo
              </label>
            ) : null}
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              {accessFor.access ? (
                <button
                  type="button"
                  className={btnSecondary}
                  onClick={() => void removeAccess(accessFor)}
                >
                  Quitar acceso
                </button>
              ) : null}
              <button type="submit" className={btnPrimary} disabled={savingAccess}>
                {savingAccess ? "Guardando…" : "Guardar acceso"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}
