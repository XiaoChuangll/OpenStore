const express = require('express');
const { requireAuth } = require('../middleware/auth.cjs');
const { buildSiteStatsReport } = require('../lib/site-stats.cjs');

const router = express.Router();

router.get('/api/admin/site-stats', requireAuth, async (req, res) => {
  try {
    const report = await buildSiteStatsReport({
      range: req.query.range,
      host: req.query.host,
      refresh: req.query.refresh === '1',
    });
    res.json(report);
  } catch (error) {
    const status = error?.code === 'BT_SITE_UNAVAILABLE' ? 503 : 500;
    res.status(status).json({ error: error.message || '读取网站统计数据失败' });
  }
});

module.exports = router;
