const express = require('express');
const { requireAuth } = require('../middleware/auth.cjs');
const { listLogFiles, readLogTail } = require('../lib/btwaf-logs.cjs');
const { buildBtwafReport } = require('../lib/btwaf-report.cjs');

const router = express.Router();

router.get('/api/admin/btwaf-logs', requireAuth, async (req, res) => {
  try {
    res.json(await listLogFiles());
  } catch (error) {
    res.status(500).json({ error: error.message || '读取日志目录失败' });
  }
});

router.get('/api/admin/btwaf-logs/report', requireAuth, async (req, res) => {
  try {
    const report = await buildBtwafReport({
      range: req.query.range,
      refresh: req.query.refresh === '1',
    });
    res.json(report);
  } catch (error) {
    res.status(500).json({ error: error.message || '生成 BTWAF 报表失败' });
  }
});

router.get('/api/admin/btwaf-logs/:name', requireAuth, async (req, res) => {
  try {
    const data = await readLogTail(req.params.name, { tail: req.query.tail });
    res.json(data);
  } catch (error) {
    const status =
      error?.code === 'INVALID_NAME'
        ? 400
        : error?.code === 'ENOENT' || error?.code === 'ENOTDIR'
          ? 404
          : error?.code === 'EACCES' || error?.code === 'EPERM'
            ? 403
            : error?.code === 'UNSUPPORTED_FILE'
              ? 415
              : 500;
    res.status(status).json({ error: error.message || '读取日志文件失败' });
  }
});

module.exports = router;
