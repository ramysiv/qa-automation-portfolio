import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { SCHEMA_SQL } from './schema.sql';

export type Db = DatabaseSync;

export interface NewUser {
  email: string;
  name: string;
  status?: 'active' | 'blocked';
}

export interface OrderLine {
  sku: string;
  quantity: number;
}

export interface PlacedOrder {
  orderId: number;
  totalCents: number;
  /** true when an order with the same idempotency key already existed and was returned as-is */
  replayed: boolean;
}

/**
 * Opens a database (in-memory by default), enables foreign-key enforcement
 * (SQLite has it OFF by default!) and applies the schema.
 */
export function openDatabase(file = ':memory:'): Db {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA_SQL);
  return db;
}

/** Runs `fn` inside a transaction: COMMIT on success, ROLLBACK (and rethrow) on any error. */
export function inTransaction<T>(db: Db, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

/** Typed helper: always parameterised, never string-concatenated. */
export function all<T extends object>(db: Db, sql: string, ...params: SQLInputValue[]): T[] {
  return db.prepare(sql).all(...params) as T[];
}

export function get<T extends object>(
  db: Db,
  sql: string,
  ...params: SQLInputValue[]
): T | undefined {
  return db.prepare(sql).get(...params) as T | undefined;
}

export function scalar<T extends number | string>(
  db: Db,
  sql: string,
  ...params: SQLInputValue[]
): T {
  const row = db.prepare(sql).get(...params) as Record<string, T> | undefined;
  if (!row) throw new Error(`Query returned no rows: ${sql}`);
  return Object.values(row)[0] as T;
}

export function insertUser(db: Db, user: NewUser): number {
  const res = db
    .prepare('INSERT INTO users (email, name, status) VALUES (?, ?, ?)')
    .run(user.email, user.name, user.status ?? 'active');
  return Number(res.lastInsertRowid);
}

/** Deterministic reference data used by the specs. Prices in cents. */
export function seed(db: Db): void {
  inTransaction(db, () => {
    insertUser(db, { email: 'ana@example.com', name: 'Ana Souza' });
    insertUser(db, { email: 'bruno@example.com', name: 'Bruno Lima' });
    insertUser(db, { email: 'carla@example.com', name: 'Carla Dias', status: 'blocked' });

    const insertProduct = db.prepare(
      'INSERT INTO products (sku, name, price_cents, stock) VALUES (?, ?, ?, ?)',
    );
    insertProduct.run('BACKPACK', 'Sauce Labs Backpack', 2999, 10);
    insertProduct.run('BIKE-LIGHT', 'Sauce Labs Bike Light', 999, 5);
    insertProduct.run('ONESIE', 'Sauce Labs Onesie', 799, 2);
  });
}

/** Opens an in-memory database already loaded with reference data. */
export function openSeededDatabase(): Db {
  const db = openDatabase();
  seed(db);
  return db;
}

/**
 * Places an order atomically:
 *  - validates the user is active,
 *  - snapshots the current unit price into each line,
 *  - decrements stock (fails if insufficient),
 *  - stores the computed total.
 * Any failure rolls the *whole* order back. Supplying an `idempotencyKey` makes retries safe.
 */
export function placeOrder(
  db: Db,
  userId: number,
  lines: OrderLine[],
  idempotencyKey?: string,
): PlacedOrder {
  if (idempotencyKey) {
    const existing = get<{ id: number; total_cents: number }>(
      db,
      'SELECT id, total_cents FROM orders WHERE idempotency_key = ?',
      idempotencyKey,
    );
    if (existing) {
      return { orderId: existing.id, totalCents: existing.total_cents, replayed: true };
    }
  }

  return inTransaction(db, () => {
    const user = get<{ status: string }>(db, 'SELECT status FROM users WHERE id = ?', userId);
    if (!user) throw new Error(`User ${userId} not found`);
    if (user.status !== 'active') throw new Error(`User ${userId} is ${user.status}`);

    const orderId = Number(
      db
        .prepare('INSERT INTO orders (user_id, idempotency_key) VALUES (?, ?)')
        .run(userId, idempotencyKey ?? null).lastInsertRowid,
    );

    let totalCents = 0;
    for (const line of lines) {
      const product = get<{ id: number; price_cents: number }>(
        db,
        'SELECT id, price_cents FROM products WHERE sku = ?',
        line.sku,
      );
      if (!product) throw new Error(`Unknown SKU ${line.sku}`);

      const reserved = db
        .prepare('UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?')
        .run(line.quantity, product.id, line.quantity);
      if (reserved.changes === 0) throw new Error(`Insufficient stock for ${line.sku}`);

      db.prepare(
        'INSERT INTO order_items (order_id, product_id, quantity, unit_price_cents) VALUES (?, ?, ?, ?)',
      ).run(orderId, product.id, line.quantity, product.price_cents);
      totalCents += product.price_cents * line.quantity;
    }

    db.prepare('UPDATE orders SET total_cents = ? WHERE id = ?').run(totalCents, orderId);
    return { orderId, totalCents, replayed: false };
  });
}
