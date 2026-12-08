import { useEffect, useState, type FormEvent } from "react";
import type { AdminBusiness } from "@miagendaapp/shared";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { initials } from "../lib/format";
import { fileToImageDataUrl } from "../lib/image";
import {
  facebookUrl,
  instagramUrl,
  tiktokUrl,
  websiteUrl,
  whatsappUrl,
} from "../lib/social";
import {
  Banner,
  btnPrimary,
  btnSecondary,
  inputClass,
  labelClass,
  Loading,
  PageHeader,
} from "./ui";

type BusinessForm = {
  name: string;
  description: string;
  address: string;
  phone: string;
  whatsappPhone: string;
  email: string;
  instagram: string;
  facebookUrl: string;
  tiktokUrl: string;
  websiteUrl: string;
  logoUrl: string;
  accentColor: string;
  timezone: string;
  autoConfirmAppointments: boolean;
  remindersEnabled: boolean;
  reminderHoursBefore: number;
};

const TIMEZONES = [
  "America/Mexico_City",
  "America/Monterrey",
  "America/Cancun",
  "America/Tijuana",
  "America/Mazatlan",
  "America/Chihuahua",
  "America/Hermosillo",
];

function toForm(business: AdminBusiness): BusinessForm {
  return {
    name: business.name,
    description: business.description ?? "",
    address: business.address ?? "",
    phone: business.phone ?? "",
    whatsappPhone: business.whatsappPhone ?? "",
    email: business.email ?? "",
    instagram: business.instagram ?? "",
    facebookUrl: business.facebookUrl ?? "",
    tiktokUrl: business.tiktokUrl ?? "",
    websiteUrl: business.websiteUrl ?? "",
    logoUrl: business.logoUrl ?? "",
    accentColor: business.accentColor,
    timezone: business.timezone,
    autoConfirmAppointments: business.autoConfirmAppointments,
    remindersEnabled: business.remindersEnabled,
    reminderHoursBefore: business.reminderHoursBefore,
  };
}

export function SettingsPage() {
  const { user, refresh } = useAuth();
  const canEdit = user?.role === "OWNER";

  const [business, setBusiness] = useState<AdminBusiness | null>(null);
  const [form, setForm] = useState<BusinessForm | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const data = await api.get<AdminBusiness>("/admin/business");
        setBusiness(data);
        setForm(toForm(data));
      } catch (caught) {
        setError(errorMessage(caught));
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form) return;

    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await api.patch<AdminBusiness>("/admin/business", {
        name: form.name,
        description: form.description || null,
        address: form.address || null,
        phone: form.phone || null,
        whatsappPhone: form.whatsappPhone || null,
        email: form.email || null,
        instagram: form.instagram || null,
        facebookUrl: form.facebookUrl || null,
        tiktokUrl: form.tiktokUrl || null,
        websiteUrl: form.websiteUrl || null,
        logoUrl: form.logoUrl || null,
        accentColor: form.accentColor,
        timezone: form.timezone,
        autoConfirmAppointments: form.autoConfirmAppointments,
        remindersEnabled: form.remindersEnabled,
        reminderHoursBefore: form.reminderHoursBefore,
      });
      setBusiness(updated);
      setForm(toForm(updated));
      setNotice("Datos del negocio guardados.");
      await refresh();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  function update(field: Exclude<keyof BusinessForm, "autoConfirmAppointments" | "remindersEnabled" | "reminderHoursBefore">, value: string) {
    setForm((current) => (current ? { ...current, [field]: value } : current));
  }

  async function uploadLogo(file: File) {
    setUploadingLogo(true);
    setError(null);
    setNotice(null);
    try {
      const image = await fileToImageDataUrl(file, 512);
      const updated = await api.post<AdminBusiness>("/admin/business/logo", { image });
      setBusiness(updated);
      setForm(toForm(updated));
      setNotice("Logo actualizado. Ya se ve en tu página pública.");
      await refresh();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setUploadingLogo(false);
    }
  }

  if (loading) return <Loading />;
  if (!business || !form) {
    return (
      <div className="mx-auto max-w-3xl">
        <Banner tone="error">{error ?? "No se pudo cargar el negocio."}</Banner>
      </div>
    );
  }

  const publicPath = `/b/${business.slug}`;
  const previewSocials = [
    { label: "WhatsApp", href: whatsappUrl(form.whatsappPhone || form.phone) },
    { label: "Instagram", href: instagramUrl(form.instagram) },
    { label: "Facebook", href: facebookUrl(form.facebookUrl) },
    { label: "TikTok", href: tiktokUrl(form.tiktokUrl) },
    { label: "Sitio web", href: websiteUrl(form.websiteUrl) },
  ].filter((item): item is { label: string; href: string } => Boolean(item.href));

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Configuración"
        description="Estos datos aparecen en tu página pública de reservas."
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

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_320px]">
        <form onSubmit={save} className="space-y-4 rounded-2xl border border-stone-200 bg-white p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={labelClass}>
              Nombre del negocio
              <input
                required
                minLength={2}
                maxLength={80}
                disabled={!canEdit}
                className={inputClass}
                value={form.name}
                onChange={(event) => update("name", event.target.value)}
              />
            </label>
            <label className={labelClass}>
              Teléfono
              <input
                maxLength={30}
                disabled={!canEdit}
                className={inputClass}
                value={form.phone}
                onChange={(event) => update("phone", event.target.value)}
                placeholder="+52 55 1234 5678"
              />
            </label>
          </div>

          <label className={labelClass}>
            Descripción
            <textarea
              rows={3}
              maxLength={500}
              disabled={!canEdit}
              className={inputClass}
              value={form.description}
              onChange={(event) => update("description", event.target.value)}
              placeholder="Qué hace especial a tu negocio"
            />
          </label>

          <label className={labelClass}>
            Dirección
            <input
              maxLength={200}
              disabled={!canEdit}
              className={inputClass}
              value={form.address}
              onChange={(event) => update("address", event.target.value)}
            />
          </label>

          <label className={labelClass}>
            Correo de contacto
            <input
              type="email"
              maxLength={120}
              disabled={!canEdit}
              className={inputClass}
              value={form.email}
              onChange={(event) => update("email", event.target.value)}
            />
          </label>

          <div className="rounded-xl border border-stone-200 bg-stone-50/50 p-4">
            <div className="flex flex-wrap items-center gap-4">
              <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-2xl border border-stone-200 bg-white">
                {form.logoUrl ? (
                  <img src={form.logoUrl} alt="Logo actual" className="size-full object-cover" />
                ) : (
                  <span
                    className="grid size-full place-items-center text-lg font-semibold text-white"
                    style={{ backgroundColor: form.accentColor }}
                  >
                    {initials(form.name || "Negocio")}
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-stone-700">Logo del negocio</p>
                <p className="mt-0.5 text-xs text-stone-500">
                  Sube un PNG, JPG o WebP. Se ajusta a 512 px y se recorta en cuadrado.
                </p>
                {canEdit ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <label
                      className={`${btnSecondary} cursor-pointer text-xs ${
                        uploadingLogo ? "pointer-events-none opacity-60" : ""
                      }`}
                    >
                      {uploadingLogo ? "Subiendo…" : form.logoUrl ? "Cambiar imagen" : "Subir imagen"}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="sr-only"
                        disabled={uploadingLogo}
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          event.target.value = "";
                          if (file) void uploadLogo(file);
                        }}
                      />
                    </label>
                    {form.logoUrl ? (
                      <button
                        type="button"
                        onClick={() => update("logoUrl", "")}
                        className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                      >
                        Quitar logo
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>

            <details className="mt-3">
              <summary className="cursor-pointer text-xs font-semibold text-stone-500 hover:text-stone-700">
                O usa una URL de imagen
              </summary>
              <input
                type="url"
                maxLength={500}
                disabled={!canEdit}
                className={inputClass}
                value={form.logoUrl}
                onChange={(event) => update("logoUrl", event.target.value)}
                placeholder="https://…"
              />
            </details>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className={labelClass}>
              Color de acento
              <span className="mt-1.5 flex items-center gap-2">
                <input
                  type="color"
                  disabled={!canEdit}
                  className="h-11 w-14 cursor-pointer rounded-lg border border-stone-300 bg-white p-1"
                  value={/^#[0-9a-fA-F]{6}$/.test(form.accentColor) ? form.accentColor : "#a21caf"}
                  onChange={(event) => update("accentColor", event.target.value)}
                />
                <input
                  disabled={!canEdit}
                  maxLength={7}
                  className={inputClass.replace("mt-1.5 ", "")}
                  value={form.accentColor}
                  onChange={(event) => update("accentColor", event.target.value)}
                />
              </span>
            </label>
            <label className={labelClass}>
              Zona horaria
              <select
                disabled={!canEdit}
                className={inputClass}
                value={form.timezone}
                onChange={(event) => update("timezone", event.target.value)}
              >
                {[...new Set([form.timezone, ...TIMEZONES])].map((timezone) => (
                  <option key={timezone} value={timezone}>
                    {timezone.replace("America/", "").replace("_", " ")}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="border-t border-stone-100 pt-4">
            <h3 className="text-sm font-semibold text-stone-700">Redes y contacto</h3>
            <p className="mt-1 text-xs text-stone-500">
              Se muestran como botones en tu página pública. Puedes escribir el usuario con @ o el enlace completo.
            </p>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <label className={labelClass}>
                WhatsApp
                <input
                  inputMode="tel"
                  maxLength={30}
                  disabled={!canEdit}
                  className={inputClass}
                  value={form.whatsappPhone}
                  onChange={(event) => update("whatsappPhone", event.target.value)}
                  placeholder="+52 55 1234 5678"
                />
                <span className="mt-1 block text-xs text-stone-400">
                  Si lo dejas vacío, se usa el teléfono del negocio.
                </span>
              </label>
              <label className={labelClass}>
                Instagram
                <input
                  maxLength={120}
                  disabled={!canEdit}
                  className={inputClass}
                  value={form.instagram}
                  onChange={(event) => update("instagram", event.target.value)}
                  placeholder="@tunegocio"
                />
              </label>
              <label className={labelClass}>
                Facebook
                <input
                  maxLength={300}
                  disabled={!canEdit}
                  className={inputClass}
                  value={form.facebookUrl}
                  onChange={(event) => update("facebookUrl", event.target.value)}
                  placeholder="facebook.com/tunegocio"
                />
              </label>
              <label className={labelClass}>
                TikTok
                <input
                  maxLength={300}
                  disabled={!canEdit}
                  className={inputClass}
                  value={form.tiktokUrl}
                  onChange={(event) => update("tiktokUrl", event.target.value)}
                  placeholder="@tunegocio"
                />
              </label>
              <label className={`${labelClass} sm:col-span-2`}>
                Sitio web
                <input
                  maxLength={300}
                  disabled={!canEdit}
                  className={inputClass}
                  value={form.websiteUrl}
                  onChange={(event) => update("websiteUrl", event.target.value)}
                  placeholder="tunegocio.mx"
                />
              </label>
            </div>
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-stone-200 bg-stone-50/60 px-4 py-3">
            <input
              type="checkbox"
              className="mt-0.5"
              disabled={!canEdit}
              checked={form.autoConfirmAppointments}
              onChange={(event) =>
                setForm((current) =>
                  current ? { ...current, autoConfirmAppointments: event.target.checked } : current,
                )
              }
            />
            <span>
              <span className="block text-sm font-medium text-stone-700">Confirmar citas automáticamente</span>
              <span className="mt-0.5 block text-xs text-stone-500">
                Si lo desactivas, las reservas nuevas quedarán como solicitudes pendientes. Los servicios marcados
                como “requiere aprobación” siempre quedan pendientes.
              </span>
            </span>
          </label>

          <div className="rounded-xl border border-stone-200 bg-stone-50/60 px-4 py-3">
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                className="mt-0.5"
                disabled={!canEdit}
                checked={form.remindersEnabled}
                onChange={(event) =>
                  setForm((current) =>
                    current ? { ...current, remindersEnabled: event.target.checked } : current,
                  )
                }
              />
              <span>
                <span className="block text-sm font-medium text-stone-700">Recordatorios automáticos</span>
                <span className="mt-0.5 block text-xs text-stone-500">
                  Preparamos un recordatorio para cada cita confirmada. Si conectas WhatsApp, se envía solo; si no,
                  aparece en Recordatorios para enviarlo con un clic.
                </span>
              </span>
            </label>
            <label className={`${labelClass} mt-3 max-w-40`}>
              Avisar con anticipación (horas)
              <input
                type="number"
                min={1}
                max={168}
                disabled={!canEdit || !form.remindersEnabled}
                className={inputClass}
                value={form.reminderHoursBefore}
                onChange={(event) =>
                  setForm((current) =>
                    current ? { ...current, reminderHoursBefore: Number(event.target.value) } : current,
                  )
                }
              />
            </label>
          </div>

          {canEdit ? (
            <div className="flex justify-end pt-2">
              <button type="submit" className={btnPrimary} disabled={saving}>
                {saving ? "Guardando…" : "Guardar cambios"}
              </button>
            </div>
          ) : null}
        </form>

        <aside className="h-fit space-y-4">
          <div className="rounded-2xl border border-stone-200 bg-white p-5">
            <p className="text-sm font-semibold text-stone-500">Vista previa</p>
            <div className="mt-3 overflow-hidden rounded-2xl border border-stone-200">
              <div className="h-16" style={{ backgroundColor: form.accentColor }} />
              <div className="p-4">
                <div className="-mt-9 flex size-14 items-center justify-center overflow-hidden rounded-2xl border-4 border-white bg-white shadow">
                  {form.logoUrl ? (
                    <img src={form.logoUrl} alt="" className="size-full object-cover" />
                  ) : (
                    <span
                      className="grid size-full place-items-center text-sm font-semibold text-white"
                      style={{ backgroundColor: form.accentColor }}
                    >
                      {initials(form.name || "Negocio")}
                    </span>
                  )}
                </div>
                <h3 className="mt-2 font-semibold">{form.name || "Tu negocio"}</h3>
                <p className="text-xs text-stone-500">{form.address || "Dirección del negocio"}</p>
                <span
                  className="mt-3 inline-flex rounded-full px-3 py-1.5 text-xs font-semibold text-white"
                  style={{ backgroundColor: form.accentColor }}
                >
                  Reservar cita
                </span>
                {previewSocials.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {previewSocials.map((social) => (
                      <span
                        key={social.label}
                        className="rounded-full bg-stone-100 px-2.5 py-1 text-[10px] font-semibold text-stone-600"
                      >
                        {social.label}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-5">
            <p className="text-sm font-semibold text-stone-500">Tu enlace público</p>
            <p className="mt-1 break-all font-mono text-sm text-brand-700">{publicPath}</p>
            <p className="mt-2 text-xs text-stone-500">
              Comparte este enlace para que tus clientes reserven en línea.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
