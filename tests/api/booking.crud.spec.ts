import { test, expect } from '@fixtures/api';
import { buildBooking } from '@helpers/builders';
import {
  AuthResponseSchema,
  BookingIdListSchema,
  BookingSchema,
  CreateBookingResponseSchema,
} from '@schemas/booking';
import { assertContract } from '@helpers/validate';

test.describe('Restful-Booker: health & auth', () => {
  test('ping returns 201 @smoke', async ({ booker }) => {
    const res = await booker.ping();
    expect(res.status()).toBe(201);
  });

  test('valid credentials return a token matching the contract', async ({ booker }) => {
    const res = await booker.authenticate();
    expect(res.status()).toBe(200);
    assertContract(AuthResponseSchema, await res.json());
  });

  test('invalid credentials do not return a token', async ({ booker }) => {
    const res = await booker.authenticate('admin', 'definitely-wrong');
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).not.toHaveProperty('token');
    expect(body).toHaveProperty('reason', 'Bad credentials');
  });
});

test.describe('Restful-Booker: booking CRUD', () => {
  test('list bookings matches contract @smoke', async ({ booker }) => {
    const res = await booker.list();
    expect(res.status()).toBe(200);
    const ids = assertContract(BookingIdListSchema, await res.json());
    expect(ids.length).toBeGreaterThan(0);
  });

  test('create → read: persisted data equals the payload', async ({ booker }) => {
    const payload = buildBooking({ firstname: 'Ada' });
    const createRes = await booker.create(payload);
    expect(createRes.status()).toBe(200);
    const created = assertContract(CreateBookingResponseSchema, await createRes.json());
    expect(created.booking).toEqual(payload);

    try {
      const getRes = await booker.get(created.bookingid);
      expect(getRes.status()).toBe(200);
      expect(assertContract(BookingSchema, await getRes.json())).toEqual(payload);
    } finally {
      await booker.remove(created.bookingid);
    }
  });

  test('full update (PUT) replaces the resource', async ({ booker, seededBooking }) => {
    const replacement = buildBooking({ firstname: 'Grace', totalprice: 999 });
    const res = await booker.update(seededBooking.id, replacement);
    expect(res.status()).toBe(200);
    expect(assertContract(BookingSchema, await res.json())).toEqual(replacement);
  });

  test('partial update (PATCH) changes only the given fields', async ({
    booker,
    seededBooking,
  }) => {
    const res = await booker.patch(seededBooking.id, { firstname: 'Linus', totalprice: 321 });
    expect(res.status()).toBe(200);
    const updated = assertContract(BookingSchema, await res.json());
    expect(updated).toMatchObject({
      firstname: 'Linus',
      totalprice: 321,
      lastname: seededBooking.data.lastname,
    });
  });

  test('delete removes the resource (then 404)', async ({ booker, seededBooking }) => {
    const del = await booker.remove(seededBooking.id);
    expect(del.status()).toBe(201); // Restful-Booker quirk: 201 Created on delete
    const after = await booker.get(seededBooking.id);
    expect(after.status()).toBe(404);
  });

  test('filtering by lastname finds the seeded booking', async ({ booker, seededBooking }) => {
    const res = await booker.list({ lastname: seededBooking.data.lastname });
    expect(res.status()).toBe(200);
    const ids = assertContract(BookingIdListSchema, await res.json());
    expect(ids.map((i) => i.bookingid)).toContain(seededBooking.id);
  });
});

test.describe('Restful-Booker: negative scenarios', () => {
  test('delete without credentials is forbidden', async ({ booker, seededBooking }) => {
    const res = await booker.removeWithoutAuth(seededBooking.id);
    expect(res.status()).toBe(403);
  });

  test('unknown booking id returns 404', async ({ booker }) => {
    const res = await booker.get(999_999_999);
    expect(res.status()).toBe(404);
  });

  test('malformed payload is rejected (not a 2xx)', async ({ request }) => {
    const res = await request.post('/booking', { data: { firstname: 'OnlyName' } });
    expect(res.ok()).toBe(false);
  });
});
