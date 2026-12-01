import type { Booking } from '@schemas/booking';

let counter = 0;

/** Test-data builder with sensible defaults and per-test overrides. */
export function buildBooking(overrides: Partial<Booking> = {}): Booking {
  counter += 1;
  return {
    firstname: 'Ramy',
    lastname: `Tester${Date.now()}${counter}`,
    totalprice: 150 + counter,
    depositpaid: true,
    bookingdates: { checkin: '2026-12-20', checkout: '2026-12-27' },
    additionalneeds: 'Breakfast',
    ...overrides,
  };
}
