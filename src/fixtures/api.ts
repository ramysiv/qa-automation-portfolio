import { test as base, expect, request, type APIRequestContext } from '@playwright/test';
import { BookerClient } from '@api/BookerClient';
import { buildBooking } from '@helpers/builders';
import { BookingSchema, CreateBookingResponseSchema, type Booking } from '@schemas/booking';
import { assertContract } from '@helpers/validate';

interface ApiFixtures {
  booker: BookerClient;
  /** JSONPlaceholder request context (separate base URL). */
  placeholder: APIRequestContext;
  /** A booking created through the API and deleted automatically after the test. */
  seededBooking: { id: number; data: Booking };
}

export const test = base.extend<ApiFixtures>({
  booker: async ({ request }, use) => {
    await use(new BookerClient(request));
  },

  // eslint-disable-next-line no-empty-pattern -- Playwright fixtures require destructuring
  placeholder: async ({}, use) => {
    const ctx = await request.newContext({
      baseURL: process.env.API_JSONPLACEHOLDER_URL ?? 'https://jsonplaceholder.typicode.com',
      extraHTTPHeaders: { Accept: 'application/json' },
    });
    await use(ctx);
    await ctx.dispose();
  },

  seededBooking: async ({ booker }, use) => {
    const data = buildBooking();
    const res = await booker.create(data);
    expect(res.status()).toBe(200);
    const created = assertContract(CreateBookingResponseSchema, await res.json());
    await use({ id: created.bookingid, data });
    // Teardown: leave the shared public environment clean (ignore if the test already deleted it)
    await booker.remove(created.bookingid);
  },
});

export { expect, BookingSchema };
