# Despliegue en Windows (PC propia) y dominio HTTPS gratuito

Esta guía deja MiAgendaApp corriendo **como en producción** en una PC con Windows, con un dominio HTTPS real y sin abrir puertos en el módem.

La app es un solo proceso: la API (`puerto 3001`) sirve también la web compilada y las fotos subidas. Solo hace falta PostgreSQL (Docker) y un túnel HTTPS delante.

---

## 1. Modo prueba: dominio gratuito con Cloudflare Tunnel

Ideal para enseñar la app a personas reales hoy mismo.

```powershell
powershell -ExecutionPolicy Bypass -File scripts\deploy.ps1
```

El script:

1. Descarga `cloudflared` en `.tools\` si no existe.
2. Detiene instancias anteriores.
3. Enciende PostgreSQL (`docker compose up -d db`).
4. Aplica migraciones con `prisma migrate deploy` (no borra datos).
5. Compila la web (`npm run build`).
6. Abre un túnel HTTPS y obtiene una URL `https://algo-random.trycloudflare.com`.
7. Escribe esa URL en `APP_URL` (dentro de `apps/api/.env`).
8. Arranca la app en modo producción y espera a que responda.

Al final imprime algo así:

```text
MiAgendaApp está publicada.
  Página pública:  https://algo-random.trycloudflare.com/b/estetica-mariana
  Login:          https://algo-random.trycloudflare.com/login
  Panel:          https://algo-random.trycloudflare.com/admin
```

**Importante:** en el modo gratuito sin cuenta, la URL **cambia cada vez que se reinicia el túnel**. Es perfecta para pruebas, no para dejarla fija con clientes.

Para apagar:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\stop.ps1
```

La base de datos sigue encendida. Para apagarla también: `npm run db:down`.

### Por qué HTTPS es obligatorio

Con `NODE_ENV=production` la cookie de sesión se marca `secure`. Si abres la app por `http://` (incluida la IP local), el navegador **no guarda la sesión** y el login parece fallar. Con el túnel HTTPS funciona normalmente.

### Si Cloudflare responde 429

El modo gratuito limita cuántos túneles se crean por IP. El script reintenta hasta 3 veces. Si aun así falla, espera unos minutos y vuelve a ejecutarlo. No afecta a la app ni a la base de datos.

---

## 2. Modo estable: dominio propio con Cloudflare Tunnel

Para una URL fija (`https://agenda.tudominio.com`):

1. Crea una cuenta gratuita en Cloudflare y agrega tu dominio (los DNS quedan en Cloudflare).
2. Instala `cloudflared` como servicio o crea el túnel desde el panel de Cloudflare Zero Trust.
3. Apunta el túnel a `http://127.0.0.1:3001`.
4. Publica el hostname `agenda.tudominio.com` sobre ese túnel.
5. En `apps/api/.env`:
   ```env
   NODE_ENV=production
   APP_URL=https://agenda.tudominio.com
   ```
6. Reinicia la app (`scripts\stop.ps1` y luego el arranque de producción).

Ventajas: sin abrir puertos, sin IP fija, certificado HTTPS automático y funciona detrás de CGNAT.

### Alternativa: dominio propio + Caddy

Si prefieres abrir los puertos 80/443 en el router y redirigirlos a la PC:

```caddyfile
agenda.tudominio.com {
  reverse_proxy 127.0.0.1:3001
}
```

Caddy obtiene y renueva el certificado solo. Requiere IP pública fija o DNS dinámico.

---

## 3. Arranque automático sin ventanas (Windows)

> **Por qué:** si la app se lanza desde una ventana de `cmd`, Windows la ata a esa consola. Al cerrar la ventana, el sistema termina también el proceso (npm → node) y la app se cae. Por eso ahora se usa un supervisor oculto.

Esta PC ya quedó configurada así:

- `scripts\start-hidden.vbs` lanza `scripts\run-hidden.ps1` **sin ninguna ventana**.
- El supervisor mantiene vivos la API y el túnel, actualiza `APP_URL` cuando cambia la URL y reinicia lo que se caiga.
- Hay un acceso directo **`MiAgendaApp`** en la carpeta de **Inicio** de Windows (`shell:startup`), así arranca solo al iniciar sesión.
- Registro de actividad: `.tools\supervisor.log`.

Para arrancarlo a mano: doble clic en `scripts\start-hidden.vbs`.
Para detenerlo: `powershell -ExecutionPolicy Bypass -File scripts\stop.ps1`.

También puedes usar el **Programador de tareas** con la misma acción:

1. “Crear tarea básica” → Nombre: `MiAgendaApp`.
2. Desencadenador: **Al iniciar sesión**.
3. Acción: **Iniciar un programa**.
   - Programa: `C:\Windows\System32\wscript.exe`
   - Argumentos: `"C:\Proyectos\miagendaapp\scripts\start-hidden.vbs"`
4. En Docker Desktop, activa “Start Docker Desktop when you sign in”.

**Límite de este modo:** arranca cuando el usuario inicia sesión. Si el equipo se reinicia y nadie entra, la app no levanta. Para un servidor de verdad usa un **servicio de Windows** (NSSM/WinSW) o, mejor, el despliegue Linux con `systemd` (sección 7).

Para producción estable, cambia el túnel rápido por el túnel con nombre de la sección 2; así la URL no cambia en cada arranque.

---

## 4. Respaldos

```powershell
powershell -ExecutionPolicy Bypass -File scripts\backup.ps1
```

Guarda en `backups\AAAA-MM-DD-HHmmss\`:

- `miagendaapp.dump`: respaldo completo de PostgreSQL (formato `pg_dump -Fc`).
- `uploads\`: logos, fotos de galería y fotos de profesionales.
- `manifest.txt`: fecha, tamaño y huella SHA-256 para comprobar que no se corrompió.

Opciones útiles:

```powershell
# Conservar 30 días en vez de 14
powershell -ExecutionPolicy Bypass -File scripts\backup.ps1 -KeepDays 30

# Copiar además a otro disco, USB o carpeta de OneDrive
powershell -ExecutionPolicy Bypass -File scripts\backup.ps1 -CopyTo "D:\RespaldosMiAgenda"
```

- El script **verifica** que el respaldo tenga contenido y calcula su huella.
- Si usas `-CopyTo`, comprueba que la copia externa sea idéntica.
- Borra los respaldos más viejos que `KeepDays`, pero **nunca** borra el más reciente.

### Respaldo automático

```powershell
powershell -ExecutionPolicy Bypass -File scripts\setup-tasks.ps1
```

Crea la tarea **MiAgendaApp-Backup**, que corre todos los días a las **03:00**. Si quieres copia fuera del equipo:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\setup-tasks.ps1 -BackupCopyTo "D:\RespaldosMiAgenda"
```

> Las tareas usan tu usuario de Windows y necesitan la sesión iniciada. Si la PC está apagada a las 03:00, Windows la ejecuta al volver a encender (`StartWhenAvailable`).

### Probar que el respaldo sirve (sin tocar la base real)

```powershell
powershell -ExecutionPolicy Bypass -File scripts\restore.ps1 -BackupDir backups\FECHA
```

Restaura en una base temporal `miagendaapp_restore_check`, verifica la huella y muestra cuántos negocios y citas recuperó. Así sabes que el respaldo sirve **antes** de necesitarlo.

### Restaurar de verdad

```powershell
powershell -ExecutionPolicy Bypass -File scripts\stop.ps1
powershell -ExecutionPolicy Bypass -File scripts\restore.ps1 -BackupDir backups\FECHA -TargetDatabase miagendaapp -Force
```

Para devolver también fotos y logos: agrega `-RestoreUploads -Force`.

> **Importante:** guarda una copia de los respaldos **fuera de esta PC** (otro disco, USB o nube). Un respaldo que solo vive en el mismo equipo no protege contra un fallo del disco.

---

## 4.1 Monitoreo

```powershell
powershell -ExecutionPolicy Bypass -File scripts\setup-tasks.ps1
```

Crea la tarea **MiAgendaApp-Monitor**, que cada **5 minutos** comprueba:

- La API local: `http://127.0.0.1:3001/api/health`.
- La URL pública configurada en `APP_URL`.

Si falla **dos veces seguidas**, envía un correo a la cuenta SMTP configurada. Cuando se recupera, manda otro aviso. Hay un máximo de un aviso por hora para no saturar.

Prueba manual del aviso:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\monitor.ps1 -TestAlert
```

Registro: `.tools\monitor.log`.

**Límite importante:** si la PC está apagada, sin internet o se cae la luz, este monitor no puede avisar (porque vive en la misma PC). Para cubrir ese caso, usa un servicio externo gratuito como **UptimeRobot**:

1. Crea una cuenta en `uptimerobot.com`.
2. Agrega un monitor HTTP a `https://TU-URL/api/health`.
3. Configura el aviso por correo cada 5 minutos.
4. Verifica que el estado sea “Up”.

Así, si la PC completa se cae, el aviso llega desde fuera.

---

## 4.2 URL fija con Tailscale Funnel

Objetivo: dejar de usar la URL aleatoria de Cloudflare y tener siempre `https://miagenda.TU-TAILNET.ts.net`, sin dominio propio ni abrir puertos.

**Requisito:** una cuenta de Tailscale (gratis para uso personal). Tailscale ya está instalado en esta PC, pero falta iniciar sesión.

1. Abre Tailscale y **conecta** la PC (`tailscale up`).
2. En el panel de Tailscale (`login.tailscale.com`), entra a **DNS** y activa **HTTPS certificates**.

### 4.3 Por qué todavía no está activo

Esta URL estable se cambia junto con la migración a Ubuntu Server (más adelante). Reiniciar el túnel hoy cambiaría la URL que ya usan tus pruebas, y el QR impreso dejaría de servir.

Cuando toque el cambio:

1. Detén el túnel de Cloudflare (`scripts\stop.ps1`).
2. Publica la API con Funnel: `tailscale funnel --bg 3001`.
3. Lee la URL con `tailscale funnel status`.
4. Escribe esa URL en `APP_URL` dentro de `apps/api/.env` y reinicia la app.
5. Imprime el QR **solo después** de confirmar que la URL nueva abre desde un teléfono con datos móviles.

> Tailscale Funnel entrega un subdominio `*.ts.net`, no un dominio propio. Para marca propia más adelante se puede pasar a Cloudflare Tunnel con dominio comprado.

---

## 5. Actualizar la app

En la PC servidor:

```powershell
git pull
npm ci
powershell -ExecutionPolicy Bypass -File scripts\deploy.ps1
```

`deploy.ps1` aplica migraciones y recompila. Si el túnel gratuito cambia de URL, el script actualiza `APP_URL` solo.

---

## 6. Antes de abrir al público

- [ ] Cambiar la contraseña de PostgreSQL (hoy es `miagendaapp` de ejemplo) y actualizar `DATABASE_URL`.
- [ ] Confirmar que el puerto `5434` escucha solo en `127.0.0.1` (`docker compose ps`).
- [ ] Usar un dominio propio con túnel con nombre (URL fija).
- [ ] Definir `SUPER_ADMIN_EMAIL` y `SUPER_ADMIN_PASSWORD` fuertes.
- [ ] Programar respaldos diarios y probar una restauración.
- [ ] Configurar `WHATSAPP_API_TOKEN` y `WHATSAPP_PHONE_NUMBER_ID` si se quieren recordatorios automáticos.
- [ ] Decidir si la demo publica queda activa y cambiar `DEMO_PASSWORD`
      (en Ubuntu se restablece sola cada domingo; ver `deploy/ubuntu/README.md`).
- [ ] Revisar `docs/TUTORIAL.md` para el flujo de cada rol.

---

## 7. Migrar a Ubuntu Server (VirtualBox)

La guía paso a paso para dejar la app en una VM Ubuntu con systemd, respaldos
automáticos, monitoreo y migración de los datos actuales está en
[`deploy/ubuntu/README.md`](../deploy/ubuntu/README.md).

Incluye:

- Crear la VM (4 vCPU, 8 GB, 120 GB, red puente).
- Instalar todo con `sudo bash deploy/ubuntu/install.sh`.
- Migrar la base desde el respaldo de Windows y las fotos.
- Restaurar sin riesgo con `deploy/ubuntu/restore.sh`.
- Configurar Tailscale Funnel cuando la VM ya esté estable.

> El instalador usa PostgreSQL 17 porque el respaldo actual viene de un servidor 17;
> un cliente `pg_dump` más viejo no puede leerlo.

## 8. Notas técnicas

- `apps/api/.env` no se versiona. Parte de `.env.production.example`.
- `apps/api/uploads/` no se versiona: respáldalo siempre.
- `npm start` ejecuta la API con `tsx` (TypeScript directo), por eso requiere las dependencias de desarrollo instaladas. Si quieres un servidor más liviano, se puede añadir una compilación de la API a JavaScript.
- La web se sirve desde `apps/web/dist`, generada por `npm run build`.
- El healthcheck es `GET /api/health` y devuelve `{ "status": "ok", "database": "up" }`.
