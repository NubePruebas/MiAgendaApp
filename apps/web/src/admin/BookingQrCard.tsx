import { useEffect, useState } from "react";
import { Banner } from "./ui";

type Props = {
  name: string;
  slug: string;
  logoUrl?: string | null;
  accentColor?: string;
};

/** Tarjeta para compartir la página de reservas con enlace y código QR. */
export function BookingQrCard({ name, slug, logoUrl, accentColor }: Props) {
  const [qr, setQr] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const url = `${origin}/b/${slug}`;
  const accent = accentColor || "#a21caf";
  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        // Se carga aparte para no engordar el paquete principal.
        const { default: QRCode } = await import("qrcode");
        const data = await QRCode.toDataURL(url, {
          errorCorrectionLevel: "M",
          margin: 2,
          width: 720,
          color: { dark: "#1c1917", light: "#ffffff" },
        });
        if (active) setQr(data);
      } catch {
        if (active) setError("No se pudo generar el código QR.");
      }
    })();
    return () => {
      active = false;
    };
  }, [url]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setError(null);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("No se pudo copiar. Selecciona el enlace y cópialo a mano.");
    }
  }

  async function share() {
    // En teléfono, comparte la imagen del QR (WhatsApp, etc.). Si no se puede, comparte el enlace.
    if (qr && typeof navigator.canShare === "function") {
      try {
        const blob = await (await fetch(qr)).blob();
        const file = new File([blob], `qr-reservas-${slug}.png`, { type: "image/png" });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: `Reservas de ${name}`,
            text: `Escanea este QR para reservar tu cita en ${name}`,
          });
          return;
        }
      } catch {
        // Si cancela o falla, seguimos con el enlace.
      }
    }
    if (navigator.share) {
      try {
        await navigator.share({ title: name, text: `Reserva tu cita en ${name}`, url });
        return;
      } catch {
        // El usuario canceló o no está disponible: seguimos con copiar.
      }
    }
    await copyLink();
  }

  function printPoster() {
    if (!qr) return;
    const win = window.open("", "_blank", "width=800,height=1000");
    if (!win) {
      setError("El navegador bloqueó la ventana de impresión. Permite las ventanas emergentes.");
      return;
    }
    const logo = logoUrl
      ? `<img src="${logoUrl}" alt="" style="max-height:80px;max-width:220px;object-fit:contain;margin:0 auto 18px;display:block" />`
      : "";
    win.document.write(`<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>Cartel de reservas · ${escapeHtml(name)}</title>
<style>
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; }
  body {
    font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
    margin: 0;
    color: #1c1917;
    background: #fff;
  }
  .poster {
    border: 4px solid ${accent};
    border-radius: 28px;
    padding: 48px 32px 40px;
    text-align: center;
    min-height: 245mm;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
  }
  h1 { font-size: 44px; margin: 0; letter-spacing: -1px; }
  h2 { font-size: 22px; margin: 0; color: #57534e; font-weight: 600; }
  .qr { width: 300px; height: 300px; margin: 26px 0 18px; }
  .url {
    font-family: Consolas, monospace;
    font-size: 15px;
    color: #57534e;
    word-break: break-all;
    max-width: 90%;
  }
  .hint { font-size: 17px; color: #44403c; max-width: 380px; margin: 0; }
  .badge {
    display: inline-block;
    background: ${accent};
    color: #fff;
    border-radius: 999px;
    padding: 10px 26px;
    font-size: 18px;
    font-weight: 700;
    margin-top: 8px;
    letter-spacing: 0.5px;
  }
  .foot { margin-top: auto; padding-top: 28px; font-size: 13px; color: #a8a29e; }
</style>
</head>
<body>
  <div class="poster">
    ${logo}
    <h2>${escapeHtml(name)}</h2>
    <h1>Reserva tu cita</h1>
    <p class="hint">Escanea este código con la cámara de tu teléfono y elige día y hora.</p>
    <img class="qr" src="${qr}" alt="Código QR para reservar" />
    <p class="url">${escapeHtml(url)}</p>
    <span class="badge">Escanea y reserva</span>
    <p class="foot">Hecho con MiAgendaApp</p>
  </div>
  <script>window.onload = function () { setTimeout(function () { window.print(); }, 300); };</script>
</body>
</html>`);
    win.document.close();
  }

  function downloadQr() {
    if (!qr) return;
    const link = document.createElement("a");
    link.href = qr;
    link.download = `qr-reservas-${slug}.png`;
    link.click();
  }

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-stone-500">Tu página pública</p>
          <h2 className="mt-1 text-lg font-semibold">Comparte tu QR y reservan solos</h2>
          <p className="mt-1 font-mono text-sm text-brand-700">/b/{slug}</p>
        </div>
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
        >
          Abrir →
        </a>
      </div>

      {error ? (
        <div className="mt-4">
          <Banner tone="error">{error}</Banner>
        </div>
      ) : null}

      <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className="mx-auto shrink-0 rounded-2xl border border-stone-200 bg-white p-3 sm:mx-0">
          {qr ? (
            <img src={qr} alt={`Código QR para reservar en ${name}`} className="size-40 sm:size-44" />
          ) : (
            <div className="grid size-40 animate-pulse place-items-center rounded-xl bg-stone-100 text-xs text-stone-400 sm:size-44">
              Generando QR…
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-sm text-stone-600">
            Imprímelo en recepción, pégalo en el espejo o mándalo por WhatsApp. Al escanearlo se abre tu página de
            reservas con el catálogo, los profesionales y los horarios disponibles.
          </p>
          <p className="mt-2 break-all rounded-lg bg-stone-50 px-3 py-2 font-mono text-xs text-stone-500">{url}</p>

          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={printPoster}
              disabled={!qr}
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-brand-700 px-4 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
            >
              Imprimir cartel
            </button>
            <button
              type="button"
              onClick={() => void share()}
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-stone-300 px-4 text-sm font-semibold text-stone-700 hover:bg-stone-50"
            >
              Compartir QR
            </button>
            <button
              type="button"
              onClick={() => void copyLink()}
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-stone-300 px-4 text-sm font-semibold text-stone-700 hover:bg-stone-50"
            >
              {copied ? "¡Copiado!" : "Copiar enlace"}
            </button>
            <button
              type="button"
              onClick={downloadQr}
              disabled={!qr}
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-stone-300 px-4 text-sm font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-60"
            >
              Descargar QR (PNG)
            </button>
          </div>

          {isLocal ? (
            <p className="mt-3 text-xs text-amber-700">
              Estás abriendo el panel en local. Este QR apuntará a <span className="font-mono">{origin}</span>, que no
              funciona desde otros teléfonos. Usa la URL pública (HTTPS) para un QR real.
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
