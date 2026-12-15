/*
 * 异常应用（屏蔽列表）的内存缓存。
 *
 * 上游偶尔会返回脏数据，后台可以按包名把应用屏蔽掉。
 * 这个表很小但读得极频繁（每次浏览/筛选都要用），所以进程内缓存 10 秒，
 * 后台增删时调用 invalidateBlockedAppsCache() 立即失效。
 */
const db = require('../database.cjs');
// ---- 异常应用：屏蔽上游脏数据 ----
const blockedAppsCache = { at: 0, set: new Set() };
const BLOCKED_APPS_TTL_MS = 10 * 1000;

const loadBlockedAppPackages = (cb) => {
  const now = Date.now();
  if (now - blockedAppsCache.at < BLOCKED_APPS_TTL_MS) return cb(blockedAppsCache.set);

  db.all(`SELECT package FROM blocked_apps`, [], (err, rows) => {
    if (!err) {
      blockedAppsCache.at = now;
      blockedAppsCache.set = new Set(
        rows.map((row) => String(row.package || '').toLowerCase()).filter(Boolean)
      );
    }
    cb(blockedAppsCache.set);
  });
};

const invalidateBlockedAppsCache = () => {
  blockedAppsCache.at = 0;
};

/** 从一条榜单/列表记录里取包名（不同接口字段名不完全一致） */
const pkgOfRow = (row) => {
  if (!row || typeof row !== 'object') return '';
  return String(row.pkg_name || row.package || (row.app && row.app.pkg_name) || '').toLowerCase();
};

/**
 * 递归剔除响应里被屏蔽的应用（榜单 / 列表类返回）。
 * 以「数组里的对象带包名字段」为准，各种榜单结构都能命中；返回是否改动过。
 */
const stripBlockedAppRows = (node, blocked) => {
  if (!blocked || !blocked.size) return false;
  if (Array.isArray(node)) {
    let changed = false;
    for (let i = node.length - 1; i >= 0; i -= 1) {
      const item = node[i];
      const pkg = pkgOfRow(item);
      if (pkg && blocked.has(pkg)) {
        node.splice(i, 1);
        changed = true;
        continue;
      }
      if (stripBlockedAppRows(item, blocked)) changed = true;
    }
    return changed;
  }
  if (node && typeof node === 'object') {
    let changed = false;
    for (const key of Object.keys(node)) {
      if (stripBlockedAppRows(node[key], blocked)) changed = true;
    }
    return changed;
  }
  return false;
};

module.exports = { loadBlockedAppPackages, invalidateBlockedAppsCache, stripBlockedAppRows };
