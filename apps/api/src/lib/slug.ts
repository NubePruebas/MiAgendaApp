import { prisma } from "../db";

/** Convierte un nombre de negocio en un slug: "Estética Mariana" -> "estetica-mariana". */
export function slugify(input: string): string {
  const base = input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

  return base || "negocio";
}

/** Devuelve un slug libre; si ya existe agrega un sufijo numérico. */
export async function uniqueSlug(desired: string): Promise<string> {
  const base = slugify(desired);
  let candidate = base;

  for (let attempt = 2; attempt <= 100; attempt++) {
    const exists = await prisma.business.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!exists) return candidate;
    candidate = `${base}-${attempt}`;
  }

  throw new Error("No se pudo generar un enlace único para el negocio.");
}
