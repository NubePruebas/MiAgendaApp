import { createHash, randomBytes } from "node:crypto";
import type { Request, RequestHandler, Response } from "express";
import type { AuthUser, UserRole } from "@miagendaapp/shared";
import { prisma } from "../db";
import { env } from "../env";

const COOKIE_NAME = "miagendaapp_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export type SessionUserRow = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  businessId: string | null;
  staffId: string | null;
  business: {
    id: string;
    name: string;
    slug: string;
    status: "ACTIVE" | "SUSPENDED";
    plan: "FREE" | "PRO";
    timezone: string;
    currency: string;
    accentColor: string;
  } | null;
};

export const userSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  businessId: true,
  staffId: true,
  active: true,
  business: {
    select: {
      id: true,
      name: true,
      slug: true,
      status: true,
      plan: true,
      timezone: true,
      currency: true,
      accentColor: true,
    },
  },
} as const;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function readCookie(req: Request, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return decodeURIComponent(value.join("="));
  }
  return null;
}

export function toAuthUser(row: SessionUserRow): AuthUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    businessId: row.businessId,
    staffId: row.staffId,
    business: row.business,
  };
}

export async function createSession(res: Response, userId: string): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  await prisma.session.create({
    data: { id: hashToken(token), userId, expiresAt: new Date(Date.now() + SESSION_TTL_MS) },
  });
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    maxAge: SESSION_TTL_MS,
    path: "/",
  });
}

export async function destroySession(req: Request, res: Response): Promise<void> {
  const token = readCookie(req, COOKIE_NAME);
  if (token) await prisma.session.deleteMany({ where: { id: hashToken(token) } });
  res.clearCookie(COOKIE_NAME, { path: "/" });
}

export async function findSessionUser(req: Request): Promise<AuthUser | null> {
  const token = readCookie(req, COOKIE_NAME);
  if (!token) return null;

  const session = await prisma.session.findUnique({
    where: { id: hashToken(token) },
    select: { id: true, expiresAt: true, user: { select: userSelect } },
  });

  if (!session) return null;
  if (session.expiresAt <= new Date() || !session.user.active) {
    await prisma.session.deleteMany({ where: { id: session.id } });
    return null;
  }

  return toAuthUser(session.user);
}

export const requireUser: RequestHandler = async (req, res, next) => {
  if (res.locals.user) {
    next();
    return;
  }
  const user = await findSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Inicia sesión para continuar." });
    return;
  }
  res.locals.user = user;
  next();
};

/** Sesión válida y perteneciente a un negocio. */
export const requireBusinessUser: RequestHandler = async (req, res, next) => {
  let user = res.locals.user as AuthUser | undefined;
  if (!user) {
    const found = await findSessionUser(req);
    if (!found) {
      res.status(401).json({ error: "Inicia sesión para continuar." });
      return;
    }
    user = found;
    res.locals.user = found;
  }
  if (!user.businessId || !user.business) {
    res.status(403).json({ error: "Tu cuenta no pertenece a un negocio." });
    return;
  }
  if (user.business.status === "SUSPENDED") {
    res.status(403).json({ error: "Tu negocio está suspendido. Contacta a soporte para reactivarlo." });
    return;
  }
  next();
};

/** Sesión de un profesional con acceso propio al panel de staff. */
export const requireStaff: RequestHandler = async (req, res, next) => {
  let user = res.locals.user as AuthUser | undefined;
  if (!user) {
    const found = await findSessionUser(req);
    if (!found) {
      res.status(401).json({ error: "Inicia sesión para continuar." });
      return;
    }
    user = found;
    res.locals.user = found;
  }
  if (!user.businessId || !user.business) {
    res.status(403).json({ error: "Tu cuenta no pertenece a un negocio." });
    return;
  }
  if (user.business.status === "SUSPENDED") {
    res.status(403).json({ error: "Tu negocio está suspendido. Contacta a soporte para reactivarlo." });
    return;
  }
  if (user.role !== "STAFF" || !user.staffId) {
    res.status(403).json({ error: "Esta sección es solo para profesionales del equipo." });
    return;
  }
  next();
};

export const requireOwner: RequestHandler = async (req, res, next) => {
  let user = res.locals.user as AuthUser | undefined;
  if (!user) {
    const found = await findSessionUser(req);
    if (!found) {
      res.status(401).json({ error: "Inicia sesión para continuar." });
      return;
    }
    user = found;
    res.locals.user = found;
  }
  if (!user.businessId) {
    res.status(401).json({ error: "Inicia sesión para continuar." });
    return;
  }
  if (user.role !== "OWNER") {
    res.status(403).json({ error: "Solo el dueño del negocio puede hacer esto." });
    return;
  }
  next();
};

export const requireSuperAdmin: RequestHandler = async (req, res, next) => {  let user = res.locals.user as AuthUser | undefined;
  if (!user) {
    const found = await findSessionUser(req);
    if (!found) {
      res.status(401).json({ error: "Inicia sesión para continuar." });
      return;
    }
    user = found;
    res.locals.user = found;
  }
  if (user.role !== "SUPER_ADMIN") {
    res.status(403).json({ error: "No tienes acceso a esta sección." });
    return;
  }
  next();
};

export function currentUser(res: Response): AuthUser {
  return res.locals.user as AuthUser;
}
