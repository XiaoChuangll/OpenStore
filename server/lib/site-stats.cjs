const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { DuckDBInstance } = require('@duckdb/node-api');

const SYSTEM_DATA_DIR = '/www/server/bt_site_total';
const PROJECT_DATA_DIR = path.resolve(__dirname, '../../bt_site_total');
const SNAPSHOT_ROOT = path.resolve(__dirname, '../.cache/site-stats-snapshots');
const CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_LIMIT = 24;
const ALLOWED_RANGES = new Set(['today', '7d', '30d', 'all']);

const BROWSER_NAMES = [
  '未知浏览器',
  'Edge',
  'Opera',
  '360 Browser',
  'QQ Browser',
  'Sogou',
  'Vivaldi',
  'Cent Browser',
  'Twinkstar',
  'Maxthon',
  '2345 Browser',
  'Samsung Browser',
  'UC Browser',
  'Quark',
  'Vivo Browser',
  'OPPO Browser',
  'Xiaomi Browser',
  'Huawei Browser',
  'Baidu Browser',
  'DuckDuckGo',
  'Whale',
  'Yandex Browser',
  'Brave',
  'Firefox',
  'Chrome',
  'Safari',
  'Internet Explorer',
  'Arc',
  'Opera Mini',
  'Opera GX',
  'Kiwi Browser',
  'Floorp',
  'Waterfox',
  'Pale Moon',
];

const OS_NAMES = [
  '未知系统',
  'Windows',
  'macOS',
  'iOS',
  'Android',
  'Chrome OS',
  'Ubuntu',
  'Debian',
  'Fedora',
  'CentOS',
  'Red Hat',
  'Arch Linux',
  'Linux',
  'FreeBSD',
  'OpenBSD',
  'HarmonyOS',
  'iPadOS',
  'Linux Mint',
  'Alpine Linux',
  'Deepin',
  'Manjaro',
  'openSUSE',
];

const DEVICE_NAMES = ['未知设备', '桌面端', '移动端', '平板'];

const reportCache = new Map();
const inFlight = new Map();
const dateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const hourFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Shanghai',
  hour: '2-digit',
  hour12: false,
  hourCycle: 'h23',
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const toNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};
const round = (value, digits = 1) => {
  const number = toNumber(value);
  return Number(number.toFixed(digits));
};
const toDateKey = (date) => dateFormatter.format(date);
const shiftDateKey = (key, days) => {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
};

const createDateBuckets = (start, end) => {
  const dates = [];
  let cursor = start;
  let guard = 0;
  while (cursor <= end && guard < 370) {
    dates.push(cursor);
    cursor = shiftDateKey(cursor, 1);
    guard += 1;
  }
  return dates;
};

const normalizeDateTime = (value) => {
  const matched = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/.exec(String(value || ''));
  return matched ? `${matched[1]} ${matched[2]}` : '';
};

const databaseFileOf = (dir) => path.join(dir, 'db', 'bt_site_total.db');
const walFileOf = (dir) => `${databaseFileOf(dir)}.wal`;

const pathExists = async (target) => {
  try {
    return (await fs.promises.stat(target)).isFile();
  } catch {
    return false;
  }
};

const resolveSiteStatsDir = async (explicitDir) => {
  const configured = String(explicitDir || process.env.BT_SITE_TOTAL_DIR || '').trim();
  if (configured) return path.resolve(configured);

  for (const candidate of [SYSTEM_DATA_DIR, PROJECT_DATA_DIR]) {
    const resolved = path.resolve(candidate);
    if (await pathExists(databaseFileOf(resolved))) return resolved;
  }
  return path.resolve(SYSTEM_DATA_DIR);
};

const fileSignature = async (dir) => {
  const files = [databaseFileOf(dir), walFileOf(dir)];
  const stats = await Promise.all(
    files.map(async (file) => {
      try {
        const stat = await fs.promises.stat(file);
        return `${stat.size}:${stat.mtimeMs}`;
      } catch {
        return '';
      }
    })
  );
  return stats.join('|');
};

const emptyReport = ({ range, host, directory, error, startDate, endDate }) => ({
  available: false,
  error: error || '',
  directory: directory || '',
  range,
  host,
  startDate,
  endDate,
  sourceMode: '',
  cached: false,
  trendGranularity: range === 'today' ? 'hour' : 'day',
  generatedAt: new Date().toISOString(),
  lastEventAt: '',
  pv: 0,
  uv: 0,
  ipCount: 0,
  sessions: 0,
  bounceRate: 0,
  avgDuration: 0,
  hosts: [],
  trend: [],
  topPages: [],
  topReferrers: [],
  topCountries: [],
  topProvinces: [],
  topBrowsers: [],
  topOs: [],
  devices: [],
  performance: {
    lcp: 0,
    inp: 0,
    ttfb: 0,
    cls: 0,
    samples: { lcp: 0, inp: 0, ttfb: 0, cls: 0 },
  },
});

const pvFilter = ({ startTimestamp, host, eventType = 1 }) => {
  const clauses = [`event_type = ${Number(eventType) || 1}`];
  const params = [];
  if (startTimestamp) {
    params.push(startTimestamp);
    clauses.push(`created_at >= $${params.length}::TIMESTAMPTZ`);
  }
  if (host) {
    params.push(host);
    clauses.push(`hostname = $${params.length}`);
  }
  return { sql: clauses.join(' AND '), params };
};

const toRanked = (rows, limit = 10) =>
  rows
    .map((row) => ({ name: String(row.name || '未知'), count: toNumber(row.count) }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, limit);

const toMappedDistribution = (rows, names, limit = 10) => {
  const merged = new Map();
  for (const row of rows) {
    const code = Number(row.code);
    const name = names[code] || '其他';
    merged.set(name, (merged.get(name) || 0) + toNumber(row.count));
  }
  return [...merged.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, limit);
};

const runQueries = async (
  connection,
  { range, host, startDate, today, startTimestamp, now }
) => {
  const query = async (sql, params = []) =>
    (await connection.runAndReadAll(sql, params)).getRowObjectsJson();

  const baseFilter = pvFilter({ startTimestamp, host: '', eventType: 1 });
  const filter = pvFilter({ startTimestamp, host, eventType: 1 });
  const perfFilter = pvFilter({ startTimestamp, host, eventType: 5 });

  const hostRows = await query(
    `SELECT COALESCE(NULLIF(hostname, ''), '未知站点') AS name, COUNT(*) AS count
     FROM website_event
     WHERE ${baseFilter.sql}
     GROUP BY 1
     ORDER BY count DESC, name ASC
     LIMIT 50`,
    baseFilter.params
  );

  const kpiRows = await query(
    `WITH pv AS (
       SELECT * FROM website_event WHERE ${filter.sql}
     ),
     sessions AS (
       SELECT session_id, COUNT(*) AS page_views
       FROM pv
       WHERE session_id IS NOT NULL
       GROUP BY session_id
     )
     SELECT
       (SELECT COUNT(*) FROM pv) AS pv,
       (SELECT COUNT(DISTINCT distinct_id) FROM pv WHERE distinct_id IS NOT NULL AND distinct_id <> '') AS uv,
       (SELECT COUNT(DISTINCT ip) FROM pv WHERE ip IS NOT NULL AND ip <> '') AS ip_count,
       (SELECT COUNT(*) FROM sessions) AS sessions,
       (SELECT COALESCE(100.0 * COUNT(*) FILTER (WHERE page_views = 1) / NULLIF(COUNT(*), 0), 0) FROM sessions) AS bounce_rate,
       (SELECT COALESCE(AVG(page_duration), 0) FROM pv WHERE page_duration IS NOT NULL) AS avg_duration,
       (SELECT MAX(created_at) FROM pv) AS last_event_at`,
    filter.params
  );

  const trendDateFormat = range === 'today' ? '%H:00' : '%Y-%m-%d';
  const trendRows = await query(
    `SELECT
       strftime(created_at AT TIME ZONE 'Asia/Shanghai', '${trendDateFormat}') AS date,
       COUNT(*) AS pv,
       COUNT(DISTINCT distinct_id) AS uv
     FROM website_event
     WHERE ${filter.sql}
     GROUP BY 1
     ORDER BY 1`,
    filter.params
  );

  const pagesRows = await query(
    `SELECT
       COALESCE(
         NULLIF(regexp_replace(COALESCE(url_path, ''), '^https?://[^/]+', ''), ''),
         '/'
       ) AS name,
       COUNT(*) AS count
     FROM website_event
     WHERE ${filter.sql}
     GROUP BY 1
     ORDER BY count DESC, name ASC
     LIMIT 12`,
    filter.params
  );

  const referrerRows = await query(
    `SELECT COALESCE(NULLIF(referrer_domain, ''), '直接访问') AS name, COUNT(*) AS count
     FROM website_event
     WHERE ${filter.sql}
     GROUP BY 1
     ORDER BY count DESC, name ASC
     LIMIT 10`,
    filter.params
  );

  const countryRows = await query(
    `SELECT COALESCE(NULLIF(country, ''), '未知地区') AS name, COUNT(*) AS count
     FROM website_event
     WHERE ${filter.sql}
     GROUP BY 1
     ORDER BY count DESC, name ASC
     LIMIT 10`,
    filter.params
  );

  const provinceRows = await query(
    `SELECT COALESCE(NULLIF(region, ''), '未知省份') AS name, COUNT(*) AS count
     FROM website_event
     WHERE ${filter.sql} AND country = '中国'
     GROUP BY 1
     ORDER BY count DESC, name ASC
     LIMIT 34`,
    filter.params
  );

  const browserRows = await query(
    `SELECT browser AS code, COUNT(*) AS count
     FROM website_event
     WHERE ${filter.sql}
     GROUP BY 1
     ORDER BY count DESC`,
    filter.params
  );

  const osRows = await query(
    `SELECT os AS code, COUNT(*) AS count
     FROM website_event
     WHERE ${filter.sql}
     GROUP BY 1
     ORDER BY count DESC`,
    filter.params
  );

  const deviceRows = await query(
    `SELECT device AS code, COUNT(*) AS count
     FROM website_event
     WHERE ${filter.sql}
     GROUP BY 1
     ORDER BY count DESC`,
    filter.params
  );

  const perfRows = await query(
    `SELECT
       quantile_cont(lcp, 0.75) AS lcp,
       quantile_cont(inp, 0.75) AS inp,
       quantile_cont(ttfb, 0.75) AS ttfb,
       quantile_cont(cls, 0.75) AS cls,
       COUNT(lcp) AS lcp_samples,
       COUNT(inp) AS inp_samples,
       COUNT(ttfb) AS ttfb_samples,
       COUNT(cls) AS cls_samples
     FROM website_event
     WHERE ${perfFilter.sql}`,
    perfFilter.params
  );

  const kpi = kpiRows[0] || {};
  const perf = perfRows[0] || {};
  const trendMap = new Map(
    trendRows.map((row) => [
      String(row.date || ''),
      { pv: toNumber(row.pv), uv: toNumber(row.uv) },
    ])
  );
  const currentHour = Number(hourFormatter.format(now));
  const trendDates =
    range === 'today'
      ? Array.from(
          { length: currentHour + 1 },
          (_, hour) => `${String(hour).padStart(2, '0')}:00`
        )
      : range === 'all'
        ? [...trendMap.keys()].filter(Boolean).sort()
        : createDateBuckets(startDate, today);
  const trend = trendDates.map((date) => ({
    date,
    pv: trendMap.get(date)?.pv || 0,
    uv: trendMap.get(date)?.uv || 0,
  }));

  return {
    trendGranularity: range === 'today' ? 'hour' : 'day',
    pv: toNumber(kpi.pv),
    uv: toNumber(kpi.uv),
    ipCount: toNumber(kpi.ip_count),
    sessions: toNumber(kpi.sessions),
    bounceRate: round(kpi.bounce_rate, 1),
    avgDuration: round(kpi.avg_duration, 1),
    lastEventAt: normalizeDateTime(kpi.last_event_at),
    hosts: toRanked(hostRows, 50),
    trend,
    topPages: toRanked(pagesRows, 12),
    topReferrers: toRanked(referrerRows, 10),
    topCountries: toRanked(countryRows, 10),
    topProvinces: toRanked(provinceRows, 34),
    topBrowsers: toMappedDistribution(browserRows, BROWSER_NAMES, 50),
    topOs: toMappedDistribution(osRows, OS_NAMES, 50),
    devices: toMappedDistribution(deviceRows, DEVICE_NAMES, 10),
    performance: {
      lcp: round(perf.lcp, 1),
      inp: round(perf.inp, 1),
      ttfb: round(perf.ttfb, 1),
      cls: round(perf.cls, 3),
      samples: {
        lcp: toNumber(perf.lcp_samples),
        inp: toNumber(perf.inp_samples),
        ttfb: toNumber(perf.ttfb_samples),
        cls: toNumber(perf.cls_samples),
      },
    },
  };
};

const executeOnDatabase = async (dbPath, readOnly, options) => {
  let instance = null;
  let connection = null;
  try {
    instance = await DuckDBInstance.create(
      dbPath,
      readOnly ? { access_mode: 'READ_ONLY' } : {}
    );
    connection = await instance.connect();
    return await runQueries(connection, options);
  } finally {
    try {
      connection?.closeSync();
    } catch {}
    try {
      instance?.closeSync();
    } catch {}
  }
};

const executeOnSnapshot = async (sourceDir, options) => {
  await fs.promises.mkdir(SNAPSHOT_ROOT, { recursive: true });
  let lastError = null;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const tempDir = path.join(
      SNAPSHOT_ROOT,
      `${process.pid}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`
    );
    const snapshotDb = path.join(tempDir, 'bt_site_total.db');
    const snapshotWal = `${snapshotDb}.wal`;
    try {
      await fs.promises.mkdir(tempDir, { recursive: true });
      await fs.promises.copyFile(databaseFileOf(sourceDir), snapshotDb);
      if (await pathExists(walFileOf(sourceDir))) {
        await fs.promises.copyFile(walFileOf(sourceDir), snapshotWal);
      }
      return await executeOnDatabase(snapshotDb, false, options);
    } catch (error) {
      lastError = error;
      if (attempt === 0) await sleep(250);
    } finally {
      await fs.promises.rm(tempDir, { recursive: true, force: true }).catch(() => {});
    }
  }

  throw lastError || new Error('无法创建网站统计数据库快照');
};

const buildSiteStatsReport = async (options = {}) => {
  const requestedRange = String(options.range || '7d').toLowerCase();
  const range = ALLOWED_RANGES.has(requestedRange) ? requestedRange : '7d';
  const host = String(options.host || '').trim().slice(0, 180);
  const now = options.now instanceof Date ? options.now : new Date();
  const today = toDateKey(now);
  const startDate =
    range === 'today'
      ? today
      : range === '7d'
        ? shiftDateKey(today, -6)
        : range === '30d'
          ? shiftDateKey(today, -29)
          : '';
  const endDate = range === 'all' ? '' : today;
  const startTimestamp = startDate ? `${startDate}T00:00:00+08:00` : '';

  const directory = await resolveSiteStatsDir(options.dir);
  const dbPath = databaseFileOf(directory);
  if (!(await pathExists(dbPath))) {
    return emptyReport({
      range,
      host,
      directory,
      error: '网站统计数据库不存在',
      startDate,
      endDate,
    });
  }

  const signature = await fileSignature(directory);
  const cacheKey = `${directory}|${range}|${host}`;
  const cached = reportCache.get(cacheKey);
  if (
    !options.refresh &&
    cached &&
    cached.signature === signature &&
    Date.now() - cached.cachedAt < CACHE_TTL_MS
  ) {
    return { ...cached.data, cached: true };
  }
  if (!options.refresh && inFlight.has(cacheKey)) {
    return inFlight.get(cacheKey);
  }

  const queryOptions = { range, host, startDate, today, startTimestamp, now };
  const task = (async () => {
    let data;
    let sourceMode = 'live';
    try {
      if (options.forceSnapshot) throw new Error('snapshot requested');
      data = await executeOnDatabase(dbPath, true, queryOptions);
    } catch (directError) {
      try {
        data = await executeOnSnapshot(directory, queryOptions);
        sourceMode = 'snapshot';
      } catch (snapshotError) {
        const error = new Error(
          `网站统计数据库无法读取：${snapshotError.message || directError.message}`
        );
        error.code = 'BT_SITE_UNAVAILABLE';
        throw error;
      }
    }

    const resolved = {
      available: true,
      error: '',
      directory,
      range,
      host,
      startDate: range === 'all' ? data.trend[0]?.date || '' : startDate,
      endDate: range === 'all' ? data.trend.at(-1)?.date || today : endDate,
      sourceMode,
      cached: false,
      generatedAt: new Date().toISOString(),
      ...data,
    };
    reportCache.set(cacheKey, {
      signature,
      cachedAt: Date.now(),
      data: resolved,
    });
    while (reportCache.size > CACHE_LIMIT) {
      reportCache.delete(reportCache.keys().next().value);
    }
    return resolved;
  })();

  inFlight.set(cacheKey, task);
  try {
    return await task;
  } finally {
    inFlight.delete(cacheKey);
  }
};

module.exports = {
  ALLOWED_RANGES,
  BROWSER_NAMES,
  OS_NAMES,
  DEVICE_NAMES,
  resolveSiteStatsDir,
  buildSiteStatsReport,
};
