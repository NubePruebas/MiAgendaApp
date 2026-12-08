import { HttpError } from "../http";

/** Normaliza teléfonos para que el mismo cliente no se duplique por formato. */
export function normalizePhone(value: string): string {
  const trimmed = value.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) {
    throw new HttpError(400, "Escribe un teléfono válido (entre 7 y 15 dígitos).");
  }
  return trimmed.startsWith("+") ? `+${digits}` : digits;
}

/** Dígitos listos para usar en enlaces de WhatsApp. */
export function phoneDigits(value: string | null | undefined): string | null {
  if (!value) return null;
  const digits = value.replace(/\D/g, "");
  return digits.length >= 7 ? digits : null;
}
