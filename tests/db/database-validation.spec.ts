import { mergeTests } from '@playwright/test';
import { test as dbTest, expect } from '@fixtures/db';
import { test as apiTest } from '@fixtures/api';
import { all, get, insertUser, placeOrder, scalar, inTransaction } from '@db/database';
import { rowToBooking, syncBookingFromApi, upsertBooking, type BookingRow } from '@db/bookingSync';
import { buildBooking } from '@helpers/builders';
import { BookingSchema } from '@schemas/booking';
import { assertContract } from '@helpers/validate';

const test = mergeTests(dbTest, apiTest);

const userId = (db: Parameters<typeof scalar>[0], email: string) =>
  scalar<number>(db, 'SELECT id FROM users WHERE email = ?', email);

test.describe('Relational integrity & constraints @db', () => {
  test('foreign keys are enforced (order for a non-existent user is rejected)', ({ db }) => {
    expect(scalar<number>(db, 'PRAGMA foreign_keys')).toBe(1);
    expect(() => db.prepare('INSERT INTO orders (user_id) VALUES (?)').run(9999)).toThrow(
      /FOREIGN KEY constraint failed/,
    );
    expect(scalar<number>(db, 'SELECT COUNT(*) FROM orders')).toBe(0);
  });

  test('a user with orders cannot be deleted (ON DELETE RESTRICT)', ({ db }) => {
    const ana = userId(db, 'ana@example.com');
    placeOrder(db, ana, [{ sku: 'ONESIE', quantity: 1 }]);
    expect(() => db.prepare('DELETE FROM users WHERE id = ?').run(ana)).toThrow(
      /FOREIGN KEY constraint failed/,
    );
  });

  test('deleting an order cascades to its items without leaving orphans', ({ db }) => {
    const { orderId } = placeOrder(db, userId(db, 'ana@example.com'), [
      { sku: 'BACKPACK', quantity: 1 },
      { sku: 'ONESIE', quantity: 1 },
    ]);
    expect(scalar<number>(db, 'SELECT COUNT(*) FROM order_items WHERE order_id = ?', orderId)).toBe(
      2,
    );

    db.prepare('DELETE FROM orders WHERE id = ?').run(orderId);

    expect(scalar<number>(db, 'SELECT COUNT(*) FROM order_items')).toBe(0);
    const orphans = all(
      db,
      `SELECT oi.id FROM order_items oi LEFT JOIN orders o ON o.id = oi.order_id WHERE o.id IS NULL`,
    );
    expect(orphans).toEqual([]);
  });

  test('a product that was sold cannot be deleted (ON DELETE RESTRICT)', ({ db }) => {
    placeOrder(db, userId(db, 'ana@example.com'), [{ sku: 'BACKPACK', quantity: 1 }]);
    expect(() => db.prepare("DELETE FROM products WHERE sku = 'BACKPACK'").run()).toThrow(
      /FOREIGN KEY constraint failed/,
    );
  });

  test('unique email is case-insensitive', ({ db }) => {
    expect(() => insertUser(db, { email: 'ANA@example.com', name: 'Duplicate Ana' })).toThrow(
      /UNIQUE constraint failed: users.email/,
    );
  });

  const invalidRows: Array<{ title: string; sql: string; error: RegExp }> = [
    {
      title: 'malformed e-mail',
      sql: "INSERT INTO users (email, name) VALUES ('not-an-email', 'X')",
      error: /CHECK constraint failed/,
    },
    {
      title: 'blank name',
      sql: "INSERT INTO users (email, name) VALUES ('x@example.com', '   ')",
      error: /CHECK constraint failed/,
    },
    {
      title: 'unknown user status',
      sql: "INSERT INTO users (email, name, status) VALUES ('y@example.com', 'Y', 'ghost')",
      error: /CHECK constraint failed/,
    },
    {
      title: 'negative price',
      sql: "INSERT INTO products (sku, name, price_cents, stock) VALUES ('NEG', 'Neg', -1, 1)",
      error: /CHECK constraint failed/,
    },
    {
      title: 'negative stock',
      sql: "INSERT INTO products (sku, name, price_cents, stock) VALUES ('NEG2', 'Neg', 1, -1)",
      error: /CHECK constraint failed/,
    },
    {
      title: 'NULL in a NOT NULL column',
      sql: "INSERT INTO products (sku, name, price_cents) VALUES ('NULLNAME', NULL, 1)",
      error: /NOT NULL constraint failed/,
    },
  ];

  for (const { title, sql, error } of invalidRows) {
    test(`rejects invalid data: ${title}`, ({ db }) => {
      expect(() => db.exec(sql)).toThrow(error);
    });
  }

  test('order items must have a positive quantity and be unique per product', ({ db }) => {
    const { orderId } = placeOrder(db, userId(db, 'ana@example.com'), [
      { sku: 'BACKPACK', quantity: 1 },
    ]);
    const productId = scalar<number>(db, "SELECT id FROM products WHERE sku = 'BACKPACK'");
    const insert = db.prepare(
      'INSERT INTO order_items (order_id, product_id, quantity, unit_price_cents) VALUES (?, ?, ?, 1)',
    );
    expect(() => insert.run(orderId, productId, 1)).toThrow(/UNIQUE constraint failed/);
    expect(() => insert.run(orderId, 2, 0)).toThrow(/CHECK constraint failed/);
  });

  test('trigger blocks adding items to a closed (shipped) order', ({ db }) => {
    const { orderId } = placeOrder(db, userId(db, 'ana@example.com'), [
      { sku: 'BACKPACK', quantity: 1 },
    ]);
    db.prepare("UPDATE orders SET status = 'shipped' WHERE id = ?").run(orderId);
    expect(() =>
      db
        .prepare(
          'INSERT INTO order_items (order_id, product_id, quantity, unit_price_cents) VALUES (?, 2, 1, 999)',
        )
        .run(orderId),
    ).toThrow(/order is closed/);
  });
});

test.describe('Order totals & aggregations vs business rules @db', () => {
  test('order total equals the sum of quantity × unit price of its lines', ({ db }) => {
    const { orderId, totalCents } = placeOrder(db, userId(db, 'ana@example.com'), [
      { sku: 'BACKPACK', quantity: 2 },
      { sku: 'BIKE-LIGHT', quantity: 1 },
      { sku: 'ONESIE', quantity: 1 },
    ]);
    // 2×29.99 + 9.99 + 7.99 = 77.96
    expect(totalCents).toBe(7796);

    const computed = scalar<number>(
      db,
      'SELECT SUM(quantity * unit_price_cents) FROM order_items WHERE order_id = ?',
      orderId,
    );
    expect(computed).toBe(totalCents);
    expect(scalar<number>(db, 'SELECT total_cents FROM orders WHERE id = ?', orderId)).toBe(
      computed,
    );
  });

  test('reconciliation query finds no order whose stored total drifted from its items', ({
    db,
  }) => {
    placeOrder(db, userId(db, 'ana@example.com'), [{ sku: 'BACKPACK', quantity: 1 }]);
    placeOrder(db, userId(db, 'bruno@example.com'), [{ sku: 'BIKE-LIGHT', quantity: 3 }]);

    const reconcile = `
      SELECT o.id, o.total_cents AS stored, COALESCE(SUM(oi.quantity * oi.unit_price_cents), 0) AS computed
      FROM orders o LEFT JOIN order_items oi ON oi.order_id = o.id
      GROUP BY o.id
      HAVING stored <> computed`;
    expect(all(db, reconcile)).toEqual([]);

    // Negative control: tamper with a total and prove the reconciliation query detects it.
    db.prepare('UPDATE orders SET total_cents = total_cents + 1 WHERE id = 1').run();
    expect(all(db, reconcile)).toHaveLength(1);
  });

  test('per-customer revenue report (GROUP BY / JOIN) matches independent calculation', ({
    db,
  }) => {
    const ana = userId(db, 'ana@example.com');
    const bruno = userId(db, 'bruno@example.com');
    placeOrder(db, ana, [{ sku: 'BACKPACK', quantity: 1 }]); // 2999
    placeOrder(db, ana, [{ sku: 'BIKE-LIGHT', quantity: 2 }]); // 1998
    placeOrder(db, bruno, [{ sku: 'ONESIE', quantity: 1 }]); // 799

    const report = all<{ email: string; orders: number; revenue_cents: number }>(
      db,
      `SELECT u.email, COUNT(DISTINCT o.id) AS orders, SUM(oi.quantity * oi.unit_price_cents) AS revenue_cents
       FROM users u
       JOIN orders o ON o.user_id = u.id
       JOIN order_items oi ON oi.order_id = o.id
       GROUP BY u.id
       ORDER BY revenue_cents DESC`,
    );
    expect(report).toEqual([
      { email: 'ana@example.com', orders: 2, revenue_cents: 4997 },
      { email: 'bruno@example.com', orders: 1, revenue_cents: 799 },
    ]);
  });

  test('order price is a snapshot: later price changes do not alter historical orders', ({
    db,
  }) => {
    const { orderId, totalCents } = placeOrder(db, userId(db, 'ana@example.com'), [
      { sku: 'BACKPACK', quantity: 1 },
    ]);
    db.prepare("UPDATE products SET price_cents = 3999 WHERE sku = 'BACKPACK'").run();

    expect(scalar<number>(db, 'SELECT total_cents FROM orders WHERE id = ?', orderId)).toBe(
      totalCents,
    );
    const second = placeOrder(db, userId(db, 'bruno@example.com'), [
      { sku: 'BACKPACK', quantity: 1 },
    ]);
    expect(second.totalCents).toBe(3999);
  });

  test('stock decreases by exactly the quantity ordered', ({ db }) => {
    const stock = () => scalar<number>(db, "SELECT stock FROM products WHERE sku = 'BACKPACK'");
    expect(stock()).toBe(10);
    placeOrder(db, userId(db, 'ana@example.com'), [{ sku: 'BACKPACK', quantity: 3 }]);
    expect(stock()).toBe(7);
  });
});

test.describe('API ↔ DB state consistency @db', () => {
  test('API booking is mirrored to the DB with identical field values', async ({ db, stubApi }) => {
    const booking = buildBooking({ totalprice: 199.9, depositpaid: false });
    stubApi.setBooking(42, booking);

    const fromApi = await syncBookingFromApi(stubApi.request, db, 42, (raw) =>
      assertContract(BookingSchema, raw),
    );

    const row = get<BookingRow>(db, 'SELECT * FROM bookings WHERE external_id = ?', 42);
    expect(row).toBeDefined();
    expect(rowToBooking(row as BookingRow)).toEqual(fromApi);
    // Money survives the float → integer-cents → float round trip without drift
    expect(row?.total_price_cents).toBe(19990);
  });

  test('re-syncing is idempotent and picks up changes made at the API', async ({ db, stubApi }) => {
    stubApi.setBooking(7, buildBooking({ firstname: 'Before', totalprice: 100 }));
    const parse = (raw: unknown) => assertContract(BookingSchema, raw);

    await syncBookingFromApi(stubApi.request, db, 7, parse);
    await syncBookingFromApi(stubApi.request, db, 7, parse);
    expect(scalar<number>(db, 'SELECT COUNT(*) FROM bookings')).toBe(1);

    stubApi.setBooking(7, buildBooking({ firstname: 'After', totalprice: 250.5 }));
    await syncBookingFromApi(stubApi.request, db, 7, parse);

    const row = get<BookingRow>(db, 'SELECT * FROM bookings WHERE external_id = 7');
    expect(scalar<number>(db, 'SELECT COUNT(*) FROM bookings')).toBe(1);
    expect(row).toMatchObject({ firstname: 'After', total_price_cents: 25050 });
    expect(stubApi.hits).toBe(3);
  });

  test('a failing API call leaves the database untouched', async ({ db, stubApi }) => {
    await expect(
      syncBookingFromApi(stubApi.request, db, 404, (raw) => assertContract(BookingSchema, raw)),
    ).rejects.toThrow(/failed with 404/);
    expect(scalar<number>(db, 'SELECT COUNT(*) FROM bookings')).toBe(0);
  });

  test('contract drift (invalid payload) is rejected before it reaches the DB', async ({
    db,
    stubApi,
  }) => {
    const broken = { ...buildBooking(), totalprice: 'free' } as unknown as ReturnType<
      typeof buildBooking
    >;
    stubApi.setBooking(9, broken);
    await expect(
      syncBookingFromApi(stubApi.request, db, 9, (raw) => assertContract(BookingSchema, raw)),
    ).rejects.toThrow(/Contract violation/);
    expect(scalar<number>(db, 'SELECT COUNT(*) FROM bookings')).toBe(0);
  });

  test('DB rejects inconsistent data even if the client validation is bypassed', ({ db }) => {
    const invalid = buildBooking({
      bookingdates: { checkin: '2026-12-27', checkout: '2026-12-20' },
    });
    expect(() => upsertBooking(db, 1, invalid)).toThrow(/CHECK constraint failed/);
  });

  test('@live real Restful-Booker booking is mirrored into SQLite consistently', async ({
    db,
    request,
    seededBooking,
  }) => {
    // The public sandbox is eventually consistent across instances: wait until the booking is readable.
    await expect
      .poll(async () => (await request.get(`/booking/${seededBooking.id}`)).status(), {
        timeout: 15_000,
      })
      .toBe(200);
    const mirrored = await syncBookingFromApi(request, db, seededBooking.id, (raw) =>
      assertContract(BookingSchema, raw),
    );
    const row = get<BookingRow>(
      db,
      'SELECT * FROM bookings WHERE external_id = ?',
      seededBooking.id,
    );
    expect(mirrored).toMatchObject({
      firstname: seededBooking.data.firstname,
      lastname: seededBooking.data.lastname,
    });
    expect(rowToBooking(row as BookingRow)).toMatchObject({
      firstname: seededBooking.data.firstname,
      totalprice: seededBooking.data.totalprice,
      bookingdates: seededBooking.data.bookingdates,
    });
  });
});

test.describe('Idempotency & transactions @db', () => {
  test('replaying an order with the same idempotency key creates no duplicate', ({ db }) => {
    const ana = userId(db, 'ana@example.com');
    const first = placeOrder(db, ana, [{ sku: 'BACKPACK', quantity: 1 }], 'req-123');
    const retry = placeOrder(db, ana, [{ sku: 'BACKPACK', quantity: 1 }], 'req-123');

    expect(first.replayed).toBe(false);
    expect(retry).toEqual({ ...first, replayed: true });
    expect(scalar<number>(db, 'SELECT COUNT(*) FROM orders')).toBe(1);
    // stock was only reserved once
    expect(scalar<number>(db, "SELECT stock FROM products WHERE sku = 'BACKPACK'")).toBe(9);
  });

  test('the idempotency key is also enforced by the database (UNIQUE)', ({ db }) => {
    const ana = userId(db, 'ana@example.com');
    db.prepare("INSERT INTO orders (user_id, idempotency_key) VALUES (?, 'dup')").run(ana);
    expect(() =>
      db.prepare("INSERT INTO orders (user_id, idempotency_key) VALUES (?, 'dup')").run(ana),
    ).toThrow(/UNIQUE constraint failed: orders.idempotency_key/);
  });

  test('insufficient stock on the 2nd line rolls back the entire order', ({ db }) => {
    const snapshot = () => ({
      orders: scalar<number>(db, 'SELECT COUNT(*) FROM orders'),
      items: scalar<number>(db, 'SELECT COUNT(*) FROM order_items'),
      stock: all(db, 'SELECT sku, stock FROM products ORDER BY sku'),
    });
    const before = snapshot();

    expect(() =>
      placeOrder(db, userId(db, 'ana@example.com'), [
        { sku: 'BACKPACK', quantity: 2 }, // valid: would have reserved stock
        { sku: 'ONESIE', quantity: 99 }, // only 2 in stock → fails
      ]),
    ).toThrow(/Insufficient stock for ONESIE/);

    expect(snapshot()).toEqual(before);
  });

  test('unknown SKU and blocked user are rejected atomically', ({ db }) => {
    expect(() =>
      placeOrder(db, userId(db, 'ana@example.com'), [
        { sku: 'BIKE-LIGHT', quantity: 1 },
        { sku: 'DOES-NOT-EXIST', quantity: 1 },
      ]),
    ).toThrow(/Unknown SKU/);
    expect(() =>
      placeOrder(db, userId(db, 'carla@example.com'), [{ sku: 'BACKPACK', quantity: 1 }]),
    ).toThrow(/is blocked/);

    expect(scalar<number>(db, 'SELECT COUNT(*) FROM orders')).toBe(0);
    expect(scalar<number>(db, "SELECT stock FROM products WHERE sku = 'BIKE-LIGHT'")).toBe(5);
  });

  test('inTransaction commits on success and rolls back on error', ({ db }) => {
    inTransaction(db, () => insertUser(db, { email: 'ok@example.com', name: 'Committed' }));
    expect(scalar<number>(db, "SELECT COUNT(*) FROM users WHERE email = 'ok@example.com'")).toBe(1);

    expect(() =>
      inTransaction(db, () => {
        insertUser(db, { email: 'temp@example.com', name: 'Temp' });
        throw new Error('boom');
      }),
    ).toThrow('boom');
    expect(scalar<number>(db, "SELECT COUNT(*) FROM users WHERE email = 'temp@example.com'")).toBe(
      0,
    );
  });

  test('stock can never go negative: sequential orders drain it exactly, the next one fails', ({
    db,
  }) => {
    const ana = userId(db, 'ana@example.com');
    placeOrder(db, ana, [{ sku: 'ONESIE', quantity: 1 }]);
    placeOrder(db, ana, [{ sku: 'ONESIE', quantity: 1 }]);
    expect(() => placeOrder(db, ana, [{ sku: 'ONESIE', quantity: 1 }])).toThrow(
      /Insufficient stock/,
    );
    expect(scalar<number>(db, "SELECT stock FROM products WHERE sku = 'ONESIE'")).toBe(0);
  });
});

test.describe('Parameterised queries & SQL-injection safety @db', () => {
  const payloads = [
    "' OR '1'='1",
    "'; DROP TABLE users; --",
    "ana@example.com' --",
    "' UNION SELECT id, email, name, status, created_at FROM users --",
  ];

  for (const payload of payloads) {
    test(`bound parameter treats payload as plain data: ${payload}`, ({ db }) => {
      const rows = all(db, 'SELECT * FROM users WHERE email = ?', payload);
      expect(rows).toEqual([]);
      // schema and data intact
      expect(scalar<number>(db, 'SELECT COUNT(*) FROM users')).toBe(3);
    });
  }

  test('negative control: naive string concatenation WOULD be exploitable', ({ db }) => {
    const payload = "' OR '1'='1";
    const vulnerable = all(db, `SELECT * FROM users WHERE email = '${payload}'`);
    expect(vulnerable).toHaveLength(3); // proves the payload is dangerous when concatenated
    expect(all(db, 'SELECT * FROM users WHERE email = ?', payload)).toHaveLength(0);
  });

  test('malicious values are stored verbatim and read back unchanged', ({ db }) => {
    const evil = "Robert'); DROP TABLE users;--";
    const id = insertUser(db, { email: 'bobby@example.com', name: evil });
    expect(get<{ name: string }>(db, 'SELECT name FROM users WHERE id = ?', id)?.name).toBe(evil);
    expect(scalar<number>(db, 'SELECT COUNT(*) FROM users')).toBe(4);
  });

  test('stacked statements are impossible through a prepared statement', ({ db }) => {
    // node:sqlite's prepare() only compiles the first statement; the injected DROP never runs.
    db.prepare('SELECT * FROM users WHERE id = ?; DROP TABLE users;').get(1);
    expect(scalar<number>(db, 'SELECT COUNT(*) FROM users')).toBe(3);
  });

  test('LIKE wildcards in user input are escaped explicitly', ({ db }) => {
    const term = '%';
    const escaped = term.replace(/[\\%_]/g, (c) => `\\${c}`);
    const rows = all(db, "SELECT id FROM users WHERE name LIKE ? ESCAPE '\\'", `%${escaped}%`);
    expect(rows).toEqual([]);
  });
});
