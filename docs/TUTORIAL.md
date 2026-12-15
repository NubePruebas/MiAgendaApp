# Guía de uso de MiAgendaApp

Tutorial práctico de la v1, con capturas reales de cada pantalla. Está ordenado por importancia: primero lo que ve y usa el **cliente** (de ahí salen las reservas), después el **panel del negocio**, luego **recepción**, el **panel del profesional**, y al final el **panel de plataforma**.

> Todas las capturas están en [`docs/capturas`](./capturas). La app de ejemplo es **Estética Mariana** (`/b/estetica-mariana`).

---

## 1. Antes de empezar

### Direcciones

| Qué | URL en desarrollo |
|---|---|
| Landing pública | http://localhost:5174 |
| Reserva de un negocio | http://localhost:5174/b/estetica-mariana |
| Detalle de una cita | http://localhost:5174/cita/:token |
| Login | http://localhost:5174/login |
| Registro de negocio | http://localhost:5174/registro |
| Panel del negocio | http://localhost:5174/admin |
| Panel del profesional | http://localhost:5174/staff |
| Panel de plataforma | http://localhost:5174/super-admin |

**Para probar desde tu teléfono:** conecta el teléfono a la misma red Wi-Fi y abre `http://IP-DE-TU-PC:5174` (la IP la ves con `ipconfig`). Todos los roles entran por `/login`; el sistema los manda a su panel según su cuenta (dueño/recepción a `/admin`, profesional a `/staff`).

**Si la app está publicada:** usa la URL HTTPS que imprime `scripts\deploy.ps1` (por ejemplo `https://algo-random.trycloudflare.com`) y cambia `localhost:5174` por esa dirección en todas las rutas de la tabla. En modo producción el login **solo funciona por HTTPS**. Detalles en [`DEPLOY.md`](./DEPLOY.md).

### Cuentas demo

| Rol | Correo | Contraseña | Entra a |
|---|---|---|---|
| Dueña | `mariana@miagendaapp.local` | `DemoMiAgenda2026!` | `/admin` |
| Recepción | `recepcion@miagendaapp.local` | `DemoMiAgenda2026!` | `/admin` |
| Profesional (Paola) | `paola@miagendaapp.local` | `DemoMiAgenda2026!` | `/staff` |
| Profesional (Diego) | `diego@miagendaapp.local` | `DemoMiAgenda2026!` | `/staff` |

La contraseña demo se define con `DEMO_PASSWORD`. El super-admin no tiene contraseña por defecto: se crea solo si configuras `SUPER_ADMIN_EMAIL` y `SUPER_ADMIN_PASSWORD`.

El **cliente no tiene cuenta**: reserva como invitado y recibe un enlace privado con token.

---

## 2. Mapa de la plataforma

Hay **cinco superficies**:

| Superficie | Quién | Para qué |
|---|---|---|
| Reserva pública | Cliente, sin cuenta | Ver servicios, elegir profesional y hora, reservar |
| Detalle de cita | Cliente con enlace | Consultar, cancelar, reprogramar y reseñar |
| Panel del negocio | Dueño y recepción | Operar agenda, catálogo, equipo, horarios, recordatorios, reseñas |
| Panel del profesional | Cada profesional con acceso | Ver su agenda, registrar citas por teléfono y cambiar estados |
| Panel de plataforma | Super-admin | Activar/suspender negocios y asignar plan |

**Importante:** los profesionales pueden tener un **usuario propio** ligado a su registro de equipo. El dueño decide quién tiene acceso desde **Equipo → Acceso**. Si un profesional no tiene acceso, sigue existiendo como registro administrado por el negocio, pero no puede entrar a `/staff`.

### Uso desde el teléfono

Toda la app es responsive y está pensada para operarse desde el celular:

- La **navegación principal** del panel vive en una barra inferior fija: Inicio, Agenda, Avisos, Equipo y Menú. El menú completo abre el resto de secciones.
- La **agenda** muestra tarjetas por hora en pantallas chicas (confirmar, completar, no asistió, llamar y WhatsApp) y la línea de tiempo por profesional en tablet o escritorio.
- Formularios, modales y botones se adaptan a una columna y a tamaño táctil.
- En producción la app se puede **instalar en la pantalla de inicio** como PWA.

---

## 3. Guía del cliente: reservar una cita

Esta es la vista más importante: si el cliente se traba aquí, no hay negocio.

### Paso 1 — Elegir servicios

![Paso 1: servicios](./capturas/10-reserva-servicios.jpeg)

- La página muestra logo, descripción, WhatsApp y botón de llamada.
- Los servicios se agrupan por categoría (Cabello, Uñas, Faciales).
- Se pueden **combinar varios servicios** en una sola cita; el resumen de la derecha va sumando duración y total.
- Los servicios con la etiqueta **“Sujeto a confirmación”** siempre quedan pendientes de aprobación.
- El resumen lateral ya muestra el contacto y las redes del negocio.

**Qué revisar como dueño:** que los precios, duraciones y descripciones estén correctos; son lo que el cliente usa para decidir.

### Paso 2 — Elegir profesional

![Paso 2: profesional](./capturas/11-reserva-profesional.jpeg)

- El cliente puede elegir a una persona concreta o **“Cualquiera disponible”**, que maximiza las horas libres.
- Solo aparecen los profesionales que pueden realizar **todos** los servicios elegidos.

### Paso 3 — Elegir fecha y hora

![Paso 3: fecha y hora](./capturas/12-reserva-fecha-hora.jpeg)

- Se muestran huecos reales de 15 minutos, respetando horario del negocio, turnos, descansos, ausencias y citas existentes.
- Solo se puede reservar **desde 1 hora hasta 30 días** de anticipación.
- Si un día no tiene lugar, el calendario lo refleja.

### Paso 4 — Datos del cliente

![Paso 4: datos](./capturas/13-reserva-tus-datos.jpeg)

- Solo pide nombre y teléfono (correo opcional).
- No hay pago en línea en la v1.
- Al confirmar, el sistema **vuelve a validar el hueco**; la base de datos impide solapes aunque dos personas reserven a la vez.

### La cita queda creada

![Detalle de la cita](./capturas/14-cita-detalle.jpeg)

- La URL `/cita/:token` es privada: sirve para consultar, **cancelar hasta 24 h antes** y **cambiar fecha u hora**.
- Incluye botón de **WhatsApp con mensaje prellenado** para escribir al negocio.
- Cuando el negocio marca la cita como **Completada**, aparece la opción de dejar reseña (1–5 estrellas + comentario).
- Las reseñas nuevas quedan **pendientes** hasta que el dueño las publique.

**Reprogramar desde el enlace:** el botón **Cambiar fecha u hora** abre un calendario y los huecos reales del mismo profesional. El día del cambio, la propia cita no se bloquea a sí misma. Al confirmar, el recordatorio anterior se descarta y el sistema prepara uno nuevo para la fecha movida.

### Lo que el cliente ve del negocio

![Galería y opiniones](./capturas/15-pagina-publica-final.jpeg)

- Galería “Conoce el lugar” con las fotos ordenadas por el dueño.
- Opiniones publicadas con promedio y total.
- Enlaces a WhatsApp, Instagram, Facebook, TikTok y sitio web.

---

## 4. Guía del dueño: configurar el negocio

### 4.1 Crear la cuenta

![Registro](./capturas/02-registro.jpeg)

En `/registro` se piden nombre del negocio, nombre del dueño, correo, teléfono y contraseña. Al terminar, el negocio queda **activo** con plan **Gratis** y su propia URL `/b/slug`.

### 4.2 Entrar

![Login](./capturas/03-login.jpeg)

El mismo login sirve para los tres roles. El super-admin es redirigido automáticamente a `/super-admin`.

### 4.3 Inicio del panel

![Inicio del panel](./capturas/20-admin-inicio.jpeg)

Resumen de un vistazo:

- Servicios activos, profesionales y categorías.
- Tu **página pública** con **código QR listo para compartir**.
- Plan actual.
- **Solicitudes pendientes**: aquí aparecen las citas que necesitan aprobación.
- Primeros pasos para negocios nuevos.

**Compartir el QR de reservas:** en Inicio, la tarjeta “Comparte tu QR y reservan solos” genera el código automáticamente.

1. **Imprimir cartel**: abre una hoja lista para pegar en recepción o en el espejo.
2. **Compartir QR**: en el teléfono lo manda como imagen por WhatsApp; en la computadora comparte el enlace.
3. **Copiar enlace** y **Descargar QR (PNG)** para usarlo en redes o en un diseño propio.

El QR apunta siempre a `https://tu-dominio/b/tu-negocio`, la misma página donde el cliente elige servicio, profesional, día y hora.

**Ojo:** si abres el panel en `localhost`, el QR apuntaría a `localhost` y no serviría desde otro teléfono. Genera el QR desde la URL pública (HTTPS).

---

### 4.4 Configuración del negocio

![Configuración](./capturas/28-admin-configuracion.jpeg)

Aquí se define todo lo que el cliente ve:

| Campo | Notas |
|---|---|
| Nombre, teléfono, descripción, dirección | Aparecen en la página pública |
| Correo de contacto | Visible y clickeable |
| Logo | Se **sube un archivo** PNG/JPG/WebP (máx. 2 MB), se ajusta a 512 px. También acepta URL |
| Color de acento | Botones y detalles de la página pública |
| Zona horaria | Define cómo se calculan las horas |
| WhatsApp | Si se deja vacío, se usa el teléfono |
| Instagram, Facebook, TikTok, sitio web | Aceptan `@usuario` o URL completa |
| Confirmar citas automáticamente | Si se desactiva, toda reserva nueva queda pendiente |

**Consejo:** sube un logo cuadrado y un color con buen contraste; es la primera impresión del negocio.

---

### 4.5 Servicios y categorías

![Servicios](./capturas/22-admin-servicios.jpeg)

- Crea **categorías** para ordenar el catálogo (Cabello, Uñas, Faciales…).
- Cada servicio define: nombre, categoría, duración, precio, descripción, descanso posterior y si **requiere aprobación**.
- Se puede asignar qué profesionales realizan cada servicio (desde Equipo o al editar el servicio).
- Los servicios con historial no se borran: se desactivan.

**Recomendación:** duración realista + descanso evita citas encimadas. Si un servicio tarda en limpiar material, usa el descanso.

---

### 4.6 Equipo

![Equipo](./capturas/23-admin-equipo.jpeg)

- Agrega a cada profesional con nombre, rol/puesto y los servicios que puede realizar.
- Desde aquí se entra a su **horario** individual y a su **acceso al panel**.
- Un profesional **inactivo** deja de aparecer en la reserva pública, pero conserva su historial.

**Dar acceso a un profesional (paso a paso):**

1. Entra a **Equipo** desde el menú (o desde la tarjeta “Profesionales activos” en Inicio).
2. Si acabas de crearlo, el cuadro de acceso **se abre solo** al guardar.
3. Si ya existía, pulsa **Dar acceso** en su tarjeta.
4. Escribe su **correo** y una **contraseña inicial** de al menos 8 caracteres. Guarda.
5. La tarjeta cambia a **Con acceso**. El profesional entra en **`/login`** con ese correo y contraseña, y cae directo en **`/staff`**.

En el mismo cuadro puedes cambiar la contraseña, **pausar** el acceso o **quitarlo** sin borrar al profesional ni sus citas. La tarjeta muestra “Con acceso”, “Acceso pausado” o “Sin acceso al panel”.

**Recomendación:** usa un correo por persona (no compartido) y cambia la contraseña inicial cuando la entregues. El acceso pausado es útil para vacaciones o bajas temporales: conserva el historial y deja de permitir entrada.

#### Si trabajas solo (independiente)

No necesitas registrar empleados. La app funciona igual con una sola persona:

1. Entra a **Equipo** desde el menú.
2. Pulsa **Registrarme a mí mismo** (o **Agregar profesional** y escribe tu nombre).
3. Marca los servicios que realizas.
4. Ve a **Horarios** y define tus días, horas y descansos.
5. Listo: tu página pública ya muestra horarios y puede recibir citas.

La agenda, la protección contra doble reserva, los recordatorios y las reseñas funcionan exactamente igual que en un negocio con equipo.

---

### 4.7 Horarios y ausencias

![Horarios](./capturas/24-admin-horarios.jpeg)

Dos niveles:

1. **Horario del negocio:** qué días abre y de qué hora a qué hora.
2. **Turno de cada profesional:** debe quedar dentro del horario del negocio; admite descanso (comida) y **ausencias** por fechas.

El motor de disponibilidad cruza todo esto antes de ofrecer una hora.

**Errores comunes:**
- Poner el turno del profesional fuera del horario del negocio → no aparecen huecos.
- Olvidar cargar una ausencia (vacaciones, incapacidad) → el cliente puede reservar ese día.
- Cambiar el horario no mueve citas ya agendadas; revísalas después de un cambio grande.

---

### 4.8 Disponibilidad (vista previa)

![Disponibilidad](./capturas/25-admin-disponibilidad.jpeg)

Es un **simulador** de la reserva pública con los datos reales. Sirve para comprobar, antes de publicar, que:

- Los servicios correctos aparecen.
- Hay huecos en los días esperados.
- El profesional elegido tiene turno.

Úsala cada vez que cambies horarios, servicios o equipo.

---

### 4.9 Agenda: el día a día

![Agenda](./capturas/21-admin-agenda.jpeg)

- Una columna por profesional y línea de tiempo del día en tablet y escritorio.
- **En teléfono** la agenda cambia a una lista de tarjetas ordenadas por hora, con botones táctiles para confirmar, completar, no asistió, llamar y escribir por WhatsApp.
- Navegación por fecha, botón **Hoy**, filtro por profesional y contadores por estado.
- Clic en una cita para ver el detalle.
- Acciones: **confirmar**, **completar**, **cancelar**, **no asistió** y **reprogramar**.
- La reprogramación usa las mismas reglas de disponibilidad y excluye la cita que se mueve, para que no se bloquee a sí misma.
- **+ Nueva cita** (arriba a la derecha) sirve para registrar una cita que llegó por teléfono, WhatsApp o en persona:
  - Escribes nombre y teléfono del cliente (si ya existe, se reutiliza su ficha), eliges uno o varios servicios (hasta 5), quién atiende, la fecha y uno de los **horarios libres reales**.
  - La cita queda **confirmada** y bloquea el horario. El origen se marca como **recepción**, para distinguirla de las reservas hechas en la página pública.
  - No aplica la anticipación mínima de 1 hora: puedes registrar a alguien que acaba de llegar. Si la cita ya empezó hace pocos minutos, también puedes anotarla.
  - Si trabajas solo, el profesional se elige automáticamente.
  - Los servicios en gris no tienen un profesional activo que los realice; primero asígnalos en **Equipo** o en el servicio.
- El profesional también puede registrar citas desde su propio panel (ver sección 5).
- Si aún no hay profesionales, el formulario te avisa que primero registres a quién atiende en **Equipo**.
- Citas **pendientes** bloquean el horario hasta que se aprueben o rechacen.

**Estados y qué significan:**

| Estado | Qué implica |
|---|---|
| Pendiente | Espera aprobación; el hueco ya está apartado |
| Confirmada | Cita firme |
| Completada | Permite dejar reseña al cliente |
| Cancelada | Libera el horario |
| No asistió | Libera el horario y deja registro |

**Rutina diaria sugerida:** abrir agenda al inicio del día → revisar pendientes → confirmar → al cerrar, marcar completadas y no-shows.

---

### 4.10 Reseñas

![Reseñas](./capturas/26-admin-resenas.jpeg)

- Solo se pueden generar desde citas **completadas**.
- Las nuevas entran como **pendientes**.
- El dueño puede **publicar/ocultar** o **eliminar**.
- La página pública muestra promedio, total y las publicadas.

**Consejo:** pide la reseña justo al terminar el servicio; el enlace de la cita ya trae el formulario.

---

### 4.11 Fotos

![Fotos](./capturas/27-admin-fotos.jpeg)

- **Subir foto** abre el selector de tu dispositivo (PNG, JPG o WebP, hasta 2 MB). La imagen se guarda en el servidor.
- **Agregar enlace** sigue disponible para imágenes que ya viven en otro sitio.
- Cada foto puede llevar título/descripción y se puede reordenar, editar y eliminar.
- Aparecen en la galería pública en el orden que definas.

**Recomendación:** sube fotos horizontales y ligeras (menos de 2 MB). Al eliminar una foto subida también se borra el archivo del servidor; las imágenes por URL no se tocan.

---

### 4.12 Recordatorios

![Recordatorios](./capturas/28-admin-recordatorios.jpeg)

- El sistema prepara **un recordatorio por cada cita confirmada**, con la anticipación configurada (por defecto 24 h).
- Si el negocio conecta **WhatsApp Cloud API**, el recordatorio se envía solo. Sin credenciales, queda **pendiente** para envío manual.
- Cada recordatorio muestra cliente, fecha, hora, servicio y profesional, y permite:
  - **Ver mensaje** con el texto exacto y el enlace del cliente.
  - **Enviar por WhatsApp** con el mensaje prellenado.
  - **Marcar enviado** para dejar constancia.
  - **Enviar automático** cuando la API está configurada.
- Al cancelar, completar o mover una cita, el recordatorio viejo se descarta u omite.

La anticipación y el interruptor general están en **Configuración → Recordatorios automáticos**. Para activar el envío automático, define `WHATSAPP_API_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` y `APP_URL` en el entorno de la API.

---

## 5. Guía del profesional (panel `/staff`)

Entra en `/login` con su correo y contraseña; cae directo en `/staff`. El menú del negocio no aparece: solo ve **su** agenda y sus servicios.

### Lo que ve

![Panel del profesional](./capturas/29-staff-panel.jpeg)

- Fecha con navegación anterior/siguiente y botón **Hoy**.
- Contadores del día: citas activas, confirmadas e ingresos estimados.
- Lista de citas con hora, cliente, teléfono, servicios y nota.
- Botón de **WhatsApp** por cliente y **Cerrar sesión** siempre visible.

### Registrar una cita por teléfono

1. Pulsa **Registrar cita por teléfono**.
2. Captura nombre y teléfono del cliente (correo y nota son opcionales).
3. Marca uno o varios servicios.
4. Elige fecha y un horario disponible. El sistema usa el horario real del profesional y **no aplica la restricción de 1 hora**.
5. Guarda. La cita queda **confirmada** y aparece de inmediato en su agenda y en la del negocio.

La validación es la misma que en la reserva pública: si el hueco se ocupa mientras llenas el formulario, se avisa y se pide elegir otro.

### Cambiar estados y mover citas

- **Confirmar** citas pendientes.
- **Completar** o **No asistió** al terminar el servicio.
- **Cancelar** si el cliente ya no viene.
- **Mover** abre la disponibilidad real del profesional y excluye la propia cita.

**Alcance:** el profesional solo opera sus citas. No edita servicios, precios, horarios, fotos ni configuración; eso queda en manos del dueño.

---

## 6. Guía de recepción

Recepción entra por el **mismo login** y ve el **mismo panel**, con una diferencia clave: **no edita la configuración**.

| Puede | No puede |
|---|---|
| Ver y operar la agenda | Editar negocio, servicios, equipo u horarios |
| Confirmar, completar, cancelar, reprogramar | Publicar reseñas o cambiar fotos |
| Ver solicitudes pendientes y recordatorios; enviarlos o marcarlos enviados | Dar o quitar acceso a profesionales |
| Consultar catálogo, equipo y horarios en solo lectura | Cambiar plan o estado del negocio |

En la práctica, recepción es el rol para “atender el mostrador”: mover citas, marcar llegadas y resolver el día.

---

## 7. Guía del super-admin (plataforma)

![Panel de plataforma](./capturas/30-superadmin.jpeg)

Entra en `/login` con `admin@miagendaapp.local` y cae directo en `/super-admin`.

- **Resumen:** total de negocios, activos, suspendidos y en plan Pro.
- **Búsqueda** por negocio, slug o dueño; filtros por estado.
- Cada tarjeta muestra dueño, contacto, alta y conteos de profesionales, servicios y citas.
- **Plan:** Gratis o Pro (hoy sin límites distintos de funciones).
- **Suspender / reactivar** con confirmación.

**Qué pasa al suspender:**
- La página pública responde 404.
- El panel del negocio responde 403.
- El dueño puede iniciar sesión y ve el aviso de suspensión, pero no opera.
- Nada se borra; al reactivar todo vuelve.

---

## 8. Mejoras y siguientes pasos

### Ya implementadas en esta versión

1. **Alta de citas por teléfono o mostrador.** Dueño, recepción o el profesional pueden registrarla; el negocio conserva el control de catálogo y horarios.
2. **Acceso para profesionales.** Cada uno entra a `/staff`, ve solo su agenda y puede cambiar estados.
3. **Subida de fotos de galería.** Archivo local (PNG/JPG/WebP hasta 2 MB) además de las URLs.
4. **Recordatorios automáticos.** Se generan solos y se envían por WhatsApp Cloud API si está configurado; si no, quedan pendientes con enlace `wa.me`.
5. **Reprogramación desde el enlace del cliente.** Mantiene al mismo profesional y valida disponibilidad real.

### Siguientes pasos sugeridos

Ordenados por impacto real en un negocio pequeño:

- **Buscar “mi cita” por teléfono.** El enlace con token se pierde fácil; un cliente que borró el mensaje no tiene forma de recuperarlo.
- **Historial del cliente.** Ver cuántas visitas lleva, cuánto gasta y si tiene no-shows.
- **Exportar agenda / ventas a CSV.** Para contabilidad básica, sin construir un módulo de reportes completo.
- **Bloqueos y feriados del negocio.** Hoy se cubren con ausencias por profesional; cerrar todo por un día festivo debería ser un solo clic.
- **Confirmación por correo o SMS.** El correo ya se captura; hoy no se usa para avisar.
- **Estados vacíos y mensajes más accionables** (por ejemplo, “no hay huecos porque Paola no tiene turno el sábado”).
- **Política de cancelación configurable.** Hoy son 24 h fijas.
- **Duplicar servicio.** Crear variantes (corte niño, corte dama) es hoy captura manual repetida.
- **PWA con aviso de actualización.** El service worker cachea el shell; conviene avisar cuando hay versión nueva.

### Fuera de alcance v1 (a propósito)

- Pagos en línea y anticipos.
- Múltiples sedes por negocio.
- Facturación / CFDI.
- App nativa.

---

## 9. Límites conocidos de la v1

- Los profesionales con acceso solo operan su propia agenda.
- El envío automático de WhatsApp requiere credenciales de Meta; sin ellas, los recordatorios se mandan a mano.
- La subida de fotos acepta PNG, JPG y WebP de hasta 2 MB por archivo.
- La política de cancelación y reprogramación sigue fija en 24 h antes.
- Una sola sede por negocio.
- El plan Pro todavía no desbloquea funciones distintas.

Nada de esto rompe la operación diaria, pero cada punto es una fricción concreta que conviene resolver antes de sumar negocios reales.

---

## 10. Guion de prueba con personas reales

Usa este orden para probar la app completa con dueño, recepción, profesional y un cliente real (o un compañero que haga de cliente).

### Antes de empezar

1. Abre la app en la PC y en un teléfono conectado a la misma red Wi-Fi.
2. Ten a la mano las cuentas demo y una cuenta nueva de prueba por rol.
3. Ten un servicio con duración corta (15–30 min) para hacer pruebas rápidas.

### 1. Dueño: preparar el negocio (10 min)

- Entra a `/admin` y revisa **Inicio**, **Agenda**, **Servicios**, **Equipo** y **Horarios**.
- Crea un servicio de prueba y asígnalo a un profesional.
- Crea un profesional nuevo y, al guardar, define su **acceso** (correo y contraseña). Verifica que su tarjeta diga **Con acceso**.
- Configura recordatorios y una foto de galería.

**Qué observar:** que cada acción se guarde sin recargar, que los mensajes de confirmación sean claros y que en el teléfono los botones se puedan tocar sin zoom.

### 2. Cliente: reservar desde el teléfono (10 min)

- Abre `/b/estetica-mariana`, elige el servicio de prueba, profesional, fecha y hora.
- Reserva con nombre y teléfono reales.
- Abre el enlace `/cita/:token` que aparece al final.
- Prueba **Cambiar fecha u hora** y confirma.
- Prueba **Cancelar cita** con otra reserva.

**Qué observar:** que los horarios disponibles coincidan con el horario del profesional, que el cambio conserve al mismo profesional y que el mensaje final sea comprensible.

### 3. Dueño y recepción: operar el día (10 min)

- Desde `/admin/agenda`, confirma la cita creada por el cliente.
- Usa **+ Nueva cita** para registrar una cita telefónica y comprueba que aparece confirmada y con origen Mostrador.
- Marca una cita como **Completada** y otra como **No asistió**.
- Entra a `/admin/recordatorios`, revisa el mensaje y usa **Marcar enviado**.
- Entra con la cuenta de recepción y comprueba que puede operar la agenda, pero no editar configuración.

**Qué observar:** que los contadores cambien, que las citas canceladas liberen el horario y que recepción no vea botones de edición.

### 4. Profesional: su propia agenda (10 min)

- Entra a `/login` con el correo del profesional nuevo y confirma que cae en `/staff`.
- Verifica que solo vea sus citas.
- Usa **Registrar cita por teléfono** con un cliente ficticio.
- Cambia el estado de una cita y muévela a otro horario.
- Cierra sesión y vuelve a entrar como dueño para confirmar que la cita apareció en la agenda general.

**Qué observar:** que no pueda ver citas de otros profesionales ni entrar a `/admin`.

### 5. Cierre de la prueba

- Pide al cliente que repita la reserva sin ayuda y anota dónde dudó.
- Revisa la vista en teléfono de cada rol (no solo en la PC).
- Anota: tiempos, errores, textos confusos y cualquier paso que haya requerido explicación.
- Borra o desactiva los datos de prueba antes de la siguiente sesión.
