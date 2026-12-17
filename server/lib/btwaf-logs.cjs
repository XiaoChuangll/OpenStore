const fs = require('fs');
const path = require('path');

const DEFAULT_LOG_DIR = '/www/wwwlogs/btwaf';
const PROJECT_LOG_DIR = path.resolve(__dirname, '../../btwaf');
const MAX_FILES = 500;
const MIN_TAIL_LINES = 50;
const MAX_TAIL_LINES = 2000;
const MIN_TAIL_BYTES = 256 * 1024;
const MAX_TAIL_BYTES = 4 * 1024 * 1024;

const getLogDir = (dir) => path.resolve(dir || process.env.BTWAF_LOG_DIR || DEFAULT_LOG_DIR);

const directoryExists = async (target) => {
  try {
    const stat = await fs.promises.stat(target);
    return stat.isDirectory();
  } catch (error) {
    return error?.code !== 'ENOENT' && error?.code !== 'ENOTDIR';
  }
};

/*
 * 线上使用宝塔 WAF 的固定目录；本地没有该目录时，自动回退到项目根目录的 btwaf。
 * 显式传入目录或配置 BTWAF_LOG_DIR 时仍以指定路径为准，不额外增加后台设置项。
 */
const resolveLogDir = async (dir, options = {}) => {
  const explicit = dir || process.env.BTWAF_LOG_DIR;
  if (explicit) return path.resolve(String(explicit));

  const systemDir = path.resolve(options.systemDir || DEFAULT_LOG_DIR);
  const projectDir = path.resolve(options.projectDir || PROJECT_LOG_DIR);
  if (await directoryExists(systemDir)) return systemDir;
  if (await directoryExists(projectDir)) return projectDir;
  return systemDir;
};

const isLogFileName = (name) => {
  const value = String(name || '');
  return Boolean(value) && !value.startsWith('.') && /^[^/\\\0]+\.log$/i.test(value);
};

const resolveLogPath = (name, dir) => {
  const root = getLogDir(dir);
  const value = String(name || '').trim();
  if (!value || !isLogFileName(value) || value !== path.basename(value)) return null;
  const full = path.resolve(root, value);
  return full.startsWith(`${root}${path.sep}`) ? full : null;
};

const parseLogLine = (line) => {
  const raw = String(line || '').replace(/\r$/, '');
  if (!raw.trim()) return null;

  try {
    const row = JSON.parse(raw);
    if (!Array.isArray(row)) throw new Error('not log array');
    const text = (value) => (value === null || value === undefined ? '' : String(value));
    return {
      parsed: true,
      time: text(row[0]),
      ip: text(row[1]),
      method: text(row[2]),
      path: text(row[3]),
      userAgent: text(row[4]),
      attackType: text(row[5]),
      reason: text(row[6]),
      request: text(row[7]),
      label: text(row[8]),
    };
  } catch {
    return {
      parsed: false,
      time: '',
      ip: '',
      method: '',
      path: '',
      userAgent: '',
      attackType: '',
      reason: '',
      request: '',
      label: '',
      raw,
    };
  }
};

const listLogFiles = async (dir) => {
  const root = await resolveLogDir(dir);
  let entries;
  try {
    entries = await fs.promises.readdir(root, { withFileTypes: true });
  } catch (error) {
    const unavailable = error?.code === 'ENOENT' || error?.code === 'ENOTDIR';
    const denied = error?.code === 'EACCES' || error?.code === 'EPERM';
    return {
      available: false,
      directory: root,
      files: [],
      error: unavailable
        ? '日志目录不存在'
        : denied
          ? '没有权限读取日志目录'
          : '读取日志目录失败',
    };
  }

  const files = [];
  for (const entry of entries) {
    if (!entry.isFile() || !isLogFileName(entry.name)) continue;
    try {
      const full = path.join(root, entry.name);
      const stat = await fs.promises.lstat(full);
      if (!stat.isFile() || stat.isSymbolicLink()) continue;
      files.push({
        name: entry.name,
        size: stat.size,
        mtime: stat.mtime.toISOString(),
      });
    } catch {
      // 单个文件在扫描期间消失或无权限时跳过
    }
  }

  files.sort((a, b) => b.mtime.localeCompare(a.mtime) || b.name.localeCompare(a.name));
  return {
    available: true,
    directory: root,
    files: files.slice(0, MAX_FILES),
    error: '',
  };
};

const readLogTail = async (name, options = {}) => {
  const dir = await resolveLogDir(options.dir);
  const fullPath = resolveLogPath(name, dir);
  if (!fullPath) {
    const error = new Error('无效的日志文件名');
    error.code = 'INVALID_NAME';
    throw error;
  }

  const stat = await fs.promises.lstat(fullPath);
  if (!stat.isFile() || stat.isSymbolicLink()) {
    const error = new Error('日志文件不存在');
    error.code = 'ENOENT';
    throw error;
  }

  const tail = Math.min(
    MAX_TAIL_LINES,
    Math.max(MIN_TAIL_LINES, Math.floor(Number(options.tail) || 500))
  );
  const maxBytes = Math.min(
    MAX_TAIL_BYTES,
    Math.max(MIN_TAIL_BYTES, tail * 2048)
  );
  const start = Math.max(0, stat.size - maxBytes);
  const length = stat.size - start;
  const buffer = Buffer.alloc(length);

  if (length > 0) {
    const handle = await fs.promises.open(fullPath, 'r');
    try {
      await handle.read(buffer, 0, length, start);
    } finally {
      await handle.close();
    }
  }

  if (buffer.includes(0)) {
    const error = new Error('该文件不是可读取的文本日志');
    error.code = 'UNSUPPORTED_FILE';
    throw error;
  }

  let text = buffer.toString('utf8');
  if (start > 0) {
    const firstNewline = text.indexOf('\n');
    text = firstNewline >= 0 ? text.slice(firstNewline + 1) : '';
  }

  const lines = text.split(/\r?\n/);
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  const selected = lines.slice(-tail);
  const entries = selected.map(parseLogLine).filter(Boolean);

  return {
    name: path.basename(fullPath),
    size: stat.size,
    mtime: stat.mtime.toISOString(),
    tail,
    truncated: start > 0 || lines.length > tail,
    entries,
  };
};

module.exports = {
  DEFAULT_LOG_DIR,
  PROJECT_LOG_DIR,
  getLogDir,
  resolveLogDir,
  isLogFileName,
  resolveLogPath,
  parseLogLine,
  listLogFiles,
  readLogTail,
};
