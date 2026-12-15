# MiAgendaApp

Plataforma de citas online para salones de belleza, barberías, uñas, spa y negocios similares. Cada negocio crea su cuenta, configura servicios y horarios, y recibe reservas desde su propia página pública.

## Estado

**Fase 1 completada:** esqueleto del monorepo, API con healthcheck, web con landing y PostgreSQL listo.

**Fase 2 completada:** esquema completo, migración inicial con restricción anti doble reserva, negocio demo y autenticación con roles.

**Fase 3 completada:** panel de administración con servicios, categorías, equipo, horarios, ausencias y perfil del negocio. Todas las rutas filtran por el negocio de la sesión.

**Fase 4 completada:** horario de apertura/cierre del negocio, motor de disponibilidad y API pública de consulta. Vista previa en el panel en `/admin/disponibilidad`.

**Fase 5 completada:** reserva pública de principio a fin, confirmación automática o con aprobación, enlace de cita y cancelación en línea hasta 24 h antes.

**Fase 6 completada:** agenda visual por profesional, cambios de estado operativos y reprogramación de citas.

**Fase 7 completada:** reseñas de clientes con moderación, galería de fotos del negocio y PWA instalable.

**Fase 8 completada:** panel de plataforma para super-admin con activación, suspensión y asignación de planes.

**Mejoras v1 completadas:** panel del profesional con acceso propio y alta de citas por teléfono, alta manual de citas desde la agenda para dueño y recepción, subida de fotos desde el dispositivo, recordatorios automáticos por WhatsApp y reprogramación desde el enlace del cliente.

**Compartir con QR:** cada negocio genera desde Inicio el código QR de su página de reservas, con opciones de imprimir cartel, compartir la imagen y descargarla en PNG.

Próximos pasos posibles: pagos en línea y recordatorios por correo/SMS.

📘 **Guía de uso con capturas:** [`docs/TUTORIAL.md`](docs/TUTORIAL.md) · [versión PDF](docs/TUTORIAL.pdf)

## Tecnologías

- **Monorepo:** npm workspaces
- **API:** Express 5 + Prisma + PostgreSQL + Zod (TypeScript)
- **Web:** React 19 + Vite + Tailwind CSS 4 + React Router
- **Compartido:** tipos y constantes en `@miagendaapp/shared`

## Requisitos

- Node.js 22 o superior
- Docker Desktop (para PostgreSQL)

## Empezar

```bash
npm install
npm run db:up
npm run dev
```

Abre http://localhost:5173

La API queda en http://localhost:3001 y su healthcheck en http://localhost:3001/api/health

Si el puerto 5173 está ocupado, Vite usa el siguiente (5174, 5175…).

### Probar desde un teléfono en la misma red Wi-Fi

1. En la PC, ejecuta `ipconfig` y anota la **dirección IPv4** (por ejemplo `192.168.1.50`).
2. En el teléfono abre `http://192.168.1.50:5174` (usa el puerto que muestre Vite).
3. Si no carga, permite **Node.js** en el Firewall de Windows para redes privadas.
4. La API y las imágenes pasan por el mismo origen, así que login, citas y fotos funcionan igual que en la PC.

Para clientes reales fuera de la red, publica la app con HTTPS y define `APP_URL` con esa dirección; los enlaces de cita y los recordatorios usarán esa URL.

## Publicar en esta PC (dominio HTTPS gratuito)

Para dejar la app **como si estuviera desplegada**, con un dominio HTTPS real y sin tocar el módem:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\deploy.ps1
```

El script enciende la base, aplica migraciones, compila, abre un túnel de Cloudflare y arranca la app en modo producción **sin ventanas de consola**. Al terminar imprime la URL pública, por ejemplo `https://algo-random.trycloudflare.com`.

- Un **supervisor oculto** mantiene vivos la API y el túnel, y los reinicia solo si se caen. Cerrar cualquier ventana de `cmd` ya no apaga la app.
- Esa URL **cambia cada vez que se reinicia el túnel** (modo gratuito sin cuenta). El supervisor actualiza `APP_URL` solo.
- Arranca al iniciar sesión con el acceso directo **MiAgendaApp** de la carpeta de Inicio.
- Para apagarla: `powershell -ExecutionPolicy Bypass -File scripts\stop.ps1`.
- Para respaldar base y fotos: `powershell -ExecutionPolicy Bypass -File scripts\backup.ps1`.
- Para programar respaldo diario y monitoreo con aviso por correo: `powershell -ExecutionPolicy Bypass -File scripts\setup-tasks.ps1`.
- Para comprobar que un respaldo se puede restaurar: `powershell -ExecutionPolicy Bypass -File scripts\restore.ps1 -BackupDir backups\FECHA`.
- Actividad del supervisor: `.tools\supervisor.log`.

Guía completa (dominio propio, arranque automático, respaldos y checklist de producción): [`docs/DEPLOY.md`](docs/DEPLOY.md).

### Migrar a Ubuntu Server en VirtualBox

Para dejar la app en una VM Ubuntu encendida como servidor (systemd, respaldos y monitoreo automáticos): [`deploy/ubuntu/README.md`](deploy/ubuntu/README.md).

```bash
sudo bash deploy/ubuntu/install.sh
```

### Variables opcionales (API)

| Variable | Para qué |
|---|---|
| `APP_URL` | URL pública usada en los enlaces de recordatorios (por defecto `http://localhost:5173`) |
| `WHATSAPP_API_TOKEN` | Token de WhatsApp Cloud API (Meta) |
| `WHATSAPP_PHONE_NUMBER_ID` | ID del número emisor de WhatsApp Cloud API |

Sin las dos variables de WhatsApp, los recordatorios quedan pendientes para envío manual desde el panel.

## Cuentas de ejemplo (demo)

| Quién | Correo | Contraseña |
|---|---|---|
| Dueña del negocio demo | `mariana@miagendaapp.local` | `DemoMiAgenda2026!` |
| Recepción | `recepcion@miagendaapp.local` | `DemoMiAgenda2026!` |
| Profesional (Paola) | `paola@miagendaapp.local` | `DemoMiAgenda2026!` |
| Profesional (Diego) | `diego@miagendaapp.local` | `DemoMiAgenda2026!` |

El negocio demo es **Estética Mariana** (slug `estetica-mariana`) con servicios, equipo, horarios, clientes y citas de ejemplo.

La contraseña demo se puede cambiar con la variable `DEMO_PASSWORD`. El super-admin solo se crea si defines `SUPER_ADMIN_EMAIL` y `SUPER_ADMIN_PASSWORD`; no hay contraseña por defecto.

Para dejar la demo como nueva después de que la usen los clientes:

```bash
npm run db:reset-demo -w @miagendaapp/api
```

Sin confirmación solo muestra lo que haría. Para ejecutarlo de verdad:

```bash
CONFIRM_RESET_DEMO=1 npm run db:reset-demo -w @miagendaapp/api
```

En Ubuntu se ejecuta sola cada domingo a las 04:00 (ver `deploy/ubuntu/README.md`).

## Autenticación

- Sesión con cookie httpOnly; el token se guarda hasheado (SHA-256).
- Contraseñas con `scrypt` y salt aleatorio.
- Roles: `OWNER`, `RECEPTION`, `STAFF`, `SUPER_ADMIN`.
- Auto-registro de negocios en `POST /api/auth/register`.
- Panel del negocio protegido en `/admin`; landing en `/`.
- Panel de plataforma en `/super-admin`, solo para `SUPER_ADMIN`.

## Panel de administración (Fase 3)

Rutas del panel: `/admin` (inicio), `/admin/agenda`, `/admin/servicios`, `/admin/equipo`, `/admin/horarios`, `/admin/disponibilidad`, `/admin/resenas`, `/admin/fotos`, `/admin/recordatorios` y `/admin/configuracion`. Los profesionales con acceso entran a `/staff`.

API bajo `/api/admin`, siempre acotada al negocio de la sesión:

| Recurso | Endpoints |
|---|---|
| Negocio | `GET/PATCH /api/admin/business` |
| Horario del negocio | `GET/PUT /api/admin/business-hours` |
| Categorías | `GET/POST /api/admin/categories`, `PATCH/DELETE /api/admin/categories/:id` |
| Servicios | `GET/POST /api/admin/services`, `PATCH/DELETE /api/admin/services/:id` |
| Equipo | `GET/POST /api/admin/staff`, `PATCH/DELETE /api/admin/staff/:id` |
| Acceso del profesional | `PUT/DELETE /api/admin/staff/:id/access` |
| Horario | `GET/PUT /api/admin/staff/:id/schedule` |
| Ausencias | `GET/POST /api/admin/staff/:id/time-off`, `DELETE /api/admin/staff/:id/time-off/:timeOffId` |
| Citas | `GET /api/admin/appointments/pending`, `GET /api/admin/appointments/availability?date=…&serviceIds=…`, `POST /api/admin/appointments`, `PATCH /api/admin/appointments/:id/status`, `PATCH /api/admin/appointments/:id/reschedule` |
| Agenda | `GET /api/admin/agenda?date=YYYY-MM-DD&staffId=…`, `GET /api/admin/agenda/availability?date=…&appointmentId=…` |
| Reseñas | `GET /api/admin/reviews`, `PATCH/DELETE /api/admin/reviews/:id` |
| Fotos | `GET/POST /api/admin/photos`, `POST /api/admin/photos/upload`, `PATCH/DELETE /api/admin/photos/:id` |
| Recordatorios | `GET /api/admin/reminders`, `POST /api/admin/reminders/:id/send`, `POST /api/admin/reminders/:id/mark-sent` |

El dueño edita; recepción solo consulta. Los borrados con datos históricos se bloquean y se sugiere archivar/desactivar.

### Perfil del negocio

La pantalla `/admin/configuracion` incluye logo, color de acento, datos de contacto y redes sociales:

- Logo desde archivo PNG, JPG o WebP (hasta 2 MB). El navegador lo ajusta a 512 px, se guarda en `apps/api/uploads/logos` y se sirve desde `/uploads/...`. También se puede usar una URL externa.
- WhatsApp, Instagram, Facebook, TikTok y sitio web. Se acepta el usuario con `@` o la URL completa; aparecen como botones en la página pública y en la cita.
- Si WhatsApp queda vacío, se usa el teléfono del negocio.
- Al cambiar o quitar un logo subido, se borra el archivo anterior.

En producción conviene sustituir el almacenamiento local por un servicio de objetos (S3, R2, etc.) si la API corre en varias instancias.

Cada negocio decide si las citas se confirman automáticamente o quedan pendientes, y cada servicio puede exigir aprobación sin importar el modo general. Las citas pendientes bloquean el horario hasta que el dueño las confirme o rechace desde el inicio del panel.

## Disponibilidad (Fase 4)

El negocio define su horario de apertura y cierre por día; cada profesional tiene su turno dentro de ese horario. El motor calcula huecos de 15 minutos respetando descansos, ausencias, citas existentes y la ventana de reserva (1 hora a 30 días).

| Endpoint público | Qué devuelve |
|---|---|
| `GET /api/public/b/:slug` | Datos públicos del negocio y su horario |
| `GET /api/public/b/:slug/services` | Catálogo activo |
| `GET /api/public/b/:slug/staff?serviceIds=…` | Profesionales que pueden realizar esos servicios |
| `GET /api/public/b/:slug/availability?serviceIds=…&date=YYYY-MM-DD&staffId=…` | Huecos disponibles (15 min) |
| `GET /api/public/b/:slug/reviews` | Reseñas publicadas, promedio y total |

Las horas se calculan en la zona horaria del negocio. La vista previa está en `/admin/disponibilidad`.

## Agenda (Fase 6)

La agenda del panel vive en `/admin/agenda`. Muestra una columna por profesional con la línea de tiempo del día, respetando el horario del negocio, los turnos y las ausencias.

- Navegación por día, filtro por profesional y contadores por estado.
- Cambios de estado: pendiente → confirmada/cancelada; confirmada → completada/cancelada/no asistió.
- Reprogramación con las mismas reglas de disponibilidad, excluyendo la cita que se está moviendo para que no se bloquee a sí misma.
- Dueño y recepción pueden operar la agenda; la configuración del negocio sigue siendo solo del dueño.

## Panel del profesional

Cada profesional puede tener una cuenta con rol `STAFF` ligada a su registro de equipo. El dueño crea o pausa ese acceso desde **Equipo → Acceso**.

API bajo `/api/staff` (solo para el profesional autenticado):

| Endpoint | Qué hace |
|---|---|
| `GET /api/staff/profile` | Datos del negocio y servicios que realiza |
| `GET /api/staff/agenda?date=YYYY-MM-DD` | Su agenda del día |
| `GET /api/staff/availability?date=…&serviceIds=…` | Huecos reales, sin la anticipación mínima de 1 hora |
| `POST /api/staff/appointments` | Registra una cita tomada por teléfono |
| `PATCH /api/staff/appointments/:id/status` | Confirma, completa, cancela o marca no-show |
| `PATCH /api/staff/appointments/:id/reschedule` | Mueve la cita a otro hueco |

La vista vive en `/staff`. Un profesional no puede operar citas de otros ni editar catálogo, horarios o configuración.

## Recordatorios

La API genera un `Reminder` por cada cita confirmada según `remindersEnabled` y `reminderHoursBefore` del negocio. Un ciclo cada 10 minutos:

1. Crea los recordatorios que faltan.
2. Omite los de citas canceladas, completadas o no-show.
3. Envía por WhatsApp Cloud API si existen `WHATSAPP_API_TOKEN` y `WHATSAPP_PHONE_NUMBER_ID`.
4. Si no hay credenciales, los deja `PENDING` con enlace `wa.me` para envío manual.

La pantalla `/admin/recordatorios` muestra resumen, mensaje prellenado, enlace de WhatsApp, “marcar enviado” y envío automático cuando está configurado. `APP_URL` se usa para el enlace del cliente dentro del mensaje.

## Reserva pública (Fase 5)

La página pública vive en `/b/:slug`. El cliente elige servicios, profesional (o “cualquiera disponible”), fecha y hora, y confirma como invitado con nombre y teléfono. El enlace de la cita confirmada es `/cita/:token`.

| Endpoint público | Qué hace |
|---|---|
| `POST /api/public/b/:slug/appointments` | Crea la cita y devuelve su token |
| `GET /api/public/appointments/:token` | Consulta la cita sin cuenta |
| `POST /api/public/appointments/:token/cancel` | Cancela hasta 24 h antes |
| `GET /api/public/appointments/:token/availability?date=…` | Huecos para reprogramar, excluyendo la propia cita |
| `POST /api/public/appointments/:token/reschedule` | Cambia fecha y hora conservando al profesional |

Al confirmar se vuelve a validar el hueco y la restricción de PostgreSQL evita solapes. La cita guarda una foto de los servicios, precios y duración. Si el negocio o algún servicio requieren aprobación, queda `PENDING` y bloquea el horario hasta que el dueño responda. La pantalla de la cita incluye un botón de WhatsApp con mensaje prellenado.

## Reseñas y fotos (Fase 7)

- Solo se puede reseñar una cita con estado `COMPLETED` y una sola vez por cita.
- Las reseñas nuevas quedan pendientes; el dueño las publica u oculta desde `/admin/resenas` (también puede eliminarlas).
- La página pública muestra promedio, total y hasta 30 reseñas publicadas, con nombre abreviado del cliente.
- Las fotos se administran en `/admin/fotos`: se pueden subir archivos PNG/JPG/WebP de hasta 2 MB o pegar enlaces, con descripción y orden. La galería aparece en la página pública.
- `POST /api/public/appointments/:token/review` recibe `rating` (1–5) y `comment` opcional.

## Uso desde el teléfono

La interfaz es responsive y está optimizada para operarse desde el celular:

- Barra inferior fija en móvil con Inicio, Agenda, Avisos, Equipo y Menú; el menú completo conserva el resto de secciones.
- Agenda en tarjetas por hora en pantallas chicas (confirmar, completar, no asistió, llamar y WhatsApp) y línea de tiempo por profesional desde tablet.
- Formularios y modales apilados, botones con altura táctil mínima y respeto por el área segura del dispositivo.

## PWA (Fase 7)

- Manifest en `/manifest.webmanifest` con iconos 192, 512 y maskable, color de tema y modo `standalone`.
- Service worker en `/sw.js`: la navegación va siempre a la red (así un despliegue nuevo se ve al instante) y los recursos estáticos usan stale-while-revalidate. La API y las fotos subidas nunca se cachean.
- El service worker y el manifiesto se sirven con `Cache-Control: no-cache` y se registran con `updateViaCache: "none"`, para que el navegador no se quede con una versión vieja.
- El service worker se registra solo en producción (`vite build` + `npm start`).
- Cuando el navegador lo permite, aparece un botón flotante para instalar la app; se puede descartar.

## Super-admin (Fase 8)

El panel de plataforma vive en `/super-admin` y solo es accesible con el rol `SUPER_ADMIN`.

- Resumen de negocios: total, activos, suspendidos y en plan Pro.
- Búsqueda por nombre, slug o dueño y filtro por estado.
- Cada negocio muestra dueño, contacto, fecha de alta y conteos de equipo, servicios y citas.
- Cambio de plan `FREE`/`PRO` y suspensión/reactivación con confirmación.

| Endpoint | Qué hace |
|---|---|
| `GET /api/super-admin/businesses` | Lista de negocios con resumen y conteos |
| `PATCH /api/super-admin/businesses/:id` | Cambia `status` (`ACTIVE`/`SUSPENDED`) y/o `plan` (`FREE`/`PRO`) |

Suspender un negocio bloquea su página pública (responde 404) y el panel de su equipo (responde 403 con aviso de suspensión). El dueño sigue pudiendo iniciar sesión para ver el estado de su cuenta, pero no operar la agenda. El super-admin inicia sesión en `/login` y se le redirige automáticamente a `/super-admin`.

## Base de datos

La cita se guarda en UTC (`timestamptz`). La tabla `Appointment` tiene una restricción de exclusión de PostgreSQL (`appointment_no_overlap`) que impide dos citas solapadas del mismo profesional; las citas canceladas o con no-show liberan el horario.

## Checklist para pruebas con personas reales

**Cliente (teléfono)**
- Abrir el enlace del negocio, elegir servicios, profesional, fecha y hora.
- Reservar como invitado y abrir el enlace de la cita.
- Cambiar fecha/hora desde el enlace y confirmar.
- Cancelar una cita con más de 24 h y revisar el mensaje.

**Dueño (PC y teléfono)**
- Entrar a `/admin`, revisar Inicio y la agenda del día.
- Crear un profesional y darle acceso desde **Equipo → Dar acceso**.
- Configurar horario, servicios, fotos, recordatorios y datos del negocio.
- Registrar una cita telefónica con **+ Nueva cita** en la agenda.
- Confirmar/completar/cancelar citas desde la agenda.

**Recepción (PC y teléfono)**
- Entrar a `/admin` y operar la agenda.
- Registrar una cita telefónica con **+ Nueva cita** y confirmar que queda con origen Mostrador.
- Confirmar que puede ver catálogo, equipo y configuración en solo lectura (sin botones de edición).
- Enviar o marcar recordatorios.

**Profesional (teléfono)**
- Entrar a `/login` con su correo y caer en `/staff`.
- Ver solo su agenda y cambiar estados.
- Registrar una cita por teléfono y moverla.

**Plataforma**
- Entrar como super-admin, revisar negocios y probar suspender/reactivar un negocio de prueba.

## Pruebas y CI

```bash
npm test           # unitarias (no necesitan base de datos)
npm run typecheck  # tipos en api, web y shared
npm run build      # compila la web
```

Las pruebas de integración cubren registro/login, aislamiento entre negocios, reserva pública, cancelación, restablecimiento de contraseña y limpieza de sesiones. Necesitan una base **aparte** (nunca la de producción):

```bash
# una sola vez
docker exec miagendaapp-db psql -U miagendaapp -d postgres -c "CREATE DATABASE miagendaapp_test"
$env:DATABASE_URL="postgresql://miagendaapp:miagendaapp@localhost:5434/miagendaapp_test?schema=public"
npm run db:deploy

# cada vez que quieras correrlas
$env:TEST_DATABASE_URL="postgresql://miagendaapp:miagendaapp@localhost:5434/miagendaapp_test?schema=public"
npm test
```

Sin `TEST_DATABASE_URL` las de integración se omiten y el resto sigue corriendo.

El flujo de GitHub Actions (`.github/workflows/ci.yml`) se ejecuta en cada push o pull request a `development` y `production`: instala dependencias, genera Prisma, aplica las migraciones en un PostgreSQL temporal, corre typecheck, pruebas y build.

## Ramas

| Rama | Uso |
|---|---|
| `development` | Todo el trabajo nuevo. Es la rama por defecto del repositorio. |
| `production` | Código estable y probado, listo para publicar. |

Se desarrolla en `development`; cuando algo está validado se pasa a `production` (merge completo o copiando solo el commit necesario) y se despliega desde ahí. La app publicada no cambia hasta que se haga ese paso y se reinicie la API.

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Levanta API y web a la vez |
| `npm run build` | Compila la web para producción |
| `npm start` | Arranca la API (sirve la web compilada si existe) |
| `npm run typecheck` | Revisa tipos en todos los paquetes |
| `npm test` | Pruebas unitarias y de integración (si hay `TEST_DATABASE_URL`) |
| `npm run db:up` | Enciende PostgreSQL en Docker |
| `npm run db:down` | Apaga PostgreSQL |
| `npm run db:migrate` | Crea/aplica migraciones de Prisma (desarrollo) |
| `npm run db:deploy` | Aplica migraciones pendientes (producción, sin borrar datos) || `npm run db:seed` | Carga datos de ejemplo |
| `scripts\backup.ps1` | Respalda base y fotos (con verificación y retención) |
| `scripts\restore.ps1` | Restaura un respaldo en una base temporal o real |
| `scripts\monitor.ps1` | Comprueba la app y avisa por correo si falla |
| `scripts\setup-tasks.ps1` | Crea las tareas de respaldo diario y monitoreo |
| `npm run db:studio` | Abre Prisma Studio |

## Estructura

```
miagendaapp/
├─ apps/
│  ├─ api/          Express + Prisma
│  └─ web/          React + Vite
├─ packages/
│  └─ shared/       Tipos y constantes compartidas
├─ docker-compose.yml
└─ tsconfig.base.json
```

## Base de datos local

PostgreSQL escucha en el puerto **5434** para no chocar con otros proyectos.

```
postgresql://miagendaapp:miagendaapp@localhost:5434/miagendaapp
```
