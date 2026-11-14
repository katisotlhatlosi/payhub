const express = require('express');
const router = express.Router();
const db = require('../db');

// List transactions ledger
router.get('/', (req, res, next) => {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
    const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);
    const { customer_id, type } = req.query;

    let query = `
      SELECT t.*, cu.name as customer_name, cu.email as customer_email
      FROM transactions t
      JOIN customers cu ON t.customer_id = cu.id
      WHERE 1=1
    `;
    let countQuery = 'SELECT COUNT(*) as total FROM transactions WHERE 1=1';
    const params = [];
    const countParams = [];

    if (customer_id) {
      query += ' AND t.customer_id = ?';
      countQuery += ' AND customer_id = ?';
      params.push(customer_id);
      countParams.push(customer_id);
    }

    if (type) {
      query += ' AND t.type = ?';
      countQuery += ' AND type = ?';
      params.push(type);
      countParams.push(type);
    }

    query += ' ORDER BY t.created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const transactions = db.prepare(query).all(...params);
    const { total } = db.prepare(countQuery).get(...countParams);

    res.json({
      success: true,
      data: transactions,
      pagination: {
        total,
        limit,
        offset,
        has_more: offset + transactions.length < total,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Get transaction by ID
router.get('/:id', (req, res, next) => {
  try {
    const txn = db.prepare(`
      SELECT t.*, cu.name as customer_name, cu.email as customer_email
      FROM transactions t
      JOIN customers cu ON t.customer_id = cu.id
      WHERE t.id = ?
    `).get(req.params.id);

    if (!txn) {
      return res.status(404).json({
        success: false,
        error: { code: 'TRANSACTION_NOT_FOUND', message: `Transaction '${req.params.id}' not found.` },
      });
    }

    res.json({
      success: true,
      data: txn,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
