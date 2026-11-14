const express = require('express');
const router = express.Router();
const db = require('../db');
const { generateId } = require('../utils/id');

// List customers
router.get('/', (req, res, next) => {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
    const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);
    const search = req.query.search ? `%${req.query.search.trim()}%` : null;

    let query = 'SELECT * FROM customers';
    let countQuery = 'SELECT COUNT(*) as total FROM customers';
    const params = [];
    const countParams = [];

    if (search) {
      query += ' WHERE name LIKE ? OR email LIKE ?';
      countQuery += ' WHERE name LIKE ? OR email LIKE ?';
      params.push(search, search);
      countParams.push(search, search);
    }

    query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const customers = db.prepare(query).all(...params);
    const { total } = db.prepare(countQuery).get(...countParams);

    res.json({
      success: true,
      data: customers,
      pagination: {
        total,
        limit,
        offset,
        has_more: offset + customers.length < total,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Create customer
router.post('/', (req, res, next) => {
  try {
    const { name, email, phone, currency = 'USD' } = req.body;

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_NAME', message: 'Name is required.' },
      });
    }

    if (!email || !email.includes('@')) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_EMAIL', message: 'A valid email address is required.' },
      });
    }

    const existing = db.prepare('SELECT id FROM customers WHERE email = ?').get(email.trim().toLowerCase());
    if (existing) {
      return res.status(409).json({
        success: false,
        error: { code: 'EMAIL_EXISTS', message: 'A customer with this email already exists.' },
      });
    }

    const customerId = generateId('cus');
    const stmt = db.prepare(`
      INSERT INTO customers (id, name, email, phone, currency, balance)
      VALUES (?, ?, ?, ?, ?, 0)
    `);

    stmt.run(
      customerId,
      name.trim(),
      email.trim().toLowerCase(),
      phone ? phone.trim() : null,
      currency.toUpperCase()
    );

    const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId);
    res.status(201).json({
      success: true,
      data: customer,
    });
  } catch (err) {
    next(err);
  }
});

// Get customer by ID (with payment methods and recent charges)
router.get('/:id', (req, res, next) => {
  try {
    const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id);

    if (!customer) {
      return res.status(404).json({
        success: false,
        error: { code: 'CUSTOMER_NOT_FOUND', message: `Customer '${req.params.id}' not found.` },
      });
    }

    const paymentMethods = db.prepare(
      'SELECT * FROM payment_methods WHERE customer_id = ? ORDER BY is_default DESC, created_at DESC'
    ).all(req.params.id);

    const recentCharges = db.prepare(
      'SELECT * FROM charges WHERE customer_id = ? ORDER BY created_at DESC LIMIT 5'
    ).all(req.params.id);

    res.json({
      success: true,
      data: {
        ...customer,
        payment_methods: paymentMethods,
        recent_charges: recentCharges,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Update customer
router.put('/:id', (req, res, next) => {
  try {
    const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id);

    if (!customer) {
      return res.status(404).json({
        success: false,
        error: { code: 'CUSTOMER_NOT_FOUND', message: `Customer '${req.params.id}' not found.` },
      });
    }

    const { name, email, phone, currency } = req.body;
    const newName = name !== undefined ? name.trim() : customer.name;
    const newEmail = email !== undefined ? email.trim().toLowerCase() : customer.email;
    const newPhone = phone !== undefined ? (phone ? phone.trim() : null) : customer.phone;
    const newCurrency = currency !== undefined ? currency.toUpperCase() : customer.currency;

    if (email && email.trim().toLowerCase() !== customer.email) {
      const emailTaken = db.prepare('SELECT id FROM customers WHERE email = ? AND id != ?').get(
        email.trim().toLowerCase(),
        customer.id
      );
      if (emailTaken) {
        return res.status(409).json({
          success: false,
          error: { code: 'EMAIL_EXISTS', message: 'Email is already used by another customer.' },
        });
      }
    }

    db.prepare(`
      UPDATE customers
      SET name = ?, email = ?, phone = ?, currency = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(newName, newEmail, newPhone, newCurrency, req.params.id);

    const updated = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id);
    res.json({
      success: true,
      data: updated,
    });
  } catch (err) {
    next(err);
  }
});

// Delete customer
router.delete('/:id', (req, res, next) => {
  try {
    const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id);

    if (!customer) {
      return res.status(404).json({
        success: false,
        error: { code: 'CUSTOMER_NOT_FOUND', message: `Customer '${req.params.id}' not found.` },
      });
    }

    // Check if customer has active charges
    const chargeCount = db.prepare('SELECT COUNT(*) as count FROM charges WHERE customer_id = ?').get(req.params.id);
    if (chargeCount.count > 0) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'CUSTOMER_HAS_CHARGES',
          message: 'Cannot delete a customer with transaction history. Keep customer records for audit compliance.',
        },
      });
    }

    db.prepare('DELETE FROM customers WHERE id = ?').run(req.params.id);

    res.json({
      success: true,
      data: {
        id: req.params.id,
        deleted: true,
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
