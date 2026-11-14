const express = require('express');
const router = express.Router();
const db = require('../db');
const { generateId } = require('../utils/id');
const { recordEvent } = require('../utils/events');

// List refunds
router.get('/', (req, res, next) => {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
    const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);
    const { charge_id } = req.query;

    let query = `
      SELECT r.*, c.customer_id, cu.name as customer_name, cu.email as customer_email
      FROM refunds r
      JOIN charges c ON r.charge_id = c.id
      JOIN customers cu ON c.customer_id = cu.id
      WHERE 1=1
    `;
    let countQuery = 'SELECT COUNT(*) as total FROM refunds WHERE 1=1';
    const params = [];
    const countParams = [];

    if (charge_id) {
      query += ' AND r.charge_id = ?';
      countQuery += ' AND charge_id = ?';
      params.push(charge_id);
      countParams.push(charge_id);
    }

    query += ' ORDER BY r.created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const refunds = db.prepare(query).all(...params);
    const { total } = db.prepare(countQuery).get(...countParams);

    res.json({
      success: true,
      data: refunds,
      pagination: {
        total,
        limit,
        offset,
        has_more: offset + refunds.length < total,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Create refund
router.post('/', (req, res, next) => {
  try {
    const { charge_id, amount, reason = 'requested_by_customer' } = req.body;

    if (!charge_id) {
      return res.status(400).json({
        success: false,
        error: { code: 'MISSING_CHARGE_ID', message: 'charge_id is required.' },
      });
    }

    const charge = db.prepare('SELECT * FROM charges WHERE id = ?').get(charge_id);
    if (!charge) {
      return res.status(404).json({
        success: false,
        error: { code: 'CHARGE_NOT_FOUND', message: `Charge '${charge_id}' not found.` },
      });
    }

    if (!['succeeded', 'partially_refunded'].includes(charge.status)) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'CHARGE_NOT_REFUNDABLE',
          message: `Cannot refund charge with status '${charge.status}'. Only succeeded charges can be refunded.`,
        },
      });
    }

    const remainingRefundable = charge.amount - charge.amount_refunded;
    if (remainingRefundable <= 0) {
      return res.status(400).json({
        success: false,
        error: { code: 'ALREADY_FULLY_REFUNDED', message: 'This charge has already been fully refunded.' },
      });
    }

    // Default to full refund of remaining amount if amount is not specified
    const refundAmount = amount !== undefined ? parseInt(amount, 10) : remainingRefundable;

    if (isNaN(refundAmount) || refundAmount <= 0) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_AMOUNT', message: 'Refund amount must be a positive integer in cents.' },
      });
    }

    if (refundAmount > remainingRefundable) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'AMOUNT_EXCEEDS_REFUNDABLE',
          message: `Requested refund of ${refundAmount} cents exceeds the remaining refundable amount of ${remainingRefundable} cents.`,
        },
      });
    }

    const validReasons = ['duplicate', 'fraudulent', 'requested_by_customer', 'other'];
    const resolvedReason = validReasons.includes(reason) ? reason : 'other';

    const refundId = generateId('ref');
    const newRefundedTotal = charge.amount_refunded + refundAmount;
    const newChargeStatus = newRefundedTotal >= charge.amount ? 'refunded' : 'partially_refunded';

    const executeRefundTxn = db.transaction(() => {
      // 1. Insert refund record
      db.prepare(`
        INSERT INTO refunds (id, charge_id, amount, currency, reason, status)
        VALUES (?, ?, ?, ?, ?, 'succeeded')
      `).run(refundId, charge_id, refundAmount, charge.currency, resolvedReason);

      // 2. Update charge record
      db.prepare(`
        UPDATE charges
        SET amount_refunded = ?, status = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(newRefundedTotal, newChargeStatus, charge.id);

      // 3. Insert ledger entry (negative net)
      const txnId = generateId('txn');
      db.prepare(`
        INSERT INTO transactions (id, type, source_id, customer_id, amount, fee, net, currency, status, description)
        VALUES (?, 'refund', ?, ?, ?, 0, ?, ?, 'available', ?)
      `).run(
        txnId,
        refundId,
        charge.customer_id,
        -refundAmount,
        -refundAmount,
        charge.currency,
        `Refund for charge ${charge.id} (${resolvedReason})`
      );

      // 4. Adjust customer balance
      db.prepare('UPDATE customers SET balance = balance - ?, updated_at = datetime(\'now\') WHERE id = ?')
        .run(refundAmount, charge.customer_id);
    });

    executeRefundTxn();

    const createdRefund = db.prepare('SELECT * FROM refunds WHERE id = ?').get(refundId);

    // Record webhook event
    recordEvent('charge.refunded', {
      refund: createdRefund,
      charge_id: charge.id,
      charge_status: newChargeStatus,
    });

    res.status(201).json({
      success: true,
      data: createdRefund,
    });
  } catch (err) {
    next(err);
  }
});

// Get refund by ID
router.get('/:id', (req, res, next) => {
  try {
    const refund = db.prepare(`
      SELECT r.*, c.customer_id, cu.name as customer_name, cu.email as customer_email
      FROM refunds r
      JOIN charges c ON r.charge_id = c.id
      JOIN customers cu ON c.customer_id = cu.id
      WHERE r.id = ?
    `).get(req.params.id);

    if (!refund) {
      return res.status(404).json({
        success: false,
        error: { code: 'REFUND_NOT_FOUND', message: `Refund '${req.params.id}' not found.` },
      });
    }

    res.json({
      success: true,
      data: refund,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
