import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "../env";

export const UPLOADS_ROOT = path.resolve(process.cwd(), env.UPLOADS_DIR ?? "uploads");
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

export type DetectedImage = { ext: string; mime: string };

/** Valida el formato real por firma de archivo, no por extensión. */
export function detectImage(buffer: Buffer): DetectedImage | null {
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return { ext: "png", mime: "image/png" };
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: "jpg", mime: "image/jpeg" };
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { ext: "webp", mime: "image/webp" };
  }
  return null;
}

export function decodeDataUrl(value: string): Buffer {
  const base64 = value.slice(value.indexOf(",") + 1);
  return Buffer.from(base64, "base64");
}

export async function saveImage(buffer: Buffer, folder: "logos" | "photos", baseName: string): Promise<string> {
  const detected = detectImage(buffer);
  if (!detected) throw new Error("Formato de imagen no soportado.");

  const directory = path.join(UPLOADS_ROOT, folder);
  await mkdir(directory, { recursive: true });
  const safeBase = baseName.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40) || "imagen";
  const filename = `${safeBase}-${Date.now()}.${detected.ext}`;
  await writeFile(path.join(directory, filename), buffer);
  return `/uploads/${folder}/${filename}`;
}

/** Borra archivos locales; las URLs externas no se tocan. */
export async function removeLocalUpload(url: string | null | undefined): Promise<void> {
  if (!url || !url.startsWith("/uploads/")) return;
  const file = path.resolve(UPLOADS_ROOT, url.slice("/uploads/".length));
  if (!file.startsWith(`${UPLOADS_ROOT}${path.sep}`)) return;
  await unlink(file).catch(() => undefined);
}
