/*
 * 前台页面路径归类 + 各数据源的新鲜度定义。
 *
 * 后台「数据新鲜度」面板用它把访客表里的原始路径聚合成可读的页面名，
 * 详情页（/topics/xxx、/articles/xxx…）归并到对应的列表页，榜单保留到二级路径。
 */
const FRESHNESS_SOURCES = [
  // 只统计「前台访客真的会读到」的数据；访客统计、后端进程这类纯后台信息不再出现在这里
  { key: 'apps', label: '应用库', table: 'apps', column: 'updated_at', ttl: 86400 },
  { key: 'blogs', label: '文章', table: 'blogs', column: 'updated_at', ttl: 604800 },
  { key: 'announcements', label: '公告', table: 'announcements', column: 'updated_at', ttl: 604800 },
  { key: 'comments', label: '评论', table: 'comments', column: 'created_at', ttl: 86400 },
  { key: 'friend_links', label: '友情链接', table: 'friend_links', column: 'updated_at', ttl: 2592000 },
  { key: 'group_chats', label: '群聊', table: 'group_chats', column: 'updated_at', ttl: 2592000 }
];

// 页面访问新鲜度：访客表里存的是前台页面路径，这里聚合成「哪个页面最近被访问、近 30 天被访问多少次」。
// 详情页（/topics/xxx、/articles/xxx…）归并到对应的列表页，榜单保留到二级路径。
const PAGE_LABELS = {
  '/': '首页',
  '/exploration': '探索（市场数据）',
  '/apps': '应用',
  '/app-cards': '应用卡片',
  '/topics': '专题',
  '/updates': '更新',
  '/articles': '文章',
  '/about': '关于',
  '/submit': '投稿',
  '/music': '音乐',
  '/player': '播放器',
  '/dashboard': '应用详情',
  '/system-status': '系统状态',
  '/invite-test': '邀测',
  '/watch-apps': '手表应用',
  '/rank/total': '总榜',
  '/rank/growth': '飙升榜',
  '/rank/rising': '新星榜',
  '/rank/history': '下载量',
  '/rank/daily-kings': '每日下载王',
  '/rank/non-huawei': '第三方',
  '/rank/category': '分类榜',
  '/rank/developers': '开发者榜',
  '/rank/rating': '评分榜',
  '/rank/reputation': '口碑榜',
  '/search': '搜索',
  '/qmart': 'Qmart',
  '/tools': '工具',
  '/other': '其他页面'
};

const normalizeVisitorPath = (rawPath) => {
  const path = String(rawPath || '/').split('?')[0].split('#')[0] || '/';
  if (path === '/') return '/';
  const segments = path.split('/').filter(Boolean);
  if (!segments.length) return '/';
  if (['api', 'uploads', 'ws', 'assets'].includes(segments[0])) return '';
  if (/\.[a-z0-9]+$/i.test(path)) return '';
  if (path === '/rank') return '/rank/total';
  if (segments[0] === 'miaomiao' && segments[1] === 'wearable') return '/watch-apps';
  if (segments[0] === 'rank' && segments.length > 2) return `/${segments.slice(0, 2).join('/')}`;
  const normalized = segments.length > 1 && segments[0] !== 'rank' ? `/${segments[0]}` : path;
  return PAGE_LABELS[normalized] ? normalized : '/other';
};

module.exports = { FRESHNESS_SOURCES, PAGE_LABELS, normalizeVisitorPath };
