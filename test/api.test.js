const { test, before, after } = require('node:test');
const assert = require('node:assert');
const http = require('http');

// Set in-memory or test database
process.env.DB_PATH = './data/test_payhub.db';
process.env.PORT = '3099';

const app = require('../src/app');
const db = require('../src/db');
let server;
const BASE_URL = 'http://localhost:3099';

function request(path, options = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const req = http.request(url, {
      method: options.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    }, (res) => {
      let rawData = '';
      res.on('data', (chunk) => { rawData += chunk; });
      res.on('end', () => {
        let json = null;
        try {
          json = JSON.parse(rawData);
        } catch (e) {
          json = rawData;
        }
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: json,
        });
      });
    });

    req.on('error', reject);
    if (options.body) {
      req.write(typeof options.body === 'string' ? options.body : JSON.stringify(options.body));
    }
    req.end();
  });
}

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(3099, resolve);
  });
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
  const fs = require('fs');
  if (fs.existsSync('./data/test_payhub.db')) fs.unlinkSync('./data/test_payhub.db');
  if (fs.existsSync('./data/test_payhub.db-wal')) fs.unlinkSync('./data/test_payhub.db-wal');
  if (fs.existsSync('./data/test_payhub.db-shm')) fs.unlinkSync('./data/test_payhub.db-shm');
});

test('GET /health returns 200 and healthy status', async () => {
  const res = await request('/health');
  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.body.status, 'ok');
  assert.strictEqual(res.body.service, 'payhub-api');
});

test('GET /api/openapi.json returns valid OpenAPI 3.0 document', async () => {
  const res = await request('/api/openapi.json');
  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.body.openapi, '3.0.0');
  assert.ok(res.body.paths['/api/charges']);
});

test('GET /docs renders interactive HTML documentation', async () => {
  const res = await request('/docs');
  assert.strictEqual(res.status, 200);
  assert.ok(res.body.includes('PayHub Payment Processing REST API'));
});

test('Complete Payment Lifecycle: Customer -> Card -> Charge -> Refund -> Ledger -> Analytics', async () => {
  // 1. Create Customer
  const custRes = await request('/api/customers', {
    method: 'POST',
    body: {
      name: 'John Doe',
      email: 'john.doe@test.com',
      phone: '+1-555-9988',
      currency: 'USD',
    },
  });
  assert.strictEqual(custRes.status, 201);
  assert.ok(custRes.body.data.id.startsWith('cus_'));
  const customerId = custRes.body.data.id;

  // 2. Add Payment Method
  const pmRes = await request(`/api/customers/${customerId}/payment-methods`, {
    method: 'POST',
    body: {
      type: 'card',
      brand: 'Visa',
      last4: '4242',
      exp_month: 12,
      exp_year: 2028,
      is_default: true,
    },
  });
  assert.strictEqual(pmRes.status, 201);
  assert.strictEqual(pmRes.body.data.customer_id, customerId);
  const paymentMethodId = pmRes.body.data.id;

  // 3. Process Charge ($50.00 = 5000 cents)
  const chargeRes = await request('/api/charges', {
    method: 'POST',
    body: {
      customer_id: customerId,
      payment_method_id: paymentMethodId,
      amount: 5000,
      description: 'E-commerce Checkout #101',
    },
  });
  assert.strictEqual(chargeRes.status, 201);
  assert.strictEqual(chargeRes.body.data.status, 'succeeded');
  assert.strictEqual(chargeRes.body.data.amount, 5000);
  const chargeId = chargeRes.body.data.id;

  // 4. Test Simulated Declined Charge
  const failedChargeRes = await request('/api/charges', {
    method: 'POST',
    body: {
      customer_id: customerId,
      amount: 2500,
      simulate_failure: true,
      failure_code: 'card_declined',
    },
  });
  assert.strictEqual(failedChargeRes.status, 402);
  assert.strictEqual(failedChargeRes.body.data.status, 'failed');

  // 5. Partial Refund ($20.00 = 2000 cents)
  const refund1 = await request('/api/refunds', {
    method: 'POST',
    body: {
      charge_id: chargeId,
      amount: 2000,
      reason: 'requested_by_customer',
    },
  });
  assert.strictEqual(refund1.status, 201);
  assert.strictEqual(refund1.body.data.amount, 2000);

  // 6. Inspect Charge Details (should now be partially_refunded)
  const chargeCheck = await request(`/api/charges/${chargeId}`);
  assert.strictEqual(chargeCheck.status, 200);
  assert.strictEqual(chargeCheck.body.data.status, 'partially_refunded');
  assert.strictEqual(chargeCheck.body.data.amount_refunded, 2000);
  assert.strictEqual(chargeCheck.body.data.refundable_amount, 3000);

  // 7. Ledger check
  const txnsRes = await request(`/api/transactions?customer_id=${customerId}`);
  assert.strictEqual(txnsRes.status, 200);
  assert.strictEqual(txnsRes.body.data.length, 2); // 1 charge txn + 1 refund txn

  // 8. Analytics summary check
  const analyticsRes = await request('/api/analytics/summary');
  assert.strictEqual(analyticsRes.status, 200);
  assert.strictEqual(analyticsRes.body.data.total_charges, 2);
  assert.strictEqual(analyticsRes.body.data.successful_charges, 1);
  assert.strictEqual(analyticsRes.body.data.failed_charges, 1);
  assert.strictEqual(analyticsRes.body.data.gross_volume_cents, 5000);
  assert.strictEqual(analyticsRes.body.data.refunded_volume_cents, 2000);

  // 9. Payout Disbursement (e.g. Loan payout or Share-out)
  const payoutRes = await request('/api/payouts', {
    method: 'POST',
    body: {
      customer_id: customerId,
      amount: 1500,
      currency: 'LSL',
      destination_type: 'm-pesa',
      destination_number: '+266 5800 1234',
      description: 'Mokhatlo SILC Loan Disbursal',
    },
  });
  assert.strictEqual(payoutRes.status, 201);
  assert.strictEqual(payoutRes.body.data.status, 'succeeded');
  assert.ok(payoutRes.body.data.id.startsWith('po_'));

  const getPayoutRes = await request(`/api/payouts/${payoutRes.body.data.id}`);
  assert.strictEqual(getPayoutRes.status, 200);
  assert.strictEqual(getPayoutRes.body.data.amount, 1500);
});
