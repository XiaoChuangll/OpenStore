const { buildDayTrendQuery } = require('./visitor-trend.cjs');

const SESSION_ID_RE = /^[A-Za-z0-9_-]{8,80}$/;
const MAX_SESSION_DURATION_MS = 24 * 60 * 60 * 1000;

const SESSION_DURATION_SQL = `MAX(
  duration_ms,
  MIN(
    ${MAX_SESSION_DURATION_MS},
    CAST(
      MAX(
        0,
        ROUND(
          (julianday(COALESCE(last_seen_at, started_at)) - julianday(started_at)) * 86400000
        )
      ) AS INTEGER
    )
  )
)`;

const SESSION_METRIC_COLUMNS = `
  COUNT(*) AS sessions,
  COALESCE(SUM(pageviews), 0) AS pageviews,
  COALESCE(SUM(CASE WHEN pageviews <= 1 THEN 1 ELSE 0 END), 0) AS bounces,
  COALESCE(SUM(${SESSION_DURATION_SQL}), 0) AS duration_ms
`;

const normalizeSessionId = (raw) => {
  const value = String(raw || '').trim();
  return SESSION_ID_RE.test(value) ? value : '';
};

const clampSessionDurationMs = (raw) => {
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(MAX_SESSION_DURATION_MS, Math.floor(value));
};

const recordSessionVisit = (db, { sessionId, ip, durationMs }, cb) =>
  db.run(
    `INSERT INTO visitor_sessions (session_id, ip, started_at, last_seen_at, pageviews, duration_ms)
     VALUES (?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 1, ?)
     ON CONFLICT(session_id) DO UPDATE SET
       last_seen_at = CURRENT_TIMESTAMP,
       pageviews = visitor_sessions.pageviews + 1,
       duration_ms = MAX(visitor_sessions.duration_ms, excluded.duration_ms)`,
    [sessionId, ip, clampSessionDurationMs(durationMs)],
    cb
  );

const finishVisitorSession = (db, { sessionId, ip, durationMs }, cb) =>
  db.run(
    `INSERT INTO visitor_sessions
       (session_id, ip, started_at, last_seen_at, ended_at, pageviews, duration_ms)
     VALUES (?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 0, ?)
     ON CONFLICT(session_id) DO UPDATE SET
       ended_at = CURRENT_TIMESTAMP,
       last_seen_at = CURRENT_TIMESTAMP,
       duration_ms = MAX(visitor_sessions.duration_ms, excluded.duration_ms)`,
    [sessionId, ip, clampSessionDurationMs(durationMs)],
    cb
  );

const buildSessionDayTrendQuery = ({ days, offset = 0 } = {}) => {
  const query = buildDayTrendQuery({ days, offset, column: 'started_at' });
  return {
    sql: `
      SELECT ${query.bucket} AS date, ${SESSION_METRIC_COLUMNS}
      FROM visitor_sessions
      WHERE ${query.where}
      GROUP BY date
      ORDER BY date ASC
    `,
    params: query.params,
  };
};

const buildSessionHourTrendQuery = ({ hours = 24, todayOnly = false } = {}) => {
  const span = Math.min(168, Math.max(1, Math.floor(Number(hours) || 24)));
  const windowStart = todayOnly
    ? "datetime('now', '+8 hours', 'start of day', '-8 hours')"
    : "datetime('now', '-' || ? || ' hours')";
  return {
    sql: `
      SELECT
        strftime('%Y-%m-%d %H:00', datetime(started_at, '+8 hours')) AS date,
        ${SESSION_METRIC_COLUMNS}
      FROM visitor_sessions
      WHERE started_at >= ${windowStart}
      GROUP BY date
      ORDER BY date ASC
    `,
    params: todayOnly ? [] : [span],
  };
};

const toCount = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

const mergeTrendMetrics = (visitorRows = [], sessionRows = []) => {
  const byDate = new Map();

  for (const raw of Array.isArray(visitorRows) ? visitorRows : []) {
    const date = String(raw?.date || '');
    if (!date) continue;
    byDate.set(date, {
      date,
      count: toCount(raw.count),
      unique_ip: toCount(raw.unique_ip),
      sessions: 0,
      pageviews: 0,
      bounces: 0,
      duration_ms: 0,
    });
  }

  for (const raw of Array.isArray(sessionRows) ? sessionRows : []) {
    const date = String(raw?.date || '');
    if (!date) continue;
    const row = byDate.get(date) || {
      date,
      count: 0,
      unique_ip: 0,
      sessions: 0,
      pageviews: 0,
      bounces: 0,
      duration_ms: 0,
    };
    row.sessions = toCount(raw.sessions);
    row.pageviews = toCount(raw.pageviews);
    row.bounces = toCount(raw.bounces);
    row.duration_ms = toCount(raw.duration_ms);
    byDate.set(date, row);
  }

  return [...byDate.values()].sort((a, b) => String(a.date).localeCompare(String(b.date)));
};

module.exports = {
  MAX_SESSION_DURATION_MS,
  normalizeSessionId,
  clampSessionDurationMs,
  recordSessionVisit,
  finishVisitorSession,
  buildSessionDayTrendQuery,
  buildSessionHourTrendQuery,
  mergeTrendMetrics,
};
