const express = require('express');
const router = express.Router();
const db = require('../db');
const { generateId } = require('../utils/id');

// List payment methods for a customer
router.get('/customers/:customerId/payment-methods', (req, res, next) => {
  try {
    const customer = db.prepare('SELECT id FROM customers WHERE id = ?').get(req.params.customerId);
    if (!customer) {
      return res.status(404).json({
        success: false,
        error: { code: 'CUSTOMER_NOT_FOUND', message: `Customer '${req.params.customerId}' not found.` },
      });
    }

    const methods = db.prepare(
      'SELECT * FROM payment_methods WHERE customer_id = ? ORDER BY is_default DESC, created_at DESC'
    ).all(req.params.customerId);

    res.json({
      success: true,
      data: methods,
    });
  } catch (err) {
    next(err);
  }
});

// Add payment method to a customer
router.post('/customers/:customerId/payment-methods', (req, res, next) => {
  try {
    const customer = db.prepare('SELECT id FROM customers WHERE id = ?').get(req.params.customerId);
    if (!customer) {
      return res.status(404).json({
        success: false,
        error: { code: 'CUSTOMER_NOT_FOUND', message: `Customer '${req.params.customerId}' not found.` },
      });
    }

    const { type = 'card', brand = 'Visa', last4, exp_month, exp_year, is_default = false } = req.body;

    if (!['card', 'bank_account', 'digital_wallet'].includes(type)) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_TYPE', message: "Type must be one of: 'card', 'bank_account', 'digital_wallet'." },
      });
    }

    if (!last4 || String(last4).length < 4) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_LAST4', message: 'last4 must be the last 4 digits.' },
      });
    }

    const pmId = generateId('pm');
    const setDefault = is_default ? 1 : 0;

    const insertTxn = db.transaction(() => {
      if (setDefault === 1) {
        db.prepare('UPDATE payment_methods SET is_default = 0 WHERE customer_id = ?').run(req.params.customerId);
      } else {
        // If this is the customer's first payment method, automatically make it default
        const count = db.prepare('SELECT COUNT(*) as count FROM payment_methods WHERE customer_id = ?').get(req.params.customerId);
        if (count.count === 0) {
          // first method is default
          return db.prepare(`
            INSERT INTO payment_methods (id, customer_id, type, brand, last4, exp_month, exp_year, is_default)
            VALUES (?, ?, ?, ?, ?, ?, ?, 1)
          `).run(pmId, req.params.customerId, type, brand, String(last4).slice(-4), exp_month || null, exp_year || null);
        }
      }

      return db.prepare(`
        INSERT INTO payment_methods (id, customer_id, type, brand, last4, exp_month, exp_year, is_default)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(pmId, req.params.customerId, type, brand, String(last4).slice(-4), exp_month || null, exp_year || null, setDefault);
    });

    insertTxn();

    const created = db.prepare('SELECT * FROM payment_methods WHERE id = ?').get(pmId);
    res.status(201).json({
      success: true,
      data: created,
    });
  } catch (err) {
    next(err);
  }
});

// Set default payment method
router.post('/payment-methods/:id/set-default', (req, res, next) => {
  try {
    const pm = db.prepare('SELECT * FROM payment_methods WHERE id = ?').get(req.params.id);
    if (!pm) {
      return res.status(404).json({
        success: false,
        error: { code: 'PAYMENT_METHOD_NOT_FOUND', message: `Payment method '${req.params.id}' not found.` },
      });
    }

    const updateTxn = db.transaction(() => {
      db.prepare('UPDATE payment_methods SET is_default = 0 WHERE customer_id = ?').run(pm.customer_id);
      db.prepare('UPDATE payment_methods SET is_default = 1 WHERE id = ?').run(pm.id);
    });

    updateTxn();

    const updated = db.prepare('SELECT * FROM payment_methods WHERE id = ?').get(pm.id);
    res.json({
      success: true,
      data: updated,
    });
  } catch (err) {
    next(err);
  }
});

// Delete payment method
router.delete('/payment-methods/:id', (req, res, next) => {
  try {
    const pm = db.prepare('SELECT * FROM payment_methods WHERE id = ?').get(req.params.id);
    if (!pm) {
      return res.status(404).json({
        success: false,
        error: { code: 'PAYMENT_METHOD_NOT_FOUND', message: `Payment method '${req.params.id}' not found.` },
      });
    }

    db.prepare('DELETE FROM payment_methods WHERE id = ?').run(pm.id);

    // If it was default, make the most recent one default
    if (pm.is_default) {
      const remaining = db.prepare('SELECT id FROM payment_methods WHERE customer_id = ? ORDER BY created_at DESC LIMIT 1').get(pm.customer_id);
      if (remaining) {
        db.prepare('UPDATE payment_methods SET is_default = 1 WHERE id = ?').run(remaining.id);
      }
    }

    res.json({
      success: true,
      data: { id: pm.id, deleted: true },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
