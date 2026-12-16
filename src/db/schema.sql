-- PayHub Database Schema
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS customers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    phone TEXT,
    currency TEXT NOT NULL DEFAULT 'USD',
    balance INTEGER NOT NULL DEFAULT 0, -- in cents
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS payment_methods (
    id TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK(type IN ('card', 'bank_account', 'digital_wallet')),
    brand TEXT,
    last4 TEXT NOT NULL,
    exp_month INTEGER,
    exp_year INTEGER,
    is_default INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS charges (
    id TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    payment_method_id TEXT REFERENCES payment_methods(id) ON DELETE SET NULL,
    amount INTEGER NOT NULL CHECK (amount > 0), -- in cents
    currency TEXT NOT NULL DEFAULT 'USD',
    status TEXT NOT NULL CHECK(status IN ('pending', 'succeeded', 'failed', 'partially_refunded', 'refunded')),
    amount_refunded INTEGER NOT NULL DEFAULT 0,
    description TEXT,
    statement_descriptor TEXT,
    failure_code TEXT,
    failure_message TEXT,
    metadata TEXT, -- JSON string
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS refunds (
    id TEXT PRIMARY KEY,
    charge_id TEXT NOT NULL REFERENCES charges(id) ON DELETE RESTRICT,
    amount INTEGER NOT NULL CHECK (amount > 0), -- in cents
    currency TEXT NOT NULL,
    reason TEXT CHECK(reason IN ('duplicate', 'fraudulent', 'requested_by_customer', 'other')),
    status TEXT NOT NULL CHECK(status IN ('succeeded', 'failed')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS transactions (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL CHECK(type IN ('charge', 'refund', 'adjustment', 'payout')),
    source_id TEXT NOT NULL,
    customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    amount INTEGER NOT NULL, -- in cents (positive for credit, negative for debit)
    fee INTEGER NOT NULL DEFAULT 0, -- processing fee in cents
    net INTEGER NOT NULL, -- amount - fee
    currency TEXT NOT NULL,
    status TEXT NOT NULL,
    description TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS payouts (
    id TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    amount INTEGER NOT NULL CHECK (amount > 0), -- in cents
    currency TEXT NOT NULL DEFAULT 'LSL',
    destination_type TEXT NOT NULL DEFAULT 'm-pesa',
    destination_number TEXT,
    status TEXT NOT NULL CHECK(status IN ('pending', 'succeeded', 'failed')),
    description TEXT,
    failure_code TEXT,
    failure_message TEXT,
    metadata TEXT, -- JSON string
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS webhook_endpoints (
    id TEXT PRIMARY KEY,
    url TEXT NOT NULL,
    events TEXT NOT NULL DEFAULT '["*"]', -- JSON array of subscribed event types
    secret TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'disabled')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS webhook_events (
    id TEXT PRIMARY KEY,
    event_type TEXT NOT NULL,
    payload TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_customers_email ON customers(email);
CREATE INDEX IF NOT EXISTS idx_payment_methods_customer ON payment_methods(customer_id);
CREATE INDEX IF NOT EXISTS idx_charges_customer ON charges(customer_id);
CREATE INDEX IF NOT EXISTS idx_charges_status ON charges(status);
CREATE INDEX IF NOT EXISTS idx_charges_created ON charges(created_at);
CREATE INDEX IF NOT EXISTS idx_refunds_charge ON refunds(charge_id);
CREATE INDEX IF NOT EXISTS idx_transactions_customer ON transactions(customer_id);
CREATE INDEX IF NOT EXISTS idx_transactions_created ON transactions(created_at);
CREATE INDEX IF NOT EXISTS idx_payouts_customer ON payouts(customer_id);
CREATE INDEX IF NOT EXISTS idx_payouts_created ON payouts(created_at);
CREATE INDEX IF NOT EXISTS idx_webhook_events_created ON webhook_events(created_at);
