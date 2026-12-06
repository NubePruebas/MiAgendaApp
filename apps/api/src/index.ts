import { createApp } from "./app";
import { env } from "./env";

createApp().listen(env.PORT, () => {
  console.log(`MiAgendaApp API en http://localhost:${env.PORT}`);
});
