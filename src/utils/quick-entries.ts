export interface QuickEntry {
  title: string;
  description: string;
  url: string;
  icon: string;
}

export const QUICK_ENTRY_ICON_OPTIONS = [
  { value: 'link', label: '通用链接' },
  { value: 'grid', label: '应用库' },
  { value: 'watch', label: '手表专区' },
  { value: 'updates', label: '今日上新' },
  { value: 'daily', label: '下载王' },
  { value: 'invite', label: '邀测专区' },
  { value: 'topics', label: '精选专题' },
  { value: 'rank', label: '排行榜单' },
  { value: 'about', label: '关于我们' },
];

export const DEFAULT_QUICK_ENTRIES: QuickEntry[] = [
  {
    title: '应用库',
    description: '浏览和搜索全部鸿蒙应用',
    url: '/apps',
    icon: 'grid',
  },
  {
    title: '手表专区',
    description: '手表截图、版本与权限',
    url: '/watch-apps',
    icon: 'watch',
  },
  {
    title: '今日上新',
    description: '最新上架与版本更新',
    url: '/updates',
    icon: 'updates',
  },
  {
    title: '下载王',
    description: '每天新增下载冠军',
    url: '/rank/daily-kings',
    icon: 'daily',
  },
  {
    title: '邀测专区',
    description: '尝鲜测试与邀请码入口',
    url: '/invite-test',
    icon: 'invite',
  },
  {
    title: '精选专题',
    description: '按主题发现优质应用',
    url: '/topics',
    icon: 'topics',
  },
  {
    title: '排行榜单',
    description: '总榜、评分榜与口碑榜',
    url: '/rank/total',
    icon: 'rank',
  },
  {
    title: '关于我们',
    description: '项目介绍、技术栈与反馈',
    url: '/about',
    icon: 'about',
  },
];

const iconValues = new Set(QUICK_ENTRY_ICON_OPTIONS.map((item) => item.value));

const cloneDefaults = () => DEFAULT_QUICK_ENTRIES.map((item) => ({ ...item }));

const extractEntries = (raw: unknown): unknown[] | null => {
  let value = raw;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object' && Array.isArray((value as any).entries)) {
    return (value as any).entries;
  }
  return null;
};

export const normalizeQuickEntries = (
  raw: unknown,
  useDefaults = true
): QuickEntry[] => {
  const source = extractEntries(raw);
  if (!source) return useDefaults ? cloneDefaults() : [];

  const list: QuickEntry[] = [];
  for (const item of source) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const title = String(record.title || '').trim();
    const url = String(record.url || '').trim();
    if (!title && !url) continue;
    const icon = String(record.icon || 'link').trim();
    list.push({
      title,
      description: String(record.description || '').trim(),
      url,
      icon: iconValues.has(icon) ? icon : 'link',
    });
  }
  return list;
};
