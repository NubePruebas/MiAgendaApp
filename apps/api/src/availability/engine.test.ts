import assert from "node:assert/strict";
import test from "node:test";
import { computeAvailability, type AvailabilityParams, type StaffAvailabilityInput } from "./engine";

const timezone = "America/Mexico_City";
const date = "2027-03-15"; // lunes
const now = new Date("2027-03-14T12:00:00.000Z");

function member(overrides: Partial<StaffAvailabilityInput> = {}): StaffAvailabilityInput {
  return {
    id: "staff-1",
    rules: [
      {
        weekday: 1,
        startMinute: 9 * 60,
        endMinute: 18 * 60,
        breakStartMinute: null,
        breakEndMinute: null,
      },
    ],
    timeOffs: [],
    appointments: [],
    ...overrides,
  };
}

function params(overrides: Partial<AvailabilityParams> = {}): AvailabilityParams {
  return {
    date,
    timezone,
    now,
    durationMin: 60,
    slotStepMin: 15,
    leadMinutes: 60,
    maxDaysAhead: 30,
    businessHours: [{ weekday: 1, openMinute: 9 * 60, closeMinute: 18 * 60, active: true }],
    staff: [member()],
    ...overrides,
  };
}

const iso = (slot: { startAt: Date }) => slot.startAt.toISOString();

test("genera huecos cada 15 minutos dentro del horario y respeta el cierre", () => {
  const slots = computeAvailability(params());
  assert.equal(slots.length, 33);
  assert.equal(iso(slots[0]!), "2027-03-15T15:00:00.000Z");
  assert.equal(iso(slots.at(-1)!), "2027-03-15T23:00:00.000Z");
});

test("excluye el descanso del profesional", () => {
  const slots = computeAvailability(
    params({
      staff: [
        member({
          rules: [
            {
              weekday: 1,
              startMinute: 9 * 60,
              endMinute: 18 * 60,
              breakStartMinute: 14 * 60,
              breakEndMinute: 15 * 60,
            },
          ],
        }),
      ],
    }),
  );

  const starts = slots.map((slot) => iso(slot));
  assert.ok(!starts.includes("2027-03-15T20:00:00.000Z")); // 14:00 local
  assert.ok(!starts.includes("2027-03-15T20:15:00.000Z"));
  assert.ok(starts.includes("2027-03-15T19:00:00.000Z")); // 13:00
  assert.ok(starts.includes("2027-03-15T21:00:00.000Z")); // 15:00
});

test("quita los huecos que chocan con una cita existente", () => {
  const slots = computeAvailability(
    params({
      staff: [
        member({
          appointments: [
            {
              startAt: new Date("2027-03-15T16:00:00.000Z"), // 10:00 local
              endAt: new Date("2027-03-15T17:00:00.000Z"),
            },
          ],
        }),
      ],
    }),
  );

  const starts = slots.map((slot) => iso(slot));
  assert.ok(starts.includes("2027-03-15T15:00:00.000Z"));
  assert.ok(!starts.includes("2027-03-15T16:00:00.000Z"));
  assert.ok(starts.includes("2027-03-15T17:00:00.000Z"));
});

test("quita los huecos dentro de una ausencia", () => {
  const slots = computeAvailability(
    params({
      staff: [
        member({
          timeOffs: [
            {
              startAt: new Date("2027-03-15T18:00:00.000Z"),
              endAt: new Date("2027-03-15T21:00:00.000Z"),
            },
          ],
        }),
      ],
    }),
  );

  const starts = slots.map((slot) => iso(slot));
  assert.ok(starts.includes("2027-03-15T17:00:00.000Z")); // termina justo al empezar la ausencia
  assert.ok(!starts.includes("2027-03-15T18:00:00.000Z"));
  assert.ok(!starts.includes("2027-03-15T20:00:00.000Z"));
  assert.ok(starts.includes("2027-03-15T21:00:00.000Z"));
});

test("une los huecos de varios profesionales en una sola hora", () => {
  const slots = computeAvailability(
    params({
      staff: [member({ id: "a" }), member({ id: "b" })],
    }),
  );

  assert.equal(slots.length, 33);
  assert.deepEqual(slots[0]?.staffIds, ["a", "b"]);
});

test("no ofrece nada si el negocio está cerrado ese día", () => {
  const slots = computeAvailability(
    params({ businessHours: [{ weekday: 1, openMinute: 540, closeMinute: 1080, active: false }] }),
  );
  assert.equal(slots.length, 0);
});

test("respeta el recorte al horario del negocio", () => {
  const slots = computeAvailability(
    params({
      businessHours: [{ weekday: 1, openMinute: 10 * 60, closeMinute: 16 * 60, active: true }],
    }),
  );

  assert.equal(iso(slots[0]!), "2027-03-15T16:00:00.000Z"); // 10:00 local
  assert.equal(iso(slots.at(-1)!), "2027-03-15T21:00:00.000Z"); // 15:00 local, termina 16:00
});

test("rechaza fechas fuera de la ventana de reserva", () => {
  assert.throws(() => computeAvailability(params({ date: "2027-02-01" })), /Solo puedes consultar/);
  assert.throws(() => computeAvailability(params({ date: "2027-05-01" })), /Solo puedes consultar/);
});

test("no ofrece horas con menos de una hora de anticipación", () => {
  const slots = computeAvailability(
    params({ now: new Date("2027-03-15T14:30:00.000Z") }), // 08:30 local, abre a las 9:00
  );
  assert.equal(iso(slots[0]!), "2027-03-15T15:30:00.000Z"); // 09:30 local
});
