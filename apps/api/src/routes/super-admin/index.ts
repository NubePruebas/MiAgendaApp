import { Router } from "express";
import { z } from "zod";
import type {
  SuperAdminBusiness,
  SuperAdminBusinessesResponse,
  SuperAdminSummary,
} from "@miagendaapp/shared";
import { prisma } from "../../db";
import { HttpError, parse } from "../../http";
import { requireSuperAdmin } from "../../auth/session";
import { paramOf } from "../admin/helpers";

export const superAdminRouter = Router();

superAdminRouter.use(requireSuperAdmin);

const businessSelect = {
  id: true,
  name: true,
  slug: true,
  status: true,
  plan: true,
  createdAt: true,
  email: true,
  phone: true,
  users: {
    where: { role: "OWNER" as const },
    select: { name: true, email: true },
    orderBy: { createdAt: "asc" as const },
    take: 1,
  },
  _count: { select: { staff: true, services: true, appointments: true } },
} as const;

type BusinessRow = {
  id: string;
  name: string;
  slug: string;
  status: "ACTIVE" | "SUSPENDED";
  plan: "FREE" | "PRO";
  createdAt: Date;
  email: string | null;
  phone: string | null;
  users: Array<{ name: string; email: string }>;
  _count: { staff: number; services: number; appointments: number };
};

function toSuperAdminBusiness(row: BusinessRow): SuperAdminBusiness {
  const owner = row.users[0] ?? null;
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    status: row.status,
    plan: row.plan,
    createdAt: row.createdAt.toISOString(),
    contactEmail: row.email,
    contactPhone: row.phone,
    owner,
    counts: {
      staff: row._count.staff,
      services: row._count.services,
      appointments: row._count.appointments,
    },
  };
}

function summarize(businesses: SuperAdminBusiness[]): SuperAdminSummary {
  return {
    total: businesses.length,
    active: businesses.filter((business) => business.status === "ACTIVE").length,
    suspended: businesses.filter((business) => business.status === "SUSPENDED").length,
    pro: businesses.filter((business) => business.plan === "PRO").length,
  };
}

superAdminRouter.get("/businesses", async (_req, res) => {
  const rows = await prisma.business.findMany({
    select: businessSelect,
    orderBy: { createdAt: "asc" },
  });

  const businesses = rows.map((row) => toSuperAdminBusiness(row as BusinessRow));
  const body: SuperAdminBusinessesResponse = { summary: summarize(businesses), businesses };
  res.json(body);
});

const updateSchema = z
  .object({
    status: z.enum(["ACTIVE", "SUSPENDED"]).optional(),
    plan: z.enum(["FREE", "PRO"]).optional(),
  })
  .refine((input) => input.status !== undefined || input.plan !== undefined, {
    message: "Indica qué quieres cambiar.",
  });

superAdminRouter.patch("/businesses/:id", async (req, res) => {
  const id = paramOf(req, "id");
  const input = parse(updateSchema, req.body);

  const exists = await prisma.business.findUnique({ where: { id }, select: { id: true } });
  if (!exists) throw new HttpError(404, "No encontramos ese negocio.");

  const row = await prisma.business.update({
    where: { id },
    data: {
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.plan !== undefined ? { plan: input.plan } : {}),
    },
    select: businessSelect,
  });

  res.json(toSuperAdminBusiness(row as BusinessRow));
});
