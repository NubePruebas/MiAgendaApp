import { createHash, randomBytes } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { DEFAULT_CURRENCY, DEFAULT_TIMEZONE, type AuthSession } from "@miagendaapp/shared";
import { prisma } from "../db";
import { env } from "../env";
import { HttpError, parse } from "../http";
import { hashPassword, verifyPassword } from "../auth/password";
import {
  createSession,
  currentUser,
  destroySession,
  findSessionUser,
  requireUser,
  toAuthUser,
  userSelect,
} from "../auth/session";
import { logger } from "../lib/logger";
import { mailConfigured, sendPasswordResetEmail } from "../lib/mail";
import { uniqueSlug } from "../lib/slug";

export const authRouter = Router();

const emailSchema = z.string().trim().toLowerCase().email("Escribe un correo válido.");
const passwordSchema = z
  .string()
  .min(8, "La contraseña debe tener al menos 8 caracteres.")
  .max(100, "La contraseña es demasiado larga.");

const RESET_TTL_MS = 45 * 60 * 1000;

function hashResetToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Escribe tu contraseña."),
});

const registerSchema = z.object({
  businessName: z.string().trim().min(2, "Escribe el nombre del negocio.").max(80),
  ownerName: z.string().trim().min(2, "Escribe tu nombre.").max(80),
  email: emailSchema,
  password: passwordSchema,
  phone: z.string().trim().max(20).optional(),
  timezone: z.string().trim().min(1).max(60).optional(),
});

// Se compara contra un hash falso cuando el correo no existe para no revelar qué cuentas hay.
const dummyHash = hashPassword("contraseña-que-no-existe");

authRouter.post("/register", async (req, res) => {
  const input = parse(registerSchema, req.body);

  const existing = await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
  if (existing) throw new HttpError(409, "Ya existe una cuenta con ese correo.");

  const slug = await uniqueSlug(input.businessName);
  const passwordHash = await hashPassword(input.password);

  const user = await prisma.$transaction(async (tx) => {
    const business = await tx.business.create({
      data: {
        name: input.businessName,
        slug,
        email: input.email,
        phone: input.phone,
        timezone: input.timezone ?? DEFAULT_TIMEZONE,
        currency: DEFAULT_CURRENCY,
      },
      select: { id: true },
    });

    return tx.user.create({
      data: {
        businessId: business.id,
        name: input.ownerName,
        email: input.email,
        passwordHash,
        role: "OWNER",
      },
      select: userSelect,
    });
  });

  await createSession(res, user.id);
  res.status(201).json(toAuthUser(user));
});

authRouter.post("/login", async (req, res) => {
  const { email, password } = parse(loginSchema, req.body);

  const user = await prisma.user.findUnique({
    where: { email },
    select: { ...userSelect, passwordHash: true },
  });
  const valid = await verifyPassword(password, user?.passwordHash ?? (await dummyHash));
  if (!user || !user.active || !valid) {
    throw new HttpError(401, "Correo o contraseña incorrectos.");
  }

  await createSession(res, user.id);
  res.json(toAuthUser(user));
});

/**
 * Entra a la demo pública sin contraseña. Solo funciona con la cuenta dueña
 * del negocio de ejemplo; si la demo no existe, responde 404.
 */
authRouter.post("/demo", async (_req, res) => {
  if (!env.DEMO_LOGIN_ENABLED) {
    throw new HttpError(404, "La demo no está disponible por ahora.");
  }

  const user = await prisma.user.findUnique({
    where: { email: "mariana@miagendaapp.local" },
    select: userSelect,
  });

  if (!user || !user.active || user.business?.slug !== "estetica-mariana") {
    throw new HttpError(404, "La demo no está disponible por ahora.");
  }

  await createSession(res, user.id);
  res.json(toAuthUser(user));
});

authRouter.post("/logout", async (req, res) => {
  await destroySession(req, res);
  res.status(204).end();
});

/** Nunca responde 401: el frontend usa esto para saber si hay sesión. */
authRouter.get("/session", async (req, res) => {
  const user = await findSessionUser(req);
  const body: AuthSession = { user };
  res.json(body);
});

/**
 * Solicita un enlace de recuperación. Responde igual exista o no la cuenta para
 * no revelar qué correos están registrados.
 */
authRouter.post("/forgot-password", async (req, res) => {
  const { email } = parse(z.object({ email: emailSchema }), req.body);

  if (!mailConfigured) {
    logger.warn("Se pidió recuperación de contraseña, pero SMTP no está configurado.");
    throw new HttpError(
      503,
      "El envío de correos no está configurado. Contacta a soporte del negocio.",
    );
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, name: true, email: true, active: true },
  });

  if (user && user.active) {
    const token = randomBytes(32).toString("base64url");
    const tokenHash = hashResetToken(token);

    await prisma.$transaction([
      prisma.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } }),
      prisma.passwordResetToken.create({
        data: { userId: user.id, tokenHash, expiresAt: new Date(Date.now() + RESET_TTL_MS) },
      }),
    ]);

    const resetUrl = `${env.APP_URL.replace(/\/$/, "")}/restablecer?token=${encodeURIComponent(token)}`;
    try {
      await sendPasswordResetEmail({
        to: user.email,
        name: user.name,
        resetUrl,
        expiresMinutes: RESET_TTL_MS / 60000,
      });
    } catch (error) {
      // No se revela el fallo al solicitante; queda en los logs para soporte.
      logger.error({ err: error, userId: user.id }, "No se pudo enviar el correo de recuperación");
    }
  }

  res.json({
    ok: true,
    message: "Si el correo está registrado, te enviamos un enlace para restablecer la contraseña.",
  });
});

/** Cambia la contraseña con un token de un solo uso e invalida todas las sesiones. */
authRouter.post("/reset-password", async (req, res) => {
  const input = parse(
    z.object({
      token: z.string().trim().min(20, "El enlace no es válido.").max(200),
      password: passwordSchema,
    }),
    req.body,
  );

  const tokenHash = hashResetToken(input.token);
  const reset = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      userId: true,
      expiresAt: true,
      usedAt: true,
      user: { select: { active: true } },
    },
  });

  if (!reset || reset.usedAt || reset.expiresAt <= new Date() || !reset.user.active) {
    throw new HttpError(
      400,
      "El enlace no es válido o ya expiró. Solicita uno nuevo desde la pantalla de acceso.",
    );
  }

  const passwordHash = await hashPassword(input.password);

  await prisma.$transaction([
    prisma.user.update({ where: { id: reset.userId }, data: { passwordHash } }),
    prisma.passwordResetToken.update({ where: { id: reset.id }, data: { usedAt: new Date() } }),
    prisma.passwordResetToken.deleteMany({
      where: { userId: reset.userId, id: { not: reset.id } },
    }),
    // Al cambiar la contraseña se cierran todas las sesiones abiertas.
    prisma.session.deleteMany({ where: { userId: reset.userId } }),
  ]);

  logger.info({ userId: reset.userId }, "Contraseña restablecida con token");
  res.json({ ok: true });
});

authRouter.get("/me", requireUser, (_req, res) => {
  res.json(currentUser(res));
});

authRouter.patch("/password", requireUser, async (req, res) => {
  const input = parse(
    z.object({
      currentPassword: z.string().min(1, "Escribe tu contraseña actual."),
      newPassword: passwordSchema,
    }),
    req.body,
  );

  const user = await prisma.user.findUniqueOrThrow({
    where: { id: currentUser(res).id },
    select: { passwordHash: true },
  });

  if (!(await verifyPassword(input.currentPassword, user.passwordHash))) {
    throw new HttpError(400, "La contraseña actual no es correcta.");
  }
  if (input.currentPassword === input.newPassword) {
    throw new HttpError(400, "La contraseña nueva debe ser distinta a la actual.");
  }

  await prisma.user.update({
    where: { id: currentUser(res).id },
    data: { passwordHash: await hashPassword(input.newPassword) },
  });
  res.status(204).end();
});
