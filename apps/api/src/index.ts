import { createApp } from "./app";
import { bootstrapSuperAdmin } from "./auth/bootstrap";
import { env } from "./env";

await bootstrapSuperAdmin();

createApp().listen(env.PORT, () => {
  console.log(`MiAgendaApp API en http://localhost:${env.PORT}`);
});
