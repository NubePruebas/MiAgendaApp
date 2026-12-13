import type { ErrorRequestHandler } from "express";
import { Prisma } from "@prisma/client";
import { ZodError, z } from "zod";
import { logger } from "./lib/logger";

z.config(z.locales.es());

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function parse<T extends z.ZodType>(schema: T, data: unknown): z.output<T> {
  return schema.parse(data);
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  if (err instanceof ZodError) {
    const issue = err.issues[0];
    const field = issue?.path.join(".");
    res.status(400).json({ error: field ? `Dato inválido en "${field}": ${issue?.message}` : "Datos inválidos" });
    return;
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
    res.status(409).json({ error: "Ya existe un registro con esos datos." });
    return;
  }

  // Errores de body-parser (JSON mal formado o cuerpo demasiado grande):
  // son culpa de la solicitud, no del servidor.
  const parserError = err as { type?: unknown; status?: unknown };
  if (
    typeof parserError.type === "string" &&
    parserError.type.startsWith("entity.") &&
    typeof parserError.status === "number" &&
    parserError.status >= 400 &&
    parserError.status < 500
  ) {
    res.status(parserError.status).json({
      error:
        parserError.status === 413
          ? "La solicitud es demasiado grande."
          : "La solicitud no es válida.",
    });
    return;
  }

  logger.error({ err }, "Error no controlado");
  res.status(500).json({ error: "Error interno del servidor." });
};
