import nodemailer, { type Transporter } from "nodemailer";
import { env } from "../env";
import { logger } from "./logger";

const RESET_SUBJECT = "Restablece tu contraseña de MiAgendaApp";

export const mailConfigured = Boolean(
  env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS && env.SMTP_FROM,
);

let transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    });
  }
  return transporter;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** Envía el enlace de recuperación. Lanza si SMTP no está configurado o falla. */
export async function sendPasswordResetEmail(input: {
  to: string;
  name: string;
  resetUrl: string;
  expiresMinutes: number;
}): Promise<void> {
  if (!mailConfigured) throw new Error("El correo saliente (SMTP) no está configurado.");

  const name = escapeHtml(input.name);
  const url = escapeHtml(input.resetUrl);
  const minutes = String(input.expiresMinutes);

  const text = [
    `Hola ${input.name},`,
    "",
    "Recibimos una solicitud para restablecer la contraseña de tu cuenta en MiAgendaApp.",
    `Abre este enlace para crear una nueva contraseña (vence en ${minutes} minutos):`,
    input.resetUrl,
    "",
    "Si no fuiste tú, ignora este correo: tu contraseña actual sigue funcionando.",
    "",
    "MiAgendaApp",
  ].join("\n");

  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#1c1917">
      <h2 style="margin:0 0 16px;font-size:22px">Restablece tu contraseña</h2>
      <p style="margin:0 0 12px">Hola ${name},</p>
      <p style="margin:0 0 16px">Recibimos una solicitud para restablecer la contraseña de tu cuenta en <strong>MiAgendaApp</strong>.</p>
      <p style="margin:0 0 24px">
        <a href="${url}" style="display:inline-block;background:#a21caf;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:bold">
          Crear nueva contraseña
        </a>
      </p>
      <p style="margin:0 0 12px;font-size:14px;color:#57534e">El enlace vence en ${minutes} minutos y solo se puede usar una vez.</p>
      <p style="margin:0 0 12px;font-size:14px;color:#57534e">Si no fuiste tú, ignora este correo: tu contraseña actual sigue funcionando.</p>
      <p style="margin:24px 0 0;font-size:12px;color:#78716c">MiAgendaApp</p>
    </div>
  `;

  await getTransporter().sendMail({
    from: env.SMTP_FROM,
    to: input.to,
    subject: RESET_SUBJECT,
    text,
    html,
  });

  logger.info({ to: input.to }, "Correo de recuperación enviado");
}
