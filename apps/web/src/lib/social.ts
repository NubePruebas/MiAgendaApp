/** Convierte handles (@negocio) o URLs completas en enlaces utilizables. */
export function profileUrl(value: string | null, baseUrl: string): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  // Dominio escrito sin protocolo, por ejemplo facebook.com/negocio.
  if (/^[\w-]+(\.[\w-]+)+(\/.*)?$/i.test(trimmed)) return `https://${trimmed}`;
  const handle = trimmed.replace(/^@+/, "").replace(/\s+/g, "");
  return handle ? `${baseUrl}${handle}` : null;
}

export function instagramUrl(value: string | null): string | null {
  return profileUrl(value, "https://instagram.com/");
}

export function facebookUrl(value: string | null): string | null {
  return profileUrl(value, "https://facebook.com/");
}

export function tiktokUrl(value: string | null): string | null {
  return profileUrl(value, "https://tiktok.com/@");
}

export function websiteUrl(value: string | null): string | null {
  if (!value?.trim()) return null;
  const trimmed = value.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export function whatsappDigits(value: string | null): string | null {
  if (!value) return null;
  const digits = value.replace(/\D/g, "");
  return digits.length >= 7 ? digits : null;
}

export function whatsappUrl(value: string | null, text?: string): string | null {
  const digits = whatsappDigits(value);
  if (!digits) return null;
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}
