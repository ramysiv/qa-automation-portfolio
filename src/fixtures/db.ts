import { test as base, expect, request, type APIRequestContext } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { openSeededDatabase, type Db } from '@db/database';
import type { Booking } from '@schemas/booking';

export interface StubApi {
  /** Request context pointed at the in-process stub service. */
  request: APIRequestContext;
  /** Create or replace the booking the stub serves for `GET /booking/:id`. */
  setBooking(id: number, booking: Booking): void;
  /** Number of requests the stub received (to prove no extra calls were made). */
  readonly hits: number;
}

interface DbFixtures {
  /** Fresh, seeded in-memory database per test: no shared state, safe to run fully parallel. */
  db: Db;
  /** Deterministic in-process HTTP service standing in for the booking API. */
  stubApi: StubApi;
}

export const test = base.extend<DbFixtures>({
  // eslint-disable-next-line no-empty-pattern -- Playwright fixtures require destructuring
  db: async ({}, use) => {
    const db = openSeededDatabase();
    await use(db);
    db.close();
  },

  // eslint-disable-next-line no-empty-pattern -- Playwright fixtures require destructuring
  stubApi: async ({}, use) => {
    const bookings = new Map<number, Booking>();
    let hits = 0;
    const server: Server = createServer((req, res) => {
      hits += 1;
      const match = /^\/booking\/(\d+)$/.exec(req.url ?? '');
      const booking = match ? bookings.get(Number(match[1])) : undefined;
      res.setHeader('Content-Type', 'application/json');
      if (!booking) {
        res.statusCode = 404;
        res.end(JSON.stringify({ error: 'Not Found' }));
        return;
      }
      res.end(JSON.stringify(booking));
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    const ctx = await request.newContext({ baseURL: `http://127.0.0.1:${port}` });

    await use({
      request: ctx,
      setBooking: (id, booking) => void bookings.set(id, booking),
      get hits() {
        return hits;
      },
    });

    await ctx.dispose();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  },
});

export { expect };
