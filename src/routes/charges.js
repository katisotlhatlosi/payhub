const express = require('express');
const router = express.Router();
const db = require('../db');
const { generateId } = require('../utils/id');
const { recordEvent } = require('../utils/events');

// List charges
router.get('/', (req, res, next) => {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
    const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);
    const { customer_id, status } = req.query;

    let query = `
      SELECT c.*, cu.name as customer_name, cu.email as customer_email,
             pm.brand as card_brand, pm.last4 as card_last4
      FROM charges c
      JOIN customers cu ON c.customer_id = cu.id
      LEFT JOIN payment_methods pm ON c.payment_method_id = pm.id
      WHERE 1=1
    `;
    let countQuery = 'SELECT COUNT(*) as total FROM charges WHERE 1=1';
    const params = [];
    const countParams = [];

    if (customer_id) {
      query += ' AND c.customer_id = ?';
      countQuery += ' AND customer_id = ?';
      params.push(customer_id);
      countParams.push(customer_id);
    }

    if (status) {
      query += ' AND c.status = ?';
      countQuery += ' AND status = ?';
      params.push(status);
      countParams.push(status);
    }

    query += ' ORDER BY c.created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const charges = db.prepare(query).all(...params).map((c) => ({
      ...c,
      metadata: c.metadata ? JSON.parse(c.metadata) : {},
    }));

    const { total } = db.prepare(countQuery).get(...countParams);

    res.json({
      success: true,
      data: charges,
      pagination: {
        total,
        limit,
        offset,
        has_more: offset + charges.length < total,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Create and process a charge
router.post('/', (req, res, next) => {
  try {
    const {
      customer_id,
      amount,
      currency,
      payment_method_id,
      description,
      statement_descriptor,
      simulate_failure = false,
      failure_code,
      metadata = {},
    } = req.body;

    if (!customer_id) {
      return res.status(400).json({
        success: false,
        error: { code: 'MISSING_CUSTOMER', message: 'customer_id is required.' },
      });
    }

    const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(customer_id);
    if (!customer) {
      return res.status(404).json({
        success: false,
        error: { code: 'CUSTOMER_NOT_FOUND', message: `Customer '${customer_id}' not found.` },
      });
    }

    const chargeAmount = parseInt(amount, 10);
    if (isNaN(chargeAmount) || chargeAmount <= 0) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_AMOUNT', message: 'Amount must be a positive integer representing cents (e.g., 2000 for $20.00).' },
      });
    }

    // Resolve payment method
    let resolvedPmId = payment_method_id;
    if (!resolvedPmId) {
      const defaultPm = db.prepare('SELECT id FROM payment_methods WHERE customer_id = ? AND is_default = 1').get(customer_id);
      if (defaultPm) {
        resolvedPmId = defaultPm.id;
      }
    }

    const chargeCurrency = (currency || customer.currency || 'USD').toUpperCase();
    const chargeId = generateId('ch');
    const isFailed = Boolean(simulate_failure || failure_code);

    let status = isFailed ? 'failed' : 'succeeded';
    let failCode = isFailed ? (failure_code || 'card_declined') : null;
    let failMsg = isFailed
      ? (failCode === 'insufficient_funds' ? 'The card has insufficient funds to complete the purchase.' : 'Your card was declined.')
      : null;

    // Standard fee simulation: 2.9% + 30 cents
    const fee = isFailed ? 0 : Math.round(chargeAmount * 0.029 + 30);
    const net = isFailed ? 0 : chargeAmount - fee;

    const executeChargeTxn = db.transaction(() => {
      // 1. Insert Charge
      db.prepare(`
        INSERT INTO charges (
          id, customer_id, payment_method_id, amount, currency, status,
          amount_refunded, description, statement_descriptor,
          failure_code, failure_message, metadata
        ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)
      `).run(
        chargeId,
        customer_id,
        resolvedPmId || null,
        chargeAmount,
        chargeCurrency,
        status,
        description || null,
        statement_descriptor || 'PAYHUB*CHARGE',
        failCode,
        failMsg,
        JSON.stringify(metadata)
      );

      // 2. If succeeded, record in ledger and credit customer balance
      if (status === 'succeeded') {
        const txnId = generateId('txn');
        db.prepare(`
          INSERT INTO transactions (id, type, source_id, customer_id, amount, fee, net, currency, status, description)
          VALUES (?, 'charge', ?, ?, ?, ?, ?, ?, 'available', ?)
        `).run(txnId, chargeId, customer_id, chargeAmount, fee, net, chargeCurrency, description || 'Payment received');

        db.prepare('UPDATE customers SET balance = balance + ?, updated_at = datetime(\'now\') WHERE id = ?')
          .run(chargeAmount, customer_id);
      }
    });

    executeChargeTxn();

    const createdCharge = db.prepare('SELECT * FROM charges WHERE id = ?').get(chargeId);
    createdCharge.metadata = createdCharge.metadata ? JSON.parse(createdCharge.metadata) : {};

    // Record webhook event
    recordEvent(status === 'succeeded' ? 'charge.succeeded' : 'charge.failed', createdCharge);

    res.status(status === 'succeeded' ? 201 : 402).json({
      success: status === 'succeeded',
      data: createdCharge,
    });
  } catch (err) {
    next(err);
  }
});

// Get charge by ID (with customer info, payment method and refund history)
router.get('/:id', (req, res, next) => {
  try {
    const charge = db.prepare(`
      SELECT c.*, cu.name as customer_name, cu.email as customer_email,
             pm.brand as card_brand, pm.last4 as card_last4, pm.type as payment_method_type
      FROM charges c
      JOIN customers cu ON c.customer_id = cu.id
      LEFT JOIN payment_methods pm ON c.payment_method_id = pm.id
      WHERE c.id = ?
    `).get(req.params.id);

    if (!charge) {
      return res.status(404).json({
        success: false,
        error: { code: 'CHARGE_NOT_FOUND', message: `Charge '${req.params.id}' not found.` },
      });
    }

    charge.metadata = charge.metadata ? JSON.parse(charge.metadata) : {};

    // Get any refunds on this charge
    const refunds = db.prepare('SELECT * FROM refunds WHERE charge_id = ? ORDER BY created_at DESC').all(charge.id);

    // Get ledger transaction entry
    const transaction = db.prepare('SELECT * FROM transactions WHERE source_id = ? AND type = \'charge\'').get(charge.id);

    res.json({
      success: true,
      data: {
        ...charge,
        refundable_amount: Math.max(0, charge.amount - charge.amount_refunded),
        refunds,
        ledger_entry: transaction || null,
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
