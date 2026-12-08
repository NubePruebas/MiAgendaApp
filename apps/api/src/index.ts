import { createApp } from "./app";
import { bootstrapSuperAdmin } from "./auth/bootstrap";
import { env } from "./env";
import { startReminderScheduler } from "./reminders/engine";

await bootstrapSuperAdmin();

createApp().listen(env.PORT, () => {
  console.log(`MiAgendaApp API en http://localhost:${env.PORT}`);
});

if (env.NODE_ENV !== "test") {
  startReminderScheduler();
}
