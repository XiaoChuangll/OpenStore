import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import {
  DEFAULT_QUICK_ENTRIES,
  normalizeQuickEntries,
} from '../../src/utils/quick-entries';

const require = createRequire(import.meta.url);
const defaultSiteCards = require('../../server/lib/site-card-defaults.cjs');

describe('探索页快捷入口', () => {
  it('从卡片 style JSON 读取入口并清理无效数据', () => {
    const entries = normalizeQuickEntries(
      JSON.stringify({
        entries: [
          { title: '应用库', description: '全部应用', url: '/apps', icon: 'grid' },
          { title: '未知图标', url: '/watch-apps', icon: 'unknown' },
          { title: '', description: '', url: '', icon: 'link' },
          { title: '缺链接', url: '' },
        ],
      })
    );

    expect(entries).toEqual([
      { title: '应用库', description: '全部应用', url: '/apps', icon: 'grid' },
      { title: '未知图标', description: '', url: '/watch-apps', icon: 'link' },
      { title: '缺链接', description: '', url: '', icon: 'link' },
    ]);
  });

  it('没有配置时回退到默认入口，后台编辑模式可返回空列表', () => {
    expect(normalizeQuickEntries('{}')).toEqual(DEFAULT_QUICK_ENTRIES);
    expect(normalizeQuickEntries('{}', false)).toEqual([]);
  });

  it('默认站点卡片包含快捷入口卡片', () => {
    const card = defaultSiteCards.find(
      (item: any) => item.page === 'home' && item.key === 'quick_entries'
    );
    expect(card?.title).toBe('快捷入口');
    expect(card?.style?.entries?.length).toBe(DEFAULT_QUICK_ENTRIES.length);
    expect(
      defaultSiteCards.some(
        (item: any) => item.page === 'system' && item.key === 'quick_entries'
      )
    ).toBe(false);
  });
});
