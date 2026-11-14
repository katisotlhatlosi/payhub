const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const db = require('../db');
const { generateId } = require('../utils/id');

// List webhook endpoints
router.get('/endpoints', (req, res, next) => {
  try {
    const endpoints = db.prepare('SELECT * FROM webhook_endpoints ORDER BY created_at DESC').all();
    const formatted = endpoints.map((ep) => ({
      ...ep,
      events: JSON.parse(ep.events),
    }));

    res.json({
      success: true,
      data: formatted,
    });
  } catch (err) {
    next(err);
  }
});

// Register webhook endpoint
router.post('/endpoints', (req, res, next) => {
  try {
    const { url, events = ['*'] } = req.body;

    if (!url || typeof url !== 'string' || !url.startsWith('http')) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_URL', message: 'A valid http/https URL is required.' },
      });
    }

    const endpointId = generateId('whk');
    const secret = `whsec_${crypto.randomBytes(24).toString('hex')}`;
    const eventList = Array.isArray(events) ? events : [events];

    db.prepare(`
      INSERT INTO webhook_endpoints (id, url, events, secret, status)
      VALUES (?, ?, ?, ?, 'active')
    `).run(endpointId, url.trim(), JSON.stringify(eventList), secret);

    const created = db.prepare('SELECT * FROM webhook_endpoints WHERE id = ?').get(endpointId);
    created.events = JSON.parse(created.events);

    res.status(201).json({
      success: true,
      data: created,
    });
  } catch (err) {
    next(err);
  }
});

// Delete webhook endpoint
router.delete('/endpoints/:id', (req, res, next) => {
  try {
    const endpoint = db.prepare('SELECT id FROM webhook_endpoints WHERE id = ?').get(req.params.id);
    if (!endpoint) {
      return res.status(404).json({
        success: false,
        error: { code: 'ENDPOINT_NOT_FOUND', message: `Webhook endpoint '${req.params.id}' not found.` },
      });
    }

    db.prepare('DELETE FROM webhook_endpoints WHERE id = ?').run(req.params.id);

    res.json({
      success: true,
      data: { id: req.params.id, deleted: true },
    });
  } catch (err) {
    next(err);
  }
});

// List triggered events
router.get('/events', (req, res, next) => {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
    const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);

    const events = db.prepare(`
      SELECT * FROM webhook_events
      ORDER BY created_at DESC
      LIMIT ? OFFSET ?
    `).all(limit, offset).map((e) => ({
      ...e,
      payload: JSON.parse(e.payload),
    }));

    const { total } = db.prepare('SELECT COUNT(*) as total FROM webhook_events').get();

    res.json({
      success: true,
      data: events,
      pagination: {
        total,
        limit,
        offset,
        has_more: offset + events.length < total,
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
