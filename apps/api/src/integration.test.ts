import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";

/**
 * Pruebas de integración de las rutas críticas.
 *
 * Usan una base PostgreSQL aparte, nunca la de desarrollo ni la de producción.
 * Se ejecutan cuando existe TEST_DATABASE_URL; si no, se omiten para que
 * `npm test` siga funcionando sin base de datos.
 */
const testDatabaseUrl = process.env.TEST_DATABASE_URL;

test(
  "rutas críticas de la API",
  { skip: testDatabaseUrl ? false : "Define TEST_DATABASE_URL para correr las pruebas de integración." },
  async (t) => {
    process.env.DATABASE_URL = testDatabaseUrl!;
    process.env.NODE_ENV = "test";
    process.env.LOG_LEVEL = "silent";
    // Nunca tocar las fotos reales al probar la limpieza de huérfanos.
    process.env.UPLOADS_DIR = path.join(os.tmpdir(), `miagendaapp-test-uploads-${process.pid}`);

    const { prisma } = await import("./db");
    const { createApp } = await import("./app");
    const { cleanupExpiredData } = await import("./lib/maintenance");
    const { createDemo } = await import("../prisma/demo");

    const server: Server = createApp().listen(0);
    await new Promise<void>((resolve) => server.once("listening", () => resolve()));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    async function resetDatabase(): Promise<void> {
      const tables = await prisma.$queryRaw<{ tablename: string }[]>`
        SELECT tablename FROM pg_tables
        WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
      `;
      if (tables.length === 0) return;
      const list = tables.map((row) => `"${row.tablename}"`).join(", ");
      await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
    }

    type ApiResponse = { status: number; data: unknown; cookie: string | null };

    async function api(
      path: string,
      options: { method?: string; body?: unknown; cookie?: string } = {},
    ): Promise<ApiResponse> {
      const response = await fetch(`${base}${path}`, {
        method: options.method ?? "GET",
        headers: {
          ...(options.body !== undefined ? { "content-type": "application/json" } : {}),
          ...(options.cookie ? { cookie: options.cookie } : {}),
        },
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      });
      const text = await response.text();
      let data: unknown = null;
      try {
        data = text ? (JSON.parse(text) as unknown) : null;
      } catch {
        data = text;
      }
      const setCookie = response.headers.getSetCookie();
      return { status: response.status, data, cookie: setCookie[0]?.split(";")[0] ?? null };
    }

    function localDay(date: Date, timezone: string): { date: string; weekday: number } {
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        weekday: "short",
      }).formatToParts(date);
      const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
      const weekdays: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
      return {
        date: `${value.year}-${value.month}-${value.day}`,
        weekday: weekdays[value.weekday ?? ""] ?? 0,
      };
    }

    try {
      await resetDatabase();
      const timezone = "America/Mexico_City";

      await t.test("health responde y la base está disponible", async () => {
        const health = await api("/api/health");
        assert.equal(health.status, 200);
        assert.deepEqual(health.data, { status: "ok", database: "up" });
      });

      await t.test("la demo responde 404 si no existe en la base", async () => {
        const demo = await api("/api/auth/demo", { method: "POST" });
        assert.equal(demo.status, 404);
      });

      await t.test("rechaza JSON mal formado con 400, no con 500", async () => {
        const response = await fetch(`${base}/api/auth/login`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: "{email:",
        });
        assert.equal(response.status, 400);
        const data = (await response.json()) as { error?: string };
        assert.equal(typeof data.error, "string");
      });

      let cookieA = "";
      let cookieB = "";
      let slugA = "";
      let emailA = "";

      await t.test("registro, sesión e inicio de sesión", async () => {
        const register = await api("/api/auth/register", {
          method: "POST",
          body: {
            businessName: "Negocio Alfa",
            ownerName: "Ana Dueña",
            email: "ana@example.com",
            password: "secreto-de-prueba",
            timezone,
          },
        });
        assert.equal(register.status, 201);
        assert.ok(register.cookie);
        cookieA = register.cookie!;

        const session = await api("/api/auth/session", { cookie: cookieA });
        assert.equal(session.status, 200);
        const user = (session.data as { user: { email: string; role: string; business: { name: string } } }).user;
        assert.equal(user.email, "ana@example.com");
        assert.equal(user.role, "OWNER");
        assert.equal(user.business.name, "Negocio Alfa");
        emailA = user.email;

        const business = await prisma.business.findFirstOrThrow({
          where: { email: "ana@example.com" },
          select: { slug: true },
        });
        slugA = business.slug;

        const badLogin = await api("/api/auth/login", {
          method: "POST",
          body: { email: "ana@example.com", password: "contraseña-equivocada" },
        });
        assert.equal(badLogin.status, 401);

        const login = await api("/api/auth/login", {
          method: "POST",
          body: { email: "ana@example.com", password: "secreto-de-prueba" },
        });
        assert.equal(login.status, 200);
        assert.ok(login.cookie);

        const logout = await api("/api/auth/logout", { method: "POST", cookie: login.cookie! });
        assert.equal(logout.status, 204);
        const afterLogout = await api("/api/auth/session", { cookie: login.cookie! });
        assert.equal((afterLogout.data as { user: unknown }).user, null);
      });

      let serviceId = "";

      await t.test("un negocio no puede tocar los datos de otro", async () => {
        const registerB = await api("/api/auth/register", {
          method: "POST",
          body: {
            businessName: "Negocio Beta",
            ownerName: "Beto Dueño",
            email: "beto@example.com",
            password: "secreto-de-prueba",
            timezone,
          },
        });
        assert.equal(registerB.status, 201);
        cookieB = registerB.cookie!;

        const created = await api("/api/admin/services", {
          method: "POST",
          cookie: cookieA,
          body: { name: "Corte de prueba", durationMin: 30, priceCents: 15000 },
        });
        assert.equal(created.status, 201);
        serviceId = (created.data as { id: string }).id;

        const foreignUpdate = await api(`/api/admin/services/${serviceId}`, {
          method: "PATCH",
          cookie: cookieB,
          body: { priceCents: 1 },
        });
        assert.equal(foreignUpdate.status, 404);

        const ownList = await api("/api/admin/services", { cookie: cookieB });
        assert.equal(ownList.status, 200);
        assert.deepEqual(ownList.data, []);
      });

      await t.test("reserva pública, consulta y cancelación", async () => {
        const business = await prisma.business.findUniqueOrThrow({ where: { slug: slugA } });

        const staff = await prisma.staff.create({
          data: { businessId: business.id, name: "Probar Profesional" },
          select: { id: true },
        });
        await prisma.staffService.create({ data: { staffId: staff.id, serviceId } });

        const day = localDay(new Date(Date.now() + 3 * 24 * 60 * 60 * 1000), timezone);
        await prisma.businessHour.create({
          data: { businessId: business.id, weekday: day.weekday, openMinute: 9 * 60, closeMinute: 18 * 60 },
        });
        await prisma.scheduleRule.create({
          data: {
            businessId: business.id,
            staffId: staff.id,
            weekday: day.weekday,
            startMinute: 9 * 60,
            endMinute: 18 * 60,
          },
        });

        const publicBusiness = await api(`/api/public/b/${slugA}`);
        assert.equal(publicBusiness.status, 200);

        const availability = await api(
          `/api/public/b/${slugA}/availability?serviceIds=${serviceId}&date=${day.date}`,
        );
        assert.equal(availability.status, 200);
        const slots = (availability.data as { slots: { startAt: string }[] }).slots;
        assert.ok(slots.length > 0, "Debe haber al menos un horario libre");

        const booking = await api(`/api/public/b/${slugA}/appointments`, {
          method: "POST",
          body: {
            serviceIds: [serviceId],
            startAt: slots[0]!.startAt,
            client: { name: "Cliente Prueba", phone: "55 1234 5678", email: "cliente@example.com" },
          },
        });
        assert.equal(booking.status, 201);
        const token = (booking.data as { token: string; status: string }).token;
        assert.equal((booking.data as { status: string }).status, "CONFIRMED");
        assert.match(token, /^[A-Za-z0-9_-]{32}$/);

        const view = await api(`/api/public/appointments/${token}`);
        assert.equal(view.status, 200);
        assert.equal((view.data as { token: string }).token, token);

        const cancel = await api(`/api/public/appointments/${token}/cancel`, { method: "POST" });
        assert.equal(cancel.status, 200);
        assert.equal((cancel.data as { status: string }).status, "CANCELLED");

        const cancelAgain = await api(`/api/public/appointments/${token}/cancel`, { method: "POST" });
        assert.equal(cancelAgain.status, 400);

        const unknown = await api(`/api/public/appointments/token-que-no-existe`);
        assert.equal(unknown.status, 404);
      });

      await t.test("el panel registra una cita que llegó por teléfono", async () => {
        const business = await prisma.business.findUniqueOrThrow({ where: { slug: slugA } });

        const staff = await prisma.staff.create({
          data: { businessId: business.id, name: "Mostrador Profesional" },
          select: { id: true },
        });
        await prisma.staffService.create({ data: { staffId: staff.id, serviceId } });

        const day = localDay(new Date(Date.now() + 5 * 24 * 60 * 60 * 1000), timezone);
        await prisma.businessHour.create({
          data: { businessId: business.id, weekday: day.weekday, openMinute: 9 * 60, closeMinute: 18 * 60 },
        });
        await prisma.scheduleRule.create({
          data: {
            businessId: business.id,
            staffId: staff.id,
            weekday: day.weekday,
            startMinute: 9 * 60,
            endMinute: 18 * 60,
          },
        });

        const availability = await api(
          `/api/admin/appointments/availability?serviceIds=${serviceId}&date=${day.date}`,
          { cookie: cookieA },
        );
        assert.equal(availability.status, 200);
        const slots = (availability.data as { slots: { startAt: string }[] }).slots;
        assert.ok(slots.length > 0, "El panel debe ver horarios libres");

        const emptyServices = await api(
          `/api/admin/appointments/availability?serviceIds=&date=${day.date}`,
          { cookie: cookieA },
        );
        assert.equal(emptyServices.status, 400);

        const tooManyServices = await api(
          `/api/admin/appointments/availability?serviceIds=a,b,c,d,e,f&date=${day.date}`,
          { cookie: cookieA },
        );
        assert.equal(tooManyServices.status, 400);

        const created = await api("/api/admin/appointments", {
          method: "POST",
          cookie: cookieA,
          body: {
            clientName: "Cliente Mostrador",
            clientPhone: "55 9876 5432",
            serviceIds: [serviceId],
            staffId: staff.id,
            startAt: slots[0]!.startAt,
          },
        });
        assert.equal(created.status, 201);
        assert.equal((created.data as { status: string }).status, "CONFIRMED");

        const agenda = await api(`/api/admin/agenda?date=${day.date}`, { cookie: cookieA });
        assert.equal(agenda.status, 200);
        const appointments = (agenda.data as { appointments: { source: string; client: { name: string } }[] })
          .appointments;
        const found = appointments.find((appointment) => appointment.client.name === "Cliente Mostrador");
        assert.ok(found, "La cita debe aparecer en la agenda del panel");
        assert.equal(found!.source, "RECEPTION");

        const foreignAvailability = await api(
          `/api/admin/appointments/availability?serviceIds=${serviceId}&date=${day.date}`,
          { cookie: cookieB },
        );
        assert.equal(foreignAvailability.status, 400, "Otro negocio no puede usar este servicio");
      });

      await t.test("restablecer contraseña invalida sesiones y tokens", async () => {
        const user = await prisma.user.findUniqueOrThrow({
          where: { email: emailA },
          select: { id: true },
        });

        const token = randomBytes(32).toString("base64url");
        const tokenHash = createHash("sha256").update(token).digest("hex");
        await prisma.passwordResetToken.create({
          data: { userId: user.id, tokenHash, expiresAt: new Date(Date.now() + 10 * 60_000) },
        });

        const reset = await api("/api/auth/reset-password", {
          method: "POST",
          body: { token, password: "nueva-clave-segura" },
        });
        assert.equal(reset.status, 200);

        const sessionsAfterReset = await prisma.session.count({ where: { userId: user.id } });
        assert.equal(sessionsAfterReset, 0);

        const oldPassword = await api("/api/auth/login", {
          method: "POST",
          body: { email: emailA, password: "secreto-de-prueba" },
        });
        assert.equal(oldPassword.status, 401);

        const newPassword = await api("/api/auth/login", {
          method: "POST",
          body: { email: emailA, password: "nueva-clave-segura" },
        });
        assert.equal(newPassword.status, 200);

        const oldSession = await api("/api/auth/session", { cookie: cookieA });
        assert.equal((oldSession.data as { user: unknown }).user, null);

        const reused = await api("/api/auth/reset-password", {
          method: "POST",
          body: { token, password: "otra-clave-mas" },
        });
        assert.equal(reused.status, 400);
      });

      await t.test("la limpieza borra sesiones vencidas", async () => {
        const user = await prisma.user.findFirstOrThrow({ select: { id: true } });
        await prisma.session.create({
          data: {
            id: `vencida-${user.id}`,
            userId: user.id,
            expiresAt: new Date(Date.now() - 60_000),
          },
        });
        const result = await cleanupExpiredData();
        assert.ok(result.sessions >= 1);
        const remaining = await prisma.session.count({ where: { id: `vencida-${user.id}` } });
        assert.equal(remaining, 0);
      });

      await t.test("el botón de demo entra a la cuenta de ejemplo", async () => {
        await prisma.$transaction((tx) => createDemo(tx), { timeout: 120_000 });

        const demo = await api("/api/auth/demo", { method: "POST" });
        assert.equal(demo.status, 200);
        assert.equal(
          (demo.data as { business: { slug: string } }).business.slug,
          "estetica-mariana",
        );
        assert.ok(demo.cookie);
      });
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await prisma.$disconnect();
    }
  },
);
