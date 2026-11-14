const db = require('./index');
const { generateId } = require('../utils/id');

function seedDatabase() {
  console.log('[Seed] Seeding database with realistic demo payments data...');

  const runSeeder = db.transaction(() => {
    // Clear existing data in reverse dependency order
    db.exec(`
      DELETE FROM webhook_events;
      DELETE FROM webhook_endpoints;
      DELETE FROM transactions;
      DELETE FROM refunds;
      DELETE FROM charges;
      DELETE FROM payment_methods;
      DELETE FROM customers;
    `);

    // 1. Customers
    const customersData = [
      { id: generateId('cus'), name: 'Sarah Connor', email: 'sarah.connor@skyline.io', phone: '+1-555-0101', currency: 'USD' },
      { id: generateId('cus'), name: 'Marcus Vance', email: 'marcus.v@apexlogistics.com', phone: '+1-555-0102', currency: 'USD' },
      { id: generateId('cus'), name: 'Elena Rostova', email: 'elena@novatech.co', phone: '+1-555-0103', currency: 'EUR' },
      { id: generateId('cus'), name: 'Devon Miles', email: 'devon.miles@knightindustries.org', phone: '+1-555-0104', currency: 'USD' },
    ];

    const insertCustomer = db.prepare(`
      INSERT INTO customers (id, name, email, phone, currency, balance, created_at)
      VALUES (?, ?, ?, ?, ?, ?, datetime('now', ?))
    `);

    // 2. Payment Methods
    const insertPm = db.prepare(`
      INSERT INTO payment_methods (id, customer_id, type, brand, last4, exp_month, exp_year, is_default, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now', ?))
    `);

    // 3. Charges
    const insertCharge = db.prepare(`
      INSERT INTO charges (id, customer_id, payment_method_id, amount, currency, status, amount_refunded, description, statement_descriptor, failure_code, failure_message, metadata, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', ?))
    `);

    // 4. Ledger transactions
    const insertTxn = db.prepare(`
      INSERT INTO transactions (id, type, source_id, customer_id, amount, fee, net, currency, status, description, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', ?))
    `);

    // 5. Refunds
    const insertRefund = db.prepare(`
      INSERT INTO refunds (id, charge_id, amount, currency, reason, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, datetime('now', ?))
    `);

    // Insert Sarah Connor
    const sarah = customersData[0];
    insertCustomer.run(sarah.id, sarah.name, sarah.email, sarah.phone, sarah.currency, 15000, '-5 days');

    const sarahVisa = generateId('pm');
    insertPm.run(sarahVisa, sarah.id, 'card', 'Visa', '4242', 8, 2029, 1, '-5 days');

    const sarahCharge1 = generateId('ch');
    insertCharge.run(sarahCharge1, sarah.id, sarahVisa, 12000, 'USD', 'succeeded', 0, 'Annual Software Subscription', 'PAYHUB*ANNUAL', null, null, JSON.stringify({ plan: 'pro_annual' }), '-4 days');
    insertTxn.run(generateId('txn'), 'charge', sarahCharge1, sarah.id, 12000, 378, 11622, 'USD', 'available', 'Annual Software Subscription', '-4 days');

    const sarahCharge2 = generateId('ch');
    insertCharge.run(sarahCharge2, sarah.id, sarahVisa, 3000, 'USD', 'succeeded', 0, 'Additional 5 Seat Licenses', 'PAYHUB*SEATS', null, null, JSON.stringify({ seats: 5 }), '-2 days');
    insertTxn.run(generateId('txn'), 'charge', sarahCharge2, sarah.id, 3000, 117, 2883, 'USD', 'available', 'Additional 5 Seat Licenses', '-2 days');

    // Insert Marcus Vance (with partial refund)
    const marcus = customersData[1];
    insertCustomer.run(marcus.id, marcus.name, marcus.email, marcus.phone, marcus.currency, 2500, '-7 days');

    const marcusMastercard = generateId('pm');
    insertPm.run(marcusMastercard, marcus.id, 'card', 'Mastercard', '5555', 11, 2027, 1, '-7 days');

    const marcusCharge = generateId('ch');
    insertCharge.run(marcusCharge, marcus.id, marcusMastercard, 7500, 'USD', 'partially_refunded', 5000, 'Consulting retainer fee', 'PAYHUB*CONSULT', null, null, JSON.stringify({ project: 'logistics_api' }), '-6 days');
    insertTxn.run(generateId('txn'), 'charge', marcusCharge, marcus.id, 7500, 248, 7252, 'USD', 'available', 'Consulting retainer fee', '-6 days');

    const marcusRefund = generateId('ref');
    insertRefund.run(marcusRefund, marcusCharge, 5000, 'USD', 'requested_by_customer', 'succeeded', '-3 days');
    insertTxn.run(generateId('txn'), 'refund', marcusRefund, marcus.id, -5000, 0, -5000, 'USD', 'available', `Refund for charge ${marcusCharge}`, '-3 days');

    // Insert Elena Rostova (with failed charge demo)
    const elena = customersData[2];
    insertCustomer.run(elena.id, elena.name, elena.email, elena.phone, elena.currency, 0, '-3 days');

    const elenaAmex = generateId('pm');
    insertPm.run(elenaAmex, elena.id, 'card', 'Amex', '0005', 4, 2026, 1, '-3 days');

    const elenaFailedCharge = generateId('ch');
    insertCharge.run(elenaFailedCharge, elena.id, elenaAmex, 19900, 'EUR', 'failed', 0, 'Enterprise Cloud Tier', 'PAYHUB*CLOUD', 'card_declined', 'Your card was declined.', JSON.stringify({ error_code: 'do_not_honor' }), '-1 days');

    // Insert Devon Miles
    const devon = customersData[3];
    insertCustomer.run(devon.id, devon.name, devon.email, devon.phone, devon.currency, 9900, '-10 days');
    const devonBank = generateId('pm');
    insertPm.run(devonBank, devon.id, 'bank_account', 'Chase ACH', '8812', null, null, 1, '-10 days');

    const devonCharge = generateId('ch');
    insertCharge.run(devonCharge, devon.id, devonBank, 9900, 'USD', 'succeeded', 0, 'Fleet monitoring subscription', 'PAYHUB*FLEET', null, null, JSON.stringify({ fleet_id: 'KNIGHT-1' }), '-8 days');
    insertTxn.run(generateId('txn'), 'charge', devonCharge, devon.id, 9900, 317, 9583, 'USD', 'available', 'Fleet monitoring subscription', '-8 days');

    // Webhook Endpoint
    const insertWhk = db.prepare(`
      INSERT INTO webhook_endpoints (id, url, events, secret, status)
      VALUES (?, ?, ?, ?, 'active')
    `);
    insertWhk.run(generateId('whk'), 'https://webhook.site/payhub-demo', JSON.stringify(['charge.succeeded', 'charge.failed', 'charge.refunded']), 'whsec_demo_secret_key');

    console.log('[Seed] Database seeded successfully!');
  });

  runSeeder();
}

if (require.main === module) {
  seedDatabase();
}

module.exports = { seedDatabase };
