/**
 * Relational schema for the "shop" domain used by the DB-validation suite.
 * Money is stored as integer cents to avoid floating-point drift in aggregations.
 */
export const SCHEMA_SQL = /* sql */ `
CREATE TABLE users (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  email       TEXT    NOT NULL UNIQUE COLLATE NOCASE CHECK (email LIKE '%_@_%._%'),
  name        TEXT    NOT NULL CHECK (length(trim(name)) > 0),
  status      TEXT    NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'blocked')),
  created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
) STRICT;

CREATE TABLE products (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  sku          TEXT    NOT NULL UNIQUE,
  name         TEXT    NOT NULL,
  price_cents  INTEGER NOT NULL CHECK (price_cents >= 0),
  stock        INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0)
) STRICT;

CREATE TABLE orders (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status           TEXT    NOT NULL DEFAULT 'pending'
                           CHECK (status IN ('pending', 'paid', 'shipped', 'cancelled')),
  total_cents      INTEGER NOT NULL DEFAULT 0 CHECK (total_cents >= 0),
  idempotency_key  TEXT    UNIQUE,
  created_at       TEXT    NOT NULL DEFAULT (datetime('now'))
) STRICT;

CREATE TABLE order_items (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id          INTEGER NOT NULL REFERENCES orders(id)   ON DELETE CASCADE,
  product_id        INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  quantity          INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_cents  INTEGER NOT NULL CHECK (unit_price_cents >= 0),
  UNIQUE (order_id, product_id)
) STRICT;

-- Local mirror of bookings fetched from an external API (state-consistency pattern).
CREATE TABLE bookings (
  external_id        INTEGER PRIMARY KEY,
  firstname          TEXT    NOT NULL,
  lastname           TEXT    NOT NULL,
  total_price_cents  INTEGER NOT NULL CHECK (total_price_cents >= 0),
  deposit_paid       INTEGER NOT NULL CHECK (deposit_paid IN (0, 1)),
  checkin            TEXT    NOT NULL,
  checkout           TEXT    NOT NULL,
  additional_needs   TEXT,
  synced_at          TEXT    NOT NULL DEFAULT (datetime('now')),
  CHECK (checkout >= checkin)
) STRICT;

CREATE INDEX idx_orders_user        ON orders(user_id);
CREATE INDEX idx_order_items_order  ON order_items(order_id);

-- Business rule enforced in the database itself: items of a shipped/cancelled order are immutable.
CREATE TRIGGER trg_order_items_immutable_insert
BEFORE INSERT ON order_items
WHEN (SELECT status FROM orders WHERE id = NEW.order_id) IN ('shipped', 'cancelled')
BEGIN
  SELECT RAISE(ABORT, 'order is closed');
END;
`;
