import { useEffect, useRef, useState, type FormEvent } from "react";
import type { AdminPhoto } from "@miagendaapp/shared";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import {
  Banner,
  EmptyState,
  Loading,
  Modal,
  PageHeader,
  btnDanger,
  btnPrimary,
  btnSecondary,
  inputClass,
  labelClass,
} from "./ui";

type FormState = { url: string; caption: string };

const EMPTY_FORM: FormState = { url: "", caption: "" };

export function PhotosPage() {
  const { user } = useAuth();
  const canEdit = user?.role === "OWNER";
  const [photos, setPhotos] = useState<AdminPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<AdminPhoto | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    async function load() {
      try {
        setPhotos(await api.get<AdminPhoto[]>("/admin/photos"));
      } catch (caught) {
        setError(errorMessage(caught));
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  function openCreate() {
    setForm(EMPTY_FORM);
    setEditing(null);
    setCreating(true);
    setError(null);
  }

  function openEdit(photo: AdminPhoto) {
    setForm({ url: photo.url, caption: photo.caption ?? "" });
    setEditing(photo);
    setCreating(false);
    setError(null);
  }

  function closeModal() {
    setCreating(false);
    setEditing(null);
    setSaving(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    const payload = { url: form.url.trim(), caption: form.caption.trim() || null };
    try {
      if (editing) {
        const updated = await api.patch<AdminPhoto>(`/admin/photos/${editing.id}`, payload);
        setPhotos((current) => current.map((photo) => (photo.id === updated.id ? updated : photo)));
      } else {
        const created = await api.post<AdminPhoto>("/admin/photos", payload);
        setPhotos((current) => [...current, created]);
      }
      closeModal();
    } catch (caught) {
      setError(errorMessage(caught));
      setSaving(false);
    }
  }

  async function move(photo: AdminPhoto, direction: -1 | 1) {
    const index = photos.findIndex((item) => item.id === photo.id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= photos.length) return;
    const reordered = [...photos];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved!);
    setPhotos(reordered);
    setBusyId(photo.id);
    setError(null);
    try {
      await Promise.all(
        reordered.map((item, order) =>
          item.sortOrder === order ? Promise.resolve() : api.patch(`/admin/photos/${item.id}`, { sortOrder: order }),
        ),
      );
      setPhotos(reordered.map((item, order) => ({ ...item, sortOrder: order })));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusyId(null);
    }
  }

  async function remove(id: string) {
    setBusyId(id);
    setError(null);
    try {
      await api.delete(`/admin/photos/${id}`);
      setPhotos((current) => current.filter((photo) => photo.id !== id));
      setConfirmDelete(null);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusyId(null);
    }
  }

  async function upload(file: File) {
    if (file.size > 2 * 1024 * 1024) {
      setError("La imagen es demasiado grande. Usa una de menos de 2 MB.");
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const image = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("No se pudo leer la imagen."));
        reader.readAsDataURL(file);
      });
      const created = await api.post<AdminPhoto>("/admin/photos/upload", { image });
      setPhotos((current) => [...current, created]);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  if (loading) return <Loading />;

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Fotos"
        description="Muestra tu espacio y tu trabajo en la página pública. Sube fotos desde tu dispositivo o pega el enlace de una imagen."
        action={
          canEdit ? (
            <div className="flex flex-wrap gap-2">
              <input
                ref={fileInput}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void upload(file);
                }}
              />
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                disabled={uploading}
                className={btnSecondary}
              >
                {uploading ? "Subiendo…" : "Subir foto"}
              </button>
              <button type="button" onClick={openCreate} className={btnPrimary}>
                Agregar enlace
              </button>
            </div>
          ) : undefined
        }
      />

      {error && !creating && !editing ? (
        <div className="mt-4">
          <Banner tone="error">{error}</Banner>
        </div>
      ) : null}

      {!canEdit ? (
        <div className="mt-4">
          <Banner tone="info">Solo el dueño puede editar la galería del negocio.</Banner>
        </div>
      ) : null}

      <div className="mt-6">
        {photos.length === 0 ? (
          <EmptyState
            title="Aún no hay fotos"
            text="Agrega tus mejores fotos para que tus clientes conozcan el lugar y se animen a reservar."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {photos.map((photo, index) => (
              <article key={photo.id} className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
                <img src={photo.url} alt={photo.caption ?? "Foto del negocio"} className="h-48 w-full object-cover" />
                <div className="p-4">
                  <p className="text-sm font-medium text-stone-700">
                    {photo.caption ?? <span className="italic text-stone-400">Sin descripción</span>}
                  </p>
                  {canEdit ? (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => move(photo, -1)}
                        disabled={index === 0 || busyId !== null}
                        className="rounded-lg border border-stone-300 px-2.5 py-1 text-xs font-semibold text-stone-600 disabled:opacity-40"
                        aria-label="Mover antes"
                      >
                        ←
                      </button>
                      <button
                        type="button"
                        onClick={() => move(photo, 1)}
                        disabled={index === photos.length - 1 || busyId !== null}
                        className="rounded-lg border border-stone-300 px-2.5 py-1 text-xs font-semibold text-stone-600 disabled:opacity-40"
                        aria-label="Mover después"
                      >
                        →
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(photo)}
                        className="rounded-lg border border-stone-300 px-2.5 py-1 text-xs font-semibold text-stone-600"
                      >
                        Editar
                      </button>
                      {confirmDelete === photo.id ? (
                        <>
                          <button
                            type="button"
                            onClick={() => remove(photo.id)}
                            disabled={busyId !== null}
                            className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-60"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(null)}
                            className="text-xs font-semibold text-stone-500"
                          >
                            Cancelar
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(photo.id)}
                          className="rounded-lg px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                        >
                          Eliminar
                        </button>
                      )}
                    </div>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {creating || editing ? (
        <Modal title={editing ? "Editar foto" : "Agregar foto"} onClose={closeModal}>
          <form onSubmit={submit} className="space-y-4">
            {error ? <Banner tone="error">{error}</Banner> : null}
            <label className={labelClass}>
              URL de la imagen *
              <input
                required
                type="url"
                className={inputClass}
                placeholder="https://..."
                value={form.url}
                onChange={(event) => setForm({ ...form, url: event.target.value })}
              />
            </label>
            {form.url ? (
              <img
                src={form.url}
                alt="Vista previa"
                className="h-40 w-full rounded-xl border border-stone-200 object-cover"
                onError={(event) => {
                  event.currentTarget.style.display = "none";
                }}
              />
            ) : null}
            <label className={labelClass}>
              Descripción (opcional)
              <input
                maxLength={160}
                className={inputClass}
                placeholder="Nuestro espacio, uñas de gel, etc."
                value={form.caption}
                onChange={(event) => setForm({ ...form, caption: event.target.value })}
              />
            </label>
            <div className="flex gap-2 pt-2">
              <button type="button" onClick={closeModal} className={`${btnSecondary} flex-1`}>
                Cancelar
              </button>
              <button type="submit" disabled={saving} className={`${btnPrimary} flex-1`}>
                {saving ? "Guardando…" : "Guardar"}
              </button>
            </div>
            {editing ? (
              <button
                type="button"
                onClick={() => {
                  setConfirmDelete(null);
                  void remove(editing.id);
                  closeModal();
                }}
                className={`${btnDanger} w-full`}
              >
                Eliminar foto
              </button>
            ) : null}
          </form>
        </Modal>
      ) : null}
    </div>
  );
}
