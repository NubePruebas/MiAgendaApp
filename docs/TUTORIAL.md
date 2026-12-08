# Guía de uso de MiAgendaApp

Tutorial práctico de la v1, con capturas reales de cada pantalla. Está ordenado por importancia: primero lo que ve y usa el **cliente** (de ahí salen las reservas), después el **panel del negocio**, luego **recepción** y al final el **panel de plataforma**.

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
| Panel de plataforma | http://localhost:5174/super-admin |

### Cuentas demo

| Rol | Correo | Contraseña | Entra a |
|---|---|---|---|
| Dueña | `mariana@miagendaapp.local` | `demo1234` | `/admin` |
| Recepción | `recepcion@miagendaapp.local` | `demo1234` | `/admin` |
| Super-admin | `admin@miagendaapp.local` | `admin1234` | `/super-admin` |

El **cliente no tiene cuenta**: reserva como invitado y recibe un enlace privado con token.

---

## 2. Mapa de la plataforma

Hay **cuatro superficies**, aunque solo tres son “paneles”:

| Superficie | Quién | Para qué |
|---|---|---|
| Reserva pública | Cliente, sin cuenta | Ver servicios, elegir profesional y hora, reservar |
| Detalle de cita | Cliente con enlace | Consultar, cancelar y reseñar |
| Panel del negocio | Dueño y recepción | Operar agenda, catálogo, equipo, horarios, reseñas |
| Panel de plataforma | Super-admin | Activar/suspender negocios y asignar plan |

**Importante:** los profesionales (Mariana, Paola, Diego) **no tienen usuario ni pantalla propia**. Son registros que administra el dueño. Si más adelante quieres que cada quien vea solo su agenda, es una funcionalidad nueva (ver mejoras al final).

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

- La URL `/cita/:token` es privada: sirve para consultar y **cancelar hasta 24 h antes**.
- Incluye botón de **WhatsApp con mensaje prellenado** para escribir al negocio.
- Cuando el negocio marca la cita como **Completada**, aparece la opción de dejar reseña (1–5 estrellas + comentario).
- Las reseñas nuevas quedan **pendientes** hasta que el dueño las publique.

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
- Enlace a la **página pública** para compartirla.
- Plan actual.
- **Solicitudes pendientes**: aquí aparecen las citas que necesitan aprobación.
- Primeros pasos para negocios nuevos.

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
- Desde aquí se entra a su **horario** individual.
- Un profesional **inactivo** deja de aparecer en la reserva pública, pero conserva su historial.

**Pendiente natural de la v1:** que cada profesional tenga su propio acceso (hoy no existe).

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

- Una columna por profesional y línea de tiempo del día.
- Navegación por fecha, botón **Hoy**, filtro por profesional y contadores por estado.
- Clic en una cita para ver el detalle.
- Acciones: **confirmar**, **completar**, **cancelar**, **no asistió** y **reprogramar**.
- La reprogramación usa las mismas reglas de disponibilidad y excluye la cita que se mueve, para que no se bloquee a sí misma.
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

- Se agregan por **URL de imagen**, con título/descripción y orden.
- Aparecen en la galería pública.
- Se pueden reordenar, editar y eliminar.

**Mejora pendiente:** hoy el logo se sube como archivo pero las fotos solo por URL. Unificar la subida de fotos es de las mejoras más rentables para la v1 (ver sección 7).

---

## 5. Guía de recepción

Recepción entra por el **mismo login** y ve el **mismo panel**, con una diferencia clave: **no edita la configuración**.

| Puede | No puede |
|---|---|
| Ver y operar la agenda | Editar negocio, servicios, equipo u horarios |
| Confirmar, completar, cancelar, reprogramar | Publicar reseñas o cambiar fotos |
| Ver solicitudes pendientes | Cambiar plan o estado del negocio |

En la práctica, recepción es el rol para “atender el mostrador”: mover citas, marcar llegadas y resolver el día.

---

## 6. Guía del super-admin (plataforma)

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

## 7. Mejoras recomendadas para la v1

Ordenadas por impacto real en un negocio pequeño. No todas son “grandes”: varias son detalles que hoy obligan a salir del flujo.

### Alta prioridad

1. **Crear citas desde el panel (walk-in / teléfono).** Hoy toda cita nace en la página pública. Un cliente que llama o llega sin reservar obliga a inventar un enlace. Es la ausencia más notoria para recepción.
2. **Acceso para profesionales.** Que cada uno entre a “mi agenda de hoy” y pueda marcar completada. Reduce carga del dueño y errores de estado.
3. **Subir fotos de galería como archivo.** Ya existe la infraestructura del logo; reutilizarla evita depender de URLs externas que se rompen.
4. **Recordatorios automáticos.** Hoy el WhatsApp es manual con mensaje prellenado. Un recordatorio 24 h antes reduce no-shows, que es la métrica que más duele.
5. **Reprogramar desde el enlace del cliente.** Hoy solo puede cancelar; si necesita mover, debe cancelar y reservar de nuevo, perdiendo el hilo.

### Prioridad media

6. **Buscar “mi cita” por teléfono.** El enlace con token se pierde fácil; un cliente que borró el mensaje no tiene forma de recuperarlo.
7. **Historial del cliente.** Ver cuántas visitas lleva, cuánto gasta y si tiene no-shows. Sirve para fidelizar y para decidir políticas.
8. **Exportar agenda / ventas a CSV.** Para contabilidad básica, sin construir un módulo de reportes completo.
9. **Bloqueos y feriados del negocio.** Hoy se cubren con ausencias por profesional, pero cerrar todo el negocio por un día festivo debería ser un solo clic.
10. **Confirmación por correo o SMS.** El correo ya se captura; hoy no se usa para avisar.

### Detalles de pulido

11. **Estados vacíos y mensajes más accionables** (por ejemplo, “no hay huecos porque Paola no tiene turno el sábado”).
12. **Vista móvil de la agenda.** El panel está pensado para escritorio; recepción suele trabajar desde tablet o teléfono.
13. **Política de cancelación configurable.** Hoy son 24 h fijas; algunos negocios quieren 2 h o 48 h.
14. **Duplicar servicio.** Crear variantes (corte niño, corte dama) es hoy captura manual repetida.
15. **PWA con aviso de actualización.** El service worker cachea el shell; conviene avisar cuando hay versión nueva para evitar pantallas viejas.

### Fuera de alcance v1 (a propósito)

- Pagos en línea y anticipos.
- Múltiples sedes por negocio.
- Facturación / CFDI.
- App nativa.

---

## 8. Límites conocidos de la v1

- Los profesionales no inician sesión.
- El cliente solo puede cancelar, no reprogramar, desde su enlace.
- Las fotos de galería son por URL; el logo sí se sube.
- No hay creación manual de citas desde el panel.
- Los recordatorios de WhatsApp son manuales.
- Una sola sede por negocio.
- El plan Pro todavía no desbloquea funciones distintas.

Nada de esto rompe la operación diaria, pero cada punto es una fricción concreta que conviene resolver antes de sumar negocios reales.
