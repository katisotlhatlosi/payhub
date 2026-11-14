const express = require('express');
const router = express.Router();
const db = require('../db');

// Overall analytics summary
router.get('/summary', (req, res, next) => {
  try {
    const chargeStats = db.prepare(`
      SELECT
        COUNT(*) as total_charges,
        SUM(CASE WHEN status IN ('succeeded', 'partially_refunded', 'refunded') THEN 1 ELSE 0 END) as successful_charges,
        SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed_charges,
        COALESCE(SUM(CASE WHEN status IN ('succeeded', 'partially_refunded', 'refunded') THEN amount ELSE 0 END), 0) as gross_volume,
        COALESCE(SUM(amount_refunded), 0) as refunded_volume
      FROM charges
    `).get();

    const ledgerStats = db.prepare(`
      SELECT
        COALESCE(SUM(fee), 0) as total_fees,
        COALESCE(SUM(net), 0) as net_volume
      FROM transactions
    `).get();

    const customerCount = db.prepare('SELECT COUNT(*) as count FROM customers').get().count;

    const totalCharges = chargeStats.total_charges || 0;
    const successfulCharges = chargeStats.successful_charges || 0;
    const successRate = totalCharges > 0 ? Number(((successfulCharges / totalCharges) * 100).toFixed(2)) : 0;

    res.json({
      success: true,
      data: {
        customers_count: customerCount,
        total_charges: totalCharges,
        successful_charges: successfulCharges,
        failed_charges: chargeStats.failed_charges || 0,
        success_rate_percentage: successRate,
        gross_volume_cents: chargeStats.gross_volume,
        refunded_volume_cents: chargeStats.refunded_volume,
        total_fees_cents: ledgerStats.total_fees,
        net_volume_cents: ledgerStats.net_volume,
        currency: 'USD',
      },
    });
  } catch (err) {
    next(err);
  }
});

// Daily volume history
router.get('/daily-volume', (req, res, next) => {
  try {
    const daily = db.prepare(`
      SELECT
        date(created_at) as date,
        COUNT(*) as count,
        COALESCE(SUM(CASE WHEN status IN ('succeeded', 'partially_refunded', 'refunded') THEN amount ELSE 0 END), 0) as volume_cents
      FROM charges
      GROUP BY date(created_at)
      ORDER BY date(created_at) DESC
      LIMIT 30
    `).all();

    res.json({
      success: true,
      data: daily,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
