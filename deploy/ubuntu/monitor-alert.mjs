// Envia un aviso por correo usando el SMTP de un archivo de entorno.
// Uso: ENV_FILE=/etc/miagenda/api.env node monitor-alert.mjs "Asunto" "Cuerpo"
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const here = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(here, "..", "..");
const require = createRequire(path.join(appDir, "package.json"));
const nodemailer = require("nodemailer");

const envFile = process.env.ENV_FILE || "/etc/miagenda/api.env";

function readEnv() {
  try {
    return Object.fromEntries(
      readFileSync(envFile, "utf8")
        .split(/\r?\n/)
        .filter((line) => line && !line.startsWith("#") && line.includes("="))
        .map((line) => {
          const index = line.indexOf("=");
          let value = line.slice(index + 1).trim();
          if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
          return [line.slice(0, index).trim(), value];
        }),
    );
  } catch {
    return {};
  }
}

const [subject, body] = process.argv.slice(2);
const env = readEnv();

if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS || !env.SMTP_FROM) {
  console.log("SMTP no configurado; aviso no enviado.");
  process.exit(0);
}

const transporter = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: Number(env.SMTP_PORT ?? 465),
  secure: (env.SMTP_SECURE ?? "true") === "true",
  auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
});

try {
  await transporter.sendMail({
    from: env.SMTP_FROM,
    to: env.SMTP_USER,
    subject: subject || "Aviso de MiAgendaApp",
    text: body || "Sin detalle.",
  });
  console.log("Aviso enviado.");
} catch (error) {
  console.log("No se pudo enviar el aviso:", error instanceof Error ? error.message : error);
}
transporter.close();
