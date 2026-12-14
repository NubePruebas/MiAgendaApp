# Despliegue en Ubuntu Server (VirtualBox)

Guía para pasar MiAgendaApp de la PC con Windows a una máquina virtual Ubuntu Server
que queda encendida como servidor. Incluye instalación, migración de datos, respaldos,
monitoreo y actualizaciones.

> Tailscale Funnel se configura al final, cuando la VM ya funcione. Mientras tanto la
> URL de Cloudflare actual sigue sirviendo para las pruebas.

---

## 1. Crear la máquina virtual

En VirtualBox (versión reciente, con extensión pack instalado):

| Ajuste | Valor |
| --- | --- |
| Tipo / versión | Linux / Ubuntu (64-bit) |
| Memoria RAM | 8192 MB (8 GB) |
| Procesadores | 4 vCPU |
| Disco | 120 GB, VDI, asignación dinámica |
| Red | **Adaptador puente** (bridged) para que tenga IP propia en la red |
| Sistema | Ubuntu Server 24.04 LTS (instalación mínima) |

Notas:

- Con **adaptador puente** la VM recibe una IP de tu router (por ejemplo `192.168.1.50`)
  y puedes entrar por SSH desde la PC. Si no puedes usar puente, usa NAT y reenvía el
  puerto `3001` (y el `22` para SSH) en Configuración → Red → Avanzado → Reenvío de puertos.
- Anota la IP al terminar la instalación (`ip a`).
- Instala OpenSSH Server durante la instalación de Ubuntu.
- En el router, conviene reservar esa IP por MAC para que no cambie.

Después de instalar, actualiza y prepara lo básico:

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y git curl
```

---

## 2. Clonar e instalar la app

```bash
sudo mkdir -p /opt/miagenda
sudo chown "$USER":"$USER" /opt/miagenda
git clone https://github.com/NubePruebas/MiAgendaApp.git /opt/miagenda/app
cd /opt/miagenda/app
git checkout production   # o development si vas a probar cambios nuevos
sudo bash deploy/ubuntu/install.sh
```

El instalador hace todo esto:

1. Instala PostgreSQL, Node.js 24, rsync y utilidades.
2. Crea el usuario de sistema `miagenda` y las carpetas de datos.
3. Crea la base `miagendaapp` con contraseña aleatoria en `/etc/miagenda/api.env`.
4. Instala dependencias, genera Prisma, aplica migraciones y compila la web.
5. Instala y arranca los servicios systemd:
   - `miagenda-api.service` (API + web en el puerto 3001)
   - `miagenda-backup.timer` (respaldo diario a las 03:00)
   - `miagenda-monitor.timer` (monitoreo cada 5 minutos)
6. Espera a que `/api/health` responda y muestra la URL local.

Comprobaciones:

```bash
systemctl status miagenda-api --no-pager
curl http://127.0.0.1:3001/api/health
# {"status":"ok","database":"up"}

systemctl list-timers 'miagenda*'
journalctl -u miagenda-api -n 50 --no-pager
```

Abre la app desde la PC en `http://IP-DE-LA-VM:3001` para confirmar que responde.
Ojo: con `NODE_ENV=production` la cookie de sesión es `secure`, así que el login por
`http://` no se guarda. Para probar el login usa el túnel HTTPS de la sección 4.

---

## 3. Configurar correo y URL pública

Edita el entorno del servicio:

```bash
sudo nano /etc/miagenda/api.env
```

Agrega el SMTP de Gmail (contraseña de aplicación, no la normal):

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=soporte.web.jvela@gmail.com
SMTP_PASS=xxxxxxxxxxxxxxxx
SMTP_FROM="MiAgendaApp <soporte.web.jvela@gmail.com>"
```

Cuando tengas la URL definitiva (Tailscale u otra), ajusta:

```env
APP_URL=https://tu-url-publica
```

Aplica los cambios:

```bash
sudo systemctl restart miagenda-api
sudo /opt/miagenda/app/deploy/ubuntu/monitor.sh --test-alert
```

Debe llegar un correo "Prueba de monitoreo de MiAgendaApp".

---

## 4. Abrir el puerto en la VM (sin túnel)

Si todavía no tienes Tailscale y necesitas probar el login por HTTPS (la cookie es
`secure` en producción), usa un túnel rápido temporal desde la VM:

```bash
curl -fsSL -o /usr/local/bin/cloudflared \
  https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64
sudo chmod +x /usr/local/bin/cloudflared
cloudflared tunnel --url http://127.0.0.1:3001
```

Copia la URL `https://algo-random.trycloudflare.com` en `APP_URL`, reinicia la API y
pruébala desde el teléfono. Esa URL cambia al reiniciar el túnel: sirve para validar,
no para entregar el QR definitivo.

Solo si vas a probar por la red local (sin túnel):

```bash
sudo ufw allow OpenSSH
sudo ufw allow 3001/tcp
sudo ufw enable
```

Con Tailscale Funnel **no** hace falta abrir `3001` a la red; Funnel llega por localhost.

---

## 5. Migrar los datos desde Windows

Los datos actuales están en PostgreSQL dentro de Docker en la PC Windows.

### 5.1 Generar el respaldo en Windows

```powershell
cd C:\Proyectos\miagendaapp
powershell -ExecutionPolicy Bypass -File scripts\backup.ps1
```

Queda en `backups\AAAA-MM-DD-HHmmss\` (`miagendaapp.dump`, `uploads\`, `manifest.txt`).
Copia esa carpeta a la VM con `scp` (desde Windows):

```powershell
scp -r backups\2026-01-01-030000 usuario@IP-DE-LA-VM:/tmp/respaldo
```

### 5.2 Restaurar la prueba en la VM

Primero valida que el respaldo sirve, sin tocar la base real:

```bash
sudo bash /opt/miagenda/app/deploy/ubuntu/restore.sh /tmp/respaldo
```

Debe decir cuántos negocios, citas y usuarios recuperó y **no** modificar la base real.

### 5.3 Restauración real

Detén la app, restaura la base y las fotos:

```bash
sudo bash /opt/miagenda/app/deploy/ubuntu/restore.sh /tmp/respaldo \
  --target miagendaapp --force --uploads
```

Al final reinicia la API y comprueba el healthcheck. Entra con los usuarios reales y
revisa que citas, servicios, profesionales y fotos estén completos.

> Mientras migras, no uses la versión Windows y la VM al mismo tiempo con clientes:
> los datos nuevos se escribirían en bases distintas. Elige una y apaga la otra.

---

## 6. Respaldos automáticos

El timer corre todos los días a las 03:00 y guarda en `/var/backups/miagenda/`:

- `miagendaapp.dump` (PostgreSQL, formato custom)
- `uploads/` (logos y fotos)
- `manifest.txt` (fecha, tamaño y SHA-256)

Prueba manual y revisión:

```bash
sudo /opt/miagenda/app/deploy/ubuntu/backup.sh
ls -lh /var/backups/miagenda/
sudo tail -n 20 /var/backups/miagenda/backup.log
```

Retención por defecto: 14 días (siempre conserva el más reciente). Para cambiarla:

```bash
sudo KEEP_DAYS=30 /opt/miagenda/app/deploy/ubuntu/backup.sh
```

Copia fuera de la VM (otro disco, USB montado o carpeta de red). Añade al entorno:

```env
BACKUP_COPY_TO=/mnt/respaldos/miagenda
```

> Un respaldo que solo vive dentro de la misma VM no protege contra un fallo del disco.
> Copia periódicamente `/var/backups/miagenda` a otro equipo o a la nube.

---

## 6.1 Demo pública para clientes

La demo sirve para que un cliente entre, vea la interfaz y después cree su propia cuenta.
Solo tiene datos inventados y está aislada de los negocios reales.

- Se restablece **sola cada domingo a las 04:00** con el timer `miagenda-demo.timer`.
- En el login aparece el botón **“Probar la demo”**, que entra sin contraseña a la
  cuenta de ejemplo. Para ocultarlo: `DEMO_LOGIN_ENABLED=false`.
- La contraseña se define en `/etc/miagenda/api.env` con `DEMO_PASSWORD`
  (por defecto `DemoMiAgenda2026!`). Cámbiala cada cierto tiempo.
- Para desactivar el reinicio automático: `DEMO_RESET_ENABLED=false` y
  `sudo systemctl disable --now miagenda-demo.timer`.
- Para reiniciarla a mano, ejecuta el servicio una vez y revisa el resultado:

```bash
sudo systemctl start miagenda-demo.service
sudo journalctl -u miagenda-demo -n 30 --no-pager
```

- Para quitarla definitivamente:

```bash
cd /opt/miagenda/app
sudo -u miagenda npm run db:remove-demo -w @miagendaapp/api -- --confirm
sudo systemctl disable --now miagenda-demo.timer
```

> Regla importante: la demo nunca debe contener datos reales de clientes. Es pública
> y cualquiera con las credenciales demo puede modificarla hasta el siguiente reinicio.

## 7. Monitoreo

Cada 5 minutos `monitor.sh` revisa:

- `http://127.0.0.1:3001/api/health`
- `APP_URL/api/health`, si está configurada

Si falla dos veces seguidas, envía un correo (máximo uno por hora) y otro al recuperarse.

```bash
sudo systemctl list-timers miagenda-monitor.timer
sudo tail -n 20 /var/log/miagenda/monitor.log
sudo /opt/miagenda/app/deploy/ubuntu/monitor.sh --test-alert
```

**Monitoreo externo (recomendado):** si la VM o el equipo completo se apagan, el monitor
interno no puede avisar. Crea una cuenta gratis en `uptimerobot.com`, agrega un monitor
HTTP a `https://TU-URL/api/health` cada 5 minutos con aviso a tu correo, y verifica que
figure como **Up**.

---

## 8. URL fija con Tailscale Funnel (pendiente)

Cuando la VM esté estable:

```bash
curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up
```

1. Inicia sesión con la misma cuenta de Tailscale.
2. En `login.tailscale.com` → **DNS** → activa **HTTPS certificates**.
3. Publica la API:

```bash
sudo tailscale funnel --bg 3001
tailscale funnel status
```

4. Copia la URL `https://miagenda.XXXX.ts.net` en `APP_URL` de `/etc/miagenda/api.env`.
5. Reinicia:

```bash
sudo systemctl restart miagenda-api
```

6. Comprueba desde un teléfono con datos móviles (no WiFi) que abre y que el login
   funciona. Recién entonces imprime el QR con la URL nueva.

Detalles:

- Funnel solo entrega nombres `*.ts.net`, no dominios propios.
- Funnel necesita que la VM esté encendida y con Tailscale conectado.
- Si más adelante compras un dominio, se puede cambiar a Cloudflare Tunnel sin tocar la app.

---

## 9. Actualizar la app

### 9.1 Actualización automática (viene activada)

El instalador deja activo `miagenda-autoupdate.timer`. Cada 15 minutos:

1. Revisa si la rama `production` tiene commits nuevos en GitHub.
2. Si no hay nada nuevo, no hace nada.
3. Si hay algo nuevo: respalda la base y las fotos, aplica la actualización y
   ejecuta `install.sh` (dependencias, migraciones, compilación y reinicio).
4. Si la actualización o el arranque fallan, vuelve al commit anterior y lo
   reinstala.

Solo aplica **avances limpios** de `production`. Si hay cambios locales en el
servidor o el historial no continúa, se detiene y lo anota en el registro, sin
tocar nada. La API queda fuera de servicio entre 30 segundos y 2 minutos
mientras recompila.

Comandos útiles:

```bash
# Ver el estado y el próximo intento
systemctl list-timers miagenda-autoupdate.timer

# Ver el registro de actualizaciones
tail -n 50 /var/log/miagenda/autoupdate.log

# Forzar una revisión ahora
sudo systemctl start miagenda-autoupdate.service

# Desactivar (hasta que la vuelvas a activar)
sudo systemctl disable --now miagenda-autoupdate.timer
# ...o sin apagar el timer, pon AUTO_UPDATE_ENABLED=false en /etc/miagenda/autoupdate.conf

# Volver a activar
sudo systemctl enable --now miagenda-autoupdate.timer
```

Configuración en `/etc/miagenda/autoupdate.conf`:

```env
AUTO_UPDATE_ENABLED=true
```

Recomendación: trabaja en `development`, prueba, y solo cuando esté listo sube a
`production`. El servidor se encarga del resto.

### 9.2 Actualización manual

```bash
cd /opt/miagenda/app
sudo -u miagenda git pull
sudo bash deploy/ubuntu/install.sh
```

El instalador conserva `/etc/miagenda/api.env`, aplica migraciones y recompila.
Rollback: `sudo -u miagenda git reset --hard <commit-anterior>` y vuelve a
ejecutar el instalador.

Antes de actualizar a mano en producción, haz un respaldo manual (sección 6).

---

## 10. Encendido automático

- **Dentro de la VM:** los servicios systemd arrancan solos al bootear.
- **VirtualBox:** si la PC se reinicia, la VM no arranca sola por defecto. Opciones:
  - Crear un acceso directo en `shell:startup` que ejecute
    `"C:\Program Files\Oracle\VirtualBox\VBoxManage.exe" startvm "MiAgendaApp" --type headless`.
  - O usar el Programador de tareas de Windows con el mismo comando al iniciar sesión.
- Configura la PC para que no se suspenda y para que vuelva a encender tras un corte
  de luz en la BIOS/UEFI si es posible.
- Activa en VirtualBox **Instantáneas** antes de cambios grandes.

---

## 11. Checklist antes de cobrar

- [ ] `systemctl status miagenda-api` activo y habilitado.
- [ ] `/api/health` devuelve `status=ok` y `database=up`.
- [ ] Datos reales migrados y verificados (negocios, citas, usuarios, fotos).
- [ ] Correo de prueba y de alerta recibidos.
- [ ] Respaldo manual ejecutado y restauración de prueba correcta.
- [ ] Copia del respaldo fuera de la VM.
- [ ] Monitoreo externo (UptimeRobot) en estado **Up**.
- [ ] Actualización automática activa: `systemctl list-timers miagenda-autoupdate.timer`.
- [ ] URL pública fija y QR impreso solo tras probarla desde datos móviles.
- [ ] Contraseña de aplicación de Gmail regenerada y guardada en lugar seguro.
- [ ] Instantánea de la VM tomada con todo funcionando.
