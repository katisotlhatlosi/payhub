const db = require('../db');
const { generateId } = require('./id');

function recordEvent(eventType, payload) {
  try {
    const eventId = generateId('evt');
    const stmt = db.prepare(`
      INSERT INTO webhook_events (id, event_type, payload, created_at)
      VALUES (?, ?, ?, datetime('now'))
    `);
    stmt.run(eventId, eventType, JSON.stringify(payload));
    return eventId;
  } catch (err) {
    console.error('Failed to record webhook event:', err);
    return null;
  }
}

module.exports = {
  recordEvent,
};
