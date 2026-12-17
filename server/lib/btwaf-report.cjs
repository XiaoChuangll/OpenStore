const fs = require('fs');
const path = require('path');
const geoip = require('geoip-lite');
const UAParser = require('ua-parser-js');
const { listLogFiles, parseLogLine } = require('./btwaf-logs.cjs');

const ALLOWED_RANGES = new Set(['7d', '30d', 'all']);
const RANGE_DAYS = { '7d': 7, '30d': 30 };
const MAX_REPORT_FILES = 500;
const MAX_REPORT_BYTES = 64 * 1024 * 1024;
const CACHE_TTL_MS = 60 * 1000;
const CACHE_LIMIT = 12;

const reportCache = new Map();
const dateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

let regionDisplayNames = null;
try {
  if (typeof Intl.DisplayNames === 'function') {
    regionDisplayNames = new Intl.DisplayNames(['zh-CN'], { type: 'region' });
  }
} catch {
  regionDisplayNames = null;
}

const toDateKey = (date) => dateFormatter.format(date);
const shiftDateKey = (key, days) => {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
};

const dateKeyFromEntry = (time) => {
  const value = String(time || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : '';
};

const dateKeyFromFile = (file) => {
  const matched = /_(\d{4}-\d{2}-\d{2})\.log$/i.exec(file.name);
  if (matched) return matched[1];
  const date = new Date(file.mtime);
  return Number.isNaN(date.getTime()) ? '' : toDateKey(date);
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

const normalizeHost = (request) => {
  const matched = /^host:\s*([^\r\n]+)/im.exec(String(request || ''));
  if (!matched) return '未识别 Host';
  const host = matched[1]
    .trim()
    .toLowerCase()
    .replace(/:\d+$/, '')
    .slice(0, 180);
  return host || '未识别 Host';
};

const regionName = (code) => {
  if (!code || code === 'UNKNOWN') return '未知地区';
  if (code === 'CN') return '中国';
  if (code === 'HK') return '中国香港';
  if (code === 'MO') return '中国澳门';
  if (code === 'TW') return '中国台湾';
  try {
    return regionDisplayNames?.of(code) || code;
  } catch {
    return code;
  }
};

const increment = (map, key, amount = 1) => {
  map.set(key, (map.get(key) || 0) + amount);
};

const rankedItems = (map, limit) =>
  [...map.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([name, count]) => ({ name, count }));

const emptyReport = ({ range, directory, error, today, totalFiles }) => ({
  available: false,
  error: error || '',
  directory: directory || '',
  range,
  startDate: '',
  endDate: today,
  totalFiles: totalFiles || 0,
  filesInRange: 0,
  scannedFiles: 0,
  bytesRead: 0,
  totalEntries: 0,
  invalidLines: 0,
  uniqueIps: 0,
  uniquePaths: 0,
  uniqueHosts: 0,
  ruleCount: 0,
  typeCount: 0,
  truncated: false,
  generatedAt: new Date().toISOString(),
  trend: [],
  typeDistribution: [],
  methodDistribution: [],
  topIps: [],
  topPaths: [],
  topHosts: [],
  topClients: [],
  topCountries: [],
});

const readLogSegment = async (fullPath, size, maxBytes) => {
  const length = Math.min(size, maxBytes);
  const start = size - length;
  const buffer = Buffer.alloc(length);
  if (length > 0) {
    const handle = await fs.promises.open(fullPath, 'r');
    try {
      await handle.read(buffer, 0, length, start);
    } finally {
      await handle.close();
    }
  }

  let text = buffer.toString('utf8');
  if (start > 0) {
    const firstNewline = text.indexOf('\n');
    text = firstNewline >= 0 ? text.slice(firstNewline + 1) : '';
  }
  return { text, bytesRead: length, partial: start > 0 };
};

const buildBtwafReport = async (options = {}) => {
  const requestedRange = String(options.range || '7d').toLowerCase();
  const range = ALLOWED_RANGES.has(requestedRange) ? requestedRange : '7d';
  const now = options.now instanceof Date ? options.now : new Date();
  const today = toDateKey(now);
  const startDate =
    range === 'all' ? '' : shiftDateKey(today, -(RANGE_DAYS[range] - 1));

  const listed = await listLogFiles(options.dir);
  if (!listed.available) {
    return emptyReport({
      range,
      directory: listed.directory,
      error: listed.error,
      today,
      totalFiles: listed.files.length,
    });
  }

  const selectedFiles = listed.files
    .filter((file) => !startDate || dateKeyFromFile(file) >= startDate)
    .slice(0, MAX_REPORT_FILES);
  const signature = selectedFiles
    .map((file) => `${file.name}:${file.size}:${file.mtime}`)
    .join('|');
  const cacheKey = `${listed.directory}|${range}`;
  const cached = reportCache.get(cacheKey);
  if (
    !options.refresh &&
    cached &&
    cached.signature === signature &&
    Date.now() - cached.cachedAt < CACHE_TTL_MS
  ) {
    return cached.data;
  }

  const typeCounts = new Map();
  const methodCounts = new Map();
  const hostCounts = new Map();
  const ipCounts = new Map();
  const pathCounts = new Map();
  const clientCounts = new Map();
  const countryCounts = new Map();
  const trendBuckets = new Map();
  const uniqueIps = new Set();
  const uniquePaths = new Set();
  const uniqueHosts = new Set();
  const uniqueRules = new Set();

  const countryCache = new Map();
  const clientCache = new Map();
  const countryCodeFor = (ip) => {
    if (!ip) return 'UNKNOWN';
    if (countryCache.has(ip)) return countryCache.get(ip);
    let code = 'UNKNOWN';
    try {
      code = geoip.lookup(ip)?.country || 'UNKNOWN';
    } catch {
      code = 'UNKNOWN';
    }
    countryCache.set(ip, code);
    return code;
  };
  const clientNameFor = (userAgent) => {
    const raw = String(userAgent || '').trim();
    if (!raw) return '未知客户端';
    if (clientCache.has(raw)) return clientCache.get(raw);

    let name = '';
    try {
      name = new UAParser(raw).getBrowser().name || '';
    } catch {
      name = '';
    }
    if (!name) {
      const lower = raw.toLowerCase();
      if (lower.includes('bot') || lower.includes('crawler') || lower.includes('spider')) {
        name = '爬虫 / 机器人';
      } else if (lower.includes('curl')) {
        name = 'curl';
      } else if (lower.includes('python')) {
        name = 'Python';
      } else if (lower.includes('go-http')) {
        name = 'Go HTTP';
      } else {
        name = '其他客户端';
      }
    }
    clientCache.set(raw, name);
    return name;
  };

  let remainingBytes = MAX_REPORT_BYTES;
  let bytesRead = 0;
  let scannedFiles = 0;
  let totalEntries = 0;
  let invalidLines = 0;
  let truncated = selectedFiles.length > MAX_REPORT_FILES;

  for (const file of selectedFiles) {
    if (remainingBytes <= 0) {
      truncated = true;
      break;
    }

    const fullPath = path.join(listed.directory, file.name);
    let stat;
    try {
      stat = await fs.promises.stat(fullPath);
    } catch {
      truncated = true;
      continue;
    }
    if (!stat.isFile()) continue;

    const segment = await readLogSegment(fullPath, stat.size, remainingBytes);
    bytesRead += segment.bytesRead;
    remainingBytes -= segment.bytesRead;
    scannedFiles += 1;
    if (segment.partial) truncated = true;

    const lines = segment.text.split(/\r?\n/);
    for (const line of lines) {
      if (!line.trim()) continue;
      const entry = parseLogLine(line);
      if (!entry) continue;
      if (!entry.parsed) {
        invalidLines += 1;
        continue;
      }

      const dateKey = dateKeyFromEntry(entry.time);
      if (startDate && dateKey && dateKey < startDate) continue;

      totalEntries += 1;
      if (entry.ip) {
        uniqueIps.add(entry.ip);
        increment(ipCounts, entry.ip);
        const countryCode = countryCodeFor(entry.ip);
        increment(countryCounts, countryCode);
      }

      if (entry.path) {
        uniquePaths.add(entry.path);
        increment(pathCounts, entry.path);
      }

      const host = normalizeHost(entry.request);
      increment(hostCounts, host);
      if (host !== '未识别 Host') uniqueHosts.add(host);

      const rule = entry.reason || '未记录规则';
      uniqueRules.add(rule);
      increment(typeCounts, entry.label || entry.attackType || '未分类');
      increment(methodCounts, String(entry.method || 'UNKNOWN').toUpperCase());
      increment(clientCounts, clientNameFor(entry.userAgent));

      if (dateKey) {
        let bucket = trendBuckets.get(dateKey);
        if (!bucket) {
          bucket = { count: 0, ips: new Set() };
          trendBuckets.set(dateKey, bucket);
        }
        bucket.count += 1;
        if (entry.ip) bucket.ips.add(entry.ip);
      }
    }
  }

  const trendDates =
    range === 'all'
      ? [...trendBuckets.keys()].sort()
      : createDateBuckets(startDate, today);
  const trend = trendDates.map((date) => {
    const bucket = trendBuckets.get(date);
    return {
      date,
      count: bucket?.count || 0,
      uniqueIps: bucket?.ips.size || 0,
    };
  });

  const topIps = [...ipCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 10)
    .map(([ip, count]) => {
      const countryCode = countryCodeFor(ip);
      return { ip, count, countryCode, countryName: regionName(countryCode) };
    });

  const data = {
    available: true,
    error: '',
    directory: listed.directory,
    range,
    startDate: range === 'all' ? trendDates[0] || '' : startDate,
    endDate: range === 'all' ? trendDates[trendDates.length - 1] || today : today,
    totalFiles: listed.files.length,
    filesInRange: selectedFiles.length,
    scannedFiles,
    bytesRead,
    totalEntries,
    invalidLines,
    uniqueIps: uniqueIps.size,
    uniquePaths: uniquePaths.size,
    uniqueHosts: uniqueHosts.size,
    ruleCount: uniqueRules.size,
    typeCount: typeCounts.size,
    truncated,
    generatedAt: new Date().toISOString(),
    trend,
    typeDistribution: rankedItems(typeCounts, typeCounts.size),
    methodDistribution: rankedItems(methodCounts, methodCounts.size),
    topIps,
    topPaths: rankedItems(pathCounts, 10),
    topHosts: rankedItems(hostCounts, 10),
    topClients: rankedItems(clientCounts, 8),
    topCountries: rankedItems(countryCounts, 30).map((item) => ({
      code: item.name,
      name: regionName(item.name),
      count: item.count,
    })),
  };

  reportCache.set(cacheKey, {
    signature,
    cachedAt: Date.now(),
    data,
  });
  while (reportCache.size > CACHE_LIMIT) {
    reportCache.delete(reportCache.keys().next().value);
  }

  return data;
};

module.exports = {
  ALLOWED_RANGES,
  buildBtwafReport,
};
