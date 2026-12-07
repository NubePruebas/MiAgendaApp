import type { Request, Response } from "express";
import { currentUser } from "../../auth/session";
import { HttpError } from "../../http";

/** Parámetro de ruta validado: nunca devuelve undefined ni arrays. */
export function paramOf(req: Request, name: string): string {
  const value = req.params[name];
  if (typeof value !== "string" || value.length === 0) {
    throw new HttpError(400, "Parámetro inválido.");
  }
  return value;
}

/** El negocio de la sesión. requireBusinessUser ya garantiza que existe. */
export function businessIdOf(res: Response): string {
  const user = currentUser(res);
  if (!user.businessId) throw new HttpError(403, "Tu cuenta no pertenece a un negocio.");
  return user.businessId;
}

export function assertFound(count: number, message = "No se encontró el registro."): void {
  if (count === 0) throw new HttpError(404, message);
}
