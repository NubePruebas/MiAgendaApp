import { randomBytes } from "node:crypto";

/**
 * Token opaco para los enlaces públicos de una cita (ver, cancelar,
 * reprogramar y reseñar). 192 bits aleatorios: no se puede adivinar ni
 * deducir de otros tokens, a diferencia de un identificador secuencial.
 */
export function newPublicToken(): string {
  return randomBytes(24).toString("base64url");
}
