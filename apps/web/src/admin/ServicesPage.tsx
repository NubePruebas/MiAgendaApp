import { useEffect, useState, type FormEvent } from "react";
import type { AdminCategory, AdminService, AdminStaff } from "@miagendaapp/shared";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { formatDuration, formatMoney } from "../lib/format";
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

type ServiceForm = {
  id?: string;
  name: string;
  categoryId: string;
  description: string;
  durationMin: string;
  bufferMin: string;
  price: string;
  active: boolean;
  requiresApproval: boolean;
  staffIds: string[];
};

type CategoryForm = { id?: string; name: string; active: boolean };

const emptyService: ServiceForm = {
  name: "",
  categoryId: "",
  description: "",
  durationMin: "45",
  bufferMin: "5",
  price: "250",
  active: true,
  requiresApproval: false,
  staffIds: [],
};

export function ServicesPage() {
  const { user } = useAuth();
  const canEdit = user?.role === "OWNER";

  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [services, setServices] = useState<AdminService[]>([]);
  const [staff, setStaff] = useState<AdminStaff[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [serviceForm, setServiceForm] = useState<ServiceForm | null>(null);
  const [categoryForm, setCategoryForm] = useState<CategoryForm | null>(null);
  const [saving, setSaving] = useState(false);

  async function reload() {
    try {
      const [nextCategories, nextServices, nextStaff] = await Promise.all([
        api.get<AdminCategory[]>("/admin/categories"),
        api.get<AdminService[]>("/admin/services"),
        api.get<AdminStaff[]>("/admin/staff"),
      ]);
      setCategories(nextCategories);
      setServices(nextServices);
      setStaff(nextStaff);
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

  function openNewService() {
    setNotice(null);
    setError(null);
    setServiceForm({ ...emptyService, categoryId: categories[0]?.id ?? "" });
  }

  function openEditService(service: AdminService) {
    setNotice(null);
    setError(null);
    setServiceForm({
      id: service.id,
      name: service.name,
      categoryId: service.categoryId ?? "",
      description: service.description ?? "",
      durationMin: String(service.durationMin),
      bufferMin: String(service.bufferMin),
      price: (service.priceCents / 100).toFixed(2),
      active: service.active,
      requiresApproval: service.requiresApproval,
      staffIds: service.staffIds,
    });
  }

  async function saveService(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!serviceForm) return;

    const duration = Number(serviceForm.durationMin);
    const buffer = Number(serviceForm.bufferMin);
    const price = Number(serviceForm.price);
    if (!Number.isFinite(duration) || duration < 5) {
      setError("La duración debe ser de al menos 5 minutos.");
      return;
    }
    if (!Number.isFinite(buffer) || buffer < 0) {
      setError("El descanso no puede ser negativo.");
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      setError("El precio no puede ser negativo.");
      return;
    }

    setSaving(true);
    setError(null);
    const payload = {
      name: serviceForm.name,
      categoryId: serviceForm.categoryId || null,
      description: serviceForm.description || null,
      durationMin: duration,
      bufferMin: buffer,
      priceCents: Math.round(price * 100),
      active: serviceForm.active,
      requiresApproval: serviceForm.requiresApproval,
      staffIds: serviceForm.staffIds,
    };

    try {
      if (serviceForm.id) {
        await api.patch(`/admin/services/${serviceForm.id}`, payload);
        setNotice("Servicio actualizado.");
      } else {
        await api.post("/admin/services", payload);
        setNotice("Servicio creado.");
      }
      setServiceForm(null);
      await reload();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  async function saveCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!categoryForm) return;

    setSaving(true);
    setError(null);
    try {
      if (categoryForm.id) {
        await api.patch(`/admin/categories/${categoryForm.id}`, categoryForm);
        setNotice("Categoría actualizada.");
      } else {
        await api.post("/admin/categories", categoryForm);
        setNotice("Categoría creada.");
      }
      setCategoryForm(null);
      await reload();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  async function deleteCategory(category: AdminCategory) {
    if (!window.confirm(`¿Eliminar la categoría "${category.name}"?`)) return;
    setError(null);
    try {
      await api.delete(`/admin/categories/${category.id}`);
      setNotice("Categoría eliminada.");
      await reload();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  async function deleteService(service: AdminService) {
    if (!window.confirm(`¿Eliminar el servicio "${service.name}"?`)) return;
    setError(null);
    try {
      await api.delete(`/admin/services/${service.id}`);
      setNotice("Servicio eliminado.");
      await reload();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  const staffName = (id: string) => staff.find((member) => member.id === id)?.name ?? "Profesional";
  const uncategorized = services.filter(
    (service) => !service.categoryId || !categories.some((category) => category.id === service.categoryId),
  );

  if (loading) return <Loading />;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Servicios"
        description="Define qué ofreces, cuánto dura y cuánto cuesta. Después asignas quién puede realizarlo."
        action={
          canEdit ? (
            <button className={btnPrimary} onClick={openNewService} type="button">
              Nuevo servicio
            </button>
          ) : null
        }
      />

      {!canEdit ? (
        <div className="mt-6">
          <Banner>Estás viendo la información en modo solo lectura. Solo el dueño puede editarla.</Banner>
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

      <div className="mt-8 grid gap-6 lg:grid-cols-[300px_1fr]">
        <section className="h-fit rounded-2xl border border-stone-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Categorías</h2>
            {canEdit ? (
              <button
                type="button"
                className="text-sm font-semibold text-brand-700 hover:underline"
                onClick={() => {
                  setError(null);
                  setCategoryForm({ name: "", active: true });
                }}
              >
                + Añadir
              </button>
            ) : null}
          </div>

          <ul className="mt-4 space-y-2">
            {categories.length === 0 ? (
              <li className="text-sm text-stone-500">Aún no hay categorías.</li>
            ) : null}
            {categories.map((category) => (
              <li
                key={category.id}
                className="flex items-center gap-2 rounded-xl border border-stone-100 bg-stone-50/60 px-3 py-2"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{category.name}</span>
                  <span className="text-xs text-stone-500">
                    {category.serviceCount} {category.serviceCount === 1 ? "servicio" : "servicios"}
                    {category.active ? "" : " · inactiva"}
                  </span>
                </span>
                {canEdit ? (
                  <span className="flex items-center gap-1">
                    <button
                      type="button"
                      className="rounded-lg px-2 py-1 text-xs font-semibold text-stone-500 hover:bg-white"
                      onClick={() => {
                        setError(null);
                        setCategoryForm({ id: category.id, name: category.name, active: category.active });
                      }}
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      className="rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-white"
                      onClick={() => void deleteCategory(category)}
                    >
                      Eliminar
                    </button>
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-6">
          {services.length === 0 ? (
            <EmptyState
              title="Todavía no hay servicios"
              text="Crea tu primer servicio para que tus clientes puedan reservarlo."
            />
          ) : null}

          {categories.map((category) => {
            const items = services.filter((service) => service.categoryId === category.id);
            if (items.length === 0) return null;
            return (
              <div key={category.id}>
                <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-stone-500">{category.name}</h2>
                <div className="space-y-2">
                  {items.map((service) => (
                    <ServiceCard
                      key={service.id}
                      service={service}
                      canEdit={canEdit}
                      staffLabel={service.staffIds.map(staffName).join(", ") || "Sin asignar"}
                      onEdit={() => openEditService(service)}
                      onDelete={() => void deleteService(service)}
                    />
                  ))}
                </div>
              </div>
            );
          })}

          {uncategorized.length > 0 ? (
            <div>
              <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-stone-500">Sin categoría</h2>
              <div className="space-y-2">
                {uncategorized.map((service) => (
                  <ServiceCard
                    key={service.id}
                    service={service}
                    canEdit={canEdit}
                    staffLabel={service.staffIds.map(staffName).join(", ") || "Sin asignar"}
                    onEdit={() => openEditService(service)}
                    onDelete={() => void deleteService(service)}
                  />
                ))}
              </div>
            </div>
          ) : null}
        </section>
      </div>

      {serviceForm ? (
        <Modal title={serviceForm.id ? "Editar servicio" : "Nuevo servicio"} onClose={() => setServiceForm(null)}>
          <form onSubmit={saveService} className="space-y-4">
            {error ? <Banner tone="error">{error}</Banner> : null}
            <label className={labelClass}>
              Nombre
              <input
                required
                minLength={2}
                maxLength={80}
                className={inputClass}
                value={serviceForm.name}
                onChange={(event) => setServiceForm({ ...serviceForm, name: event.target.value })}
                placeholder="Corte y peinado"
              />
            </label>

            <label className={labelClass}>
              Categoría
              <select
                className={inputClass}
                value={serviceForm.categoryId}
                onChange={(event) => setServiceForm({ ...serviceForm, categoryId: event.target.value })}
              >
                <option value="">Sin categoría</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className={labelClass}>
                Duración (min)
                <input
                  type="number"
                  required
                  min={5}
                  max={480}
                  step={5}
                  className={inputClass}
                  value={serviceForm.durationMin}
                  onChange={(event) => setServiceForm({ ...serviceForm, durationMin: event.target.value })}
                />
              </label>
              <label className={labelClass}>
                Descanso (min)
                <input
                  type="number"
                  min={0}
                  max={60}
                  step={5}
                  className={inputClass}
                  value={serviceForm.bufferMin}
                  onChange={(event) => setServiceForm({ ...serviceForm, bufferMin: event.target.value })}
                />
              </label>
            </div>

            <label className={labelClass}>
              Precio (MXN)
              <input
                type="number"
                required
                min={0}
                step="0.01"
                className={inputClass}
                value={serviceForm.price}
                onChange={(event) => setServiceForm({ ...serviceForm, price: event.target.value })}
              />
            </label>

            <label className={labelClass}>
              Descripción <span className="font-normal text-stone-400">(opcional)</span>
              <textarea
                maxLength={500}
                rows={3}
                className={inputClass}
                value={serviceForm.description}
                onChange={(event) => setServiceForm({ ...serviceForm, description: event.target.value })}
                placeholder="Qué incluye el servicio"
              />
            </label>

            <fieldset>
              <legend className="text-sm font-medium text-stone-700">¿Quién puede realizarlo?</legend>
              {staff.length === 0 ? (
                <p className="mt-2 text-sm text-stone-500">Primero registra a quien atiende (tú o tu equipo).</p>
              ) : (
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {staff.map((member) => (
                    <label
                      key={member.id}
                      className="flex cursor-pointer items-center gap-2 rounded-xl border border-stone-200 px-3 py-2 text-sm"
                    >
                      <input
                        type="checkbox"
                        checked={serviceForm.staffIds.includes(member.id)}
                        onChange={(event) =>
                          setServiceForm({
                            ...serviceForm,
                            staffIds: event.target.checked
                              ? [...serviceForm.staffIds, member.id]
                              : serviceForm.staffIds.filter((id) => id !== member.id),
                          })
                        }
                      />
                      {member.name}
                    </label>
                  ))}
                </div>
              )}
            </fieldset>

            <label className="flex items-center gap-2 text-sm font-medium text-stone-700">
              <input
                type="checkbox"
                checked={serviceForm.active}
                onChange={(event) => setServiceForm({ ...serviceForm, active: event.target.checked })}
              />
              Servicio activo (visible para reservar)
            </label>

            <label className="flex items-start gap-2 text-sm font-medium text-stone-700">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={serviceForm.requiresApproval}
                onChange={(event) => setServiceForm({ ...serviceForm, requiresApproval: event.target.checked })}
              />
              <span>
                Requiere aprobación del negocio
                <span className="mt-0.5 block text-xs font-normal text-stone-500">
                  Las citas con este servicio quedarán pendientes aunque la confirmación automática esté activa.
                </span>
              </span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className={btnSecondary} onClick={() => setServiceForm(null)}>
                Cancelar
              </button>
              <button type="submit" className={btnPrimary} disabled={saving}>
                {saving ? "Guardando…" : "Guardar servicio"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {categoryForm ? (
        <Modal title={categoryForm.id ? "Editar categoría" : "Nueva categoría"} onClose={() => setCategoryForm(null)}>
          <form onSubmit={saveCategory} className="space-y-4">
            {error ? <Banner tone="error">{error}</Banner> : null}
            <label className={labelClass}>
              Nombre
              <input
                required
                minLength={2}
                maxLength={60}
                className={inputClass}
                value={categoryForm.name}
                onChange={(event) => setCategoryForm({ ...categoryForm, name: event.target.value })}
                placeholder="Cabello"
              />
            </label>
            <label className="flex items-center gap-2 text-sm font-medium text-stone-700">
              <input
                type="checkbox"
                checked={categoryForm.active}
                onChange={(event) => setCategoryForm({ ...categoryForm, active: event.target.checked })}
              />
              Categoría activa
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className={btnSecondary} onClick={() => setCategoryForm(null)}>
                Cancelar
              </button>
              <button type="submit" className={btnPrimary} disabled={saving}>
                {saving ? "Guardando…" : "Guardar categoría"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}

function ServiceCard({
  service,
  canEdit,
  staffLabel,
  onEdit,
  onDelete,
}: {
  service: AdminService;
  canEdit: boolean;
  staffLabel: string;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <article className="flex flex-wrap items-center gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-3">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <h3 className="truncate font-semibold">{service.name}</h3>
          {!service.active ? (
            <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-stone-500">
              Inactivo
            </span>
          ) : null}
          {service.requiresApproval ? (
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700">
              Con aprobación
            </span>
          ) : null}
        </div>
        <p className="mt-0.5 text-sm text-stone-500">
          {formatDuration(service.durationMin)}
          {service.bufferMin > 0 ? ` + ${service.bufferMin} min descanso` : ""} · {staffLabel}
        </p>
      </div>
      <p className="text-sm font-semibold tabular-nums">{formatMoney(service.priceCents)}</p>
      {canEdit ? (
        <div className="flex items-center gap-1">
          <button type="button" className="rounded-lg px-2 py-1 text-xs font-semibold text-stone-600 hover:bg-stone-100" onClick={onEdit}>
            Editar
          </button>
          <button type="button" className="rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50" onClick={onDelete}>
            Eliminar
          </button>
        </div>
      ) : null}
    </article>
  );
}
