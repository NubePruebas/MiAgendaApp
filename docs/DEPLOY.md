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

Programa este comando a diario con el Programador de tareas. Los respaldos no se suben a Git (`.gitignore`).

### Restaurar la base

```powershell
docker exec -i miagendaapp-db pg_restore -U miagendaapp -d miagendaapp --clean --if-exists < backups\FECHA\miagendaapp.dump
```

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
- [ ] Revisar `docs/TUTORIAL.md` para el flujo de cada rol.

---

## 7. Notas técnicas

- `apps/api/.env` no se versiona. Parte de `.env.production.example`.
- `apps/api/uploads/` no se versiona: respáldalo siempre.
- `npm start` ejecuta la API con `tsx` (TypeScript directo), por eso requiere las dependencias de desarrollo instaladas. Si quieres un servidor más liviano, se puede añadir una compilación de la API a JavaScript.
- La web se sirve desde `apps/web/dist`, generada por `npm run build`.
- El healthcheck es `GET /api/health` y devuelve `{ "status": "ok", "database": "up" }`.
