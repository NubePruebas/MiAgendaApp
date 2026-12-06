# MiAgendaApp

Plataforma de citas online para salones de belleza, barberías, uñas, spa y negocios similares. Cada negocio crea su cuenta, configura servicios y horarios, y recibe reservas desde su propia página pública.

## Estado

**Fase 1 completada:** esqueleto del monorepo, API con healthcheck, web con landing y PostgreSQL listo.

**Fase 2 completada:** esquema completo, migración inicial con restricción anti doble reserva, negocio demo y autenticación con roles.

Siguiente: Fase 3 (panel de administración: servicios, equipo y horarios).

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

## Cuentas de ejemplo (solo desarrollo)

| Quién | Correo | Contraseña |
|---|---|---|
| Dueña del negocio demo | `mariana@miagendaapp.local` | `demo1234` |
| Recepción | `recepcion@miagendaapp.local` | `demo1234` |
| Super-admin | `admin@miagendaapp.local` | `admin1234` |

El negocio demo es **Estética Mariana** (slug `estetica-mariana`) con servicios, equipo, horarios, clientes y citas de ejemplo.

## Autenticación

- Sesión con cookie httpOnly; el token se guarda hasheado (SHA-256).
- Contraseñas con `scrypt` y salt aleatorio.
- Roles: `OWNER`, `RECEPTION`, `SUPER_ADMIN`.
- Auto-registro de negocios en `POST /api/auth/register`.
- Panel del negocio protegido en `/admin`; landing en `/`.

## Base de datos

La cita se guarda en UTC (`timestamptz`). La tabla `Appointment` tiene una restricción de exclusión de PostgreSQL (`appointment_no_overlap`) que impide dos citas solapadas del mismo profesional; las citas canceladas o con no-show liberan el horario.

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Levanta API y web a la vez |
| `npm run build` | Compila la web para producción |
| `npm start` | Arranca la API (sirve la web compilada si existe) |
| `npm run typecheck` | Revisa tipos en todos los paquetes |
| `npm run db:up` | Enciende PostgreSQL en Docker |
| `npm run db:down` | Apaga PostgreSQL |
| `npm run db:migrate` | Crea/aplica migraciones de Prisma |
| `npm run db:seed` | Carga datos de ejemplo |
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
