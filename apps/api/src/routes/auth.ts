import { Router } from "express";
import { z } from "zod";
import { DEFAULT_CURRENCY, DEFAULT_TIMEZONE, type AuthSession } from "@miagendaapp/shared";
import { prisma } from "../db";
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
import { uniqueSlug } from "../lib/slug";

export const authRouter = Router();

const emailSchema = z.string().trim().toLowerCase().email("Escribe un correo válido.");
const passwordSchema = z
  .string()
  .min(8, "La contraseña debe tener al menos 8 caracteres.")
  .max(100, "La contraseña es demasiado larga.");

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
