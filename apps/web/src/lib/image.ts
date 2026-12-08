/** Redimensiona una imagen en el navegador y la devuelve como data URL. */
export async function fileToImageDataUrl(file: File, maxSize = 512): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Selecciona un archivo de imagen.");
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error("La imagen supera los 8 MB.");
  }

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No se pudo procesar la imagen.");
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const png = canvas.toDataURL("image/png");
  // Si el PNG pesa demasiado (por ejemplo una foto), se usa JPEG con fondo blanco.
  if (png.length > 1_800_000) {
    const jpegCanvas = document.createElement("canvas");
    jpegCanvas.width = width;
    jpegCanvas.height = height;
    const jpegContext = jpegCanvas.getContext("2d");
    if (!jpegContext) throw new Error("No se pudo procesar la imagen.");
    jpegContext.fillStyle = "#ffffff";
    jpegContext.fillRect(0, 0, width, height);
    jpegContext.drawImage(canvas, 0, 0);
    return jpegCanvas.toDataURL("image/jpeg", 0.85);
  }
  return png;
}
