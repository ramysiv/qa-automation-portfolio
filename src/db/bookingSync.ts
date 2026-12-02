import type { APIRequestContext } from '@playwright/test';
import type { Booking } from '@schemas/booking';
import type { Db } from './database';

export interface BookingRow {
  external_id: number;
  firstname: string;
  lastname: string;
  total_price_cents: number;
  deposit_paid: number;
  checkin: string;
  checkout: string;
  additional_needs: string | null;
}

/** Idempotent upsert of one API booking into the local `bookings` mirror table. */
export function upsertBooking(db: Db, externalId: number, booking: Booking): void {
  db.prepare(
    `INSERT INTO bookings
       (external_id, firstname, lastname, total_price_cents, deposit_paid, checkin, checkout, additional_needs)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(external_id) DO UPDATE SET
       firstname = excluded.firstname,
       lastname = excluded.lastname,
       total_price_cents = excluded.total_price_cents,
       deposit_paid = excluded.deposit_paid,
       checkin = excluded.checkin,
       checkout = excluded.checkout,
       additional_needs = excluded.additional_needs,
       synced_at = datetime('now')`,
  ).run(
    externalId,
    booking.firstname,
    booking.lastname,
    Math.round(booking.totalprice * 100),
    booking.depositpaid ? 1 : 0,
    booking.bookingdates.checkin,
    booking.bookingdates.checkout,
    booking.additionalneeds ?? null,
  );
}

/** Pulls `GET /booking/:id` from the API and mirrors it into the database. */
export async function syncBookingFromApi(
  request: APIRequestContext,
  db: Db,
  id: number,
  parse: (raw: unknown) => Booking,
): Promise<Booking> {
  const res = await request.get(`/booking/${id}`);
  if (!res.ok()) throw new Error(`GET /booking/${id} failed with ${res.status()}`);
  const booking = parse(await res.json());
  upsertBooking(db, id, booking);
  return booking;
}

/** Maps a DB row back to the API shape so the two sides can be compared field by field. */
export function rowToBooking(row: BookingRow): Booking {
  return {
    firstname: row.firstname,
    lastname: row.lastname,
    totalprice: row.total_price_cents / 100,
    depositpaid: row.deposit_paid === 1,
    bookingdates: { checkin: row.checkin, checkout: row.checkout },
    ...(row.additional_needs === null ? {} : { additionalneeds: row.additional_needs }),
  };
}
