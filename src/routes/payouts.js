const express = require('express');
const router = express.Router();
const db = require('../db');
const { generateId } = require('../utils/id');
const { recordEvent } = require('../utils/events');

// List payouts
router.get('/', (req, res, next) => {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
    const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);
    const { customer_id, status } = req.query;

    let query = `
      SELECT p.*, cu.name as customer_name, cu.email as customer_email, cu.phone as customer_phone
      FROM payouts p
      JOIN customers cu ON p.customer_id = cu.id
      WHERE 1=1
    `;
    let countQuery = 'SELECT COUNT(*) as total FROM payouts WHERE 1=1';
    const params = [];
    const countParams = [];

    if (customer_id) {
      query += ' AND p.customer_id = ?';
      countQuery += ' AND customer_id = ?';
      params.push(customer_id);
      countParams.push(customer_id);
    }

    if (status) {
      query += ' AND p.status = ?';
      countQuery += ' AND status = ?';
      params.push(status);
      countParams.push(status);
    }

    query += ' ORDER BY p.created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const payouts = db.prepare(query).all(...params).map((p) => ({
      ...p,
      metadata: p.metadata ? JSON.parse(p.metadata) : {},
    }));

    const { total } = db.prepare(countQuery).get(...countParams);

    res.json({
      success: true,
      data: payouts,
      pagination: {
        total,
        limit,
        offset,
        has_more: offset + payouts.length < total,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Create and process payout (disbursement)
router.post('/', (req, res, next) => {
  try {
    const {
      customer_id,
      amount,
      currency,
      destination_type = 'm-pesa',
      destination_number,
      description,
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

    const payoutAmount = parseInt(amount, 10);
    if (isNaN(payoutAmount) || payoutAmount <= 0) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_AMOUNT', message: 'Amount must be a positive integer in cents (e.g. 5000 for 50.00).' },
      });
    }

    const payoutCurrency = (currency || customer.currency || 'LSL').toUpperCase();
    const payoutId = generateId('po');
    const isFailed = Boolean(simulate_failure || failure_code);

    const status = isFailed ? 'failed' : 'succeeded';
    const failCode = isFailed ? (failure_code || 'destination_invalid') : null;
    const failMsg = isFailed
      ? (failCode === 'destination_invalid' ? 'The M-Pesa / wallet number provided could not receive funds.' : 'Payout disbursement failed.')
      : null;

    const destNumber = destination_number || customer.phone || 'N/A';

    const executePayoutTxn = db.transaction(() => {
      // 1. Insert payout
      db.prepare(`
        INSERT INTO payouts (
          id, customer_id, amount, currency, destination_type, destination_number,
          status, description, failure_code, failure_message, metadata
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        payoutId,
        customer_id,
        payoutAmount,
        payoutCurrency,
        destination_type,
        destNumber,
        status,
        description || 'Payout disbursement',
        failCode,
        failMsg,
        JSON.stringify(metadata)
      );

      // 2. If succeeded, record in ledger and debit customer balance
      if (status === 'succeeded') {
        const txnId = generateId('txn');
        db.prepare(`
          INSERT INTO transactions (id, type, source_id, customer_id, amount, fee, net, currency, status, description)
          VALUES (?, 'adjustment', ?, ?, ?, 0, ?, ?, 'available', ?)
        `).run(
          txnId,
          payoutId,
          customer_id,
          -payoutAmount,
          -payoutAmount,
          payoutCurrency,
          description || `Disbursement to ${destination_type}: ${destNumber}`
        );

        db.prepare('UPDATE customers SET balance = balance - ?, updated_at = datetime(\'now\') WHERE id = ?')
          .run(payoutAmount, customer_id);
      }
    });

    executePayoutTxn();

    const createdPayout = db.prepare('SELECT * FROM payouts WHERE id = ?').get(payoutId);
    createdPayout.metadata = createdPayout.metadata ? JSON.parse(createdPayout.metadata) : {};

    // Record webhook event
    recordEvent(status === 'succeeded' ? 'payout.paid' : 'payout.failed', createdPayout);

    res.status(status === 'succeeded' ? 201 : 402).json({
      success: status === 'succeeded',
      data: createdPayout,
    });
  } catch (err) {
    next(err);
  }
});

// Get payout by ID
router.get('/:id', (req, res, next) => {
  try {
    const payout = db.prepare(`
      SELECT p.*, cu.name as customer_name, cu.email as customer_email, cu.phone as customer_phone
      FROM payouts p
      JOIN customers cu ON p.customer_id = cu.id
      WHERE p.id = ?
    `).get(req.params.id);

    if (!payout) {
      return res.status(404).json({
        success: false,
        error: { code: 'PAYOUT_NOT_FOUND', message: `Payout '${req.params.id}' not found.` },
      });
    }

    payout.metadata = payout.metadata ? JSON.parse(payout.metadata) : {};

    const transaction = db.prepare('SELECT * FROM transactions WHERE source_id = ?').get(payout.id);

    res.json({
      success: true,
      data: {
        ...payout,
        ledger_entry: transaction || null,
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
