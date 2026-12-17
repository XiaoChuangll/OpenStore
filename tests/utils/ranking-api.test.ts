import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/services/hm-api', () => ({
  hmApi: {
    get: vi.fn(),
  },
}));

import { hmApi } from '../../src/services/hm-api';
import {
  getDailyDownloadKings,
  getRatingRankingData,
  getReputationRankingData,
} from '../../src/services/next-api';

describe('评分榜 / 口碑榜接口封装', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('评分榜返回 data 列表与 total', async () => {
    vi.mocked(hmApi.get).mockResolvedValue({
      success: true,
      data: [{ app_id: 'app-1', name: '示例应用', average_rating: '5.0', total_star_rating_count: 1000 }],
      total: 94092,
    });

    const result = await getRatingRankingData({ limit: 100, page: 2 });

    expect(hmApi.get).toHaveBeenCalledWith('/rankings/ratings', { limit: 100, page: 2 });
    expect(result.items).toHaveLength(1);
    expect(result.total).toBe(94092);
  });

  it('口碑榜转换筛选参数并保留分类选项', async () => {
    vi.mocked(hmApi.get).mockResolvedValue({
      success: true,
      data: {
        items: [{ app_id: 'app-1', name: '示例应用', weighted_score: 4.97, sample_count: 4932 }],
        categories: [{ kind_name: '工具', tag_name: '效率' }],
      },
    });

    const result = await getReputationRankingData({
      days: 30,
      minSamples: 100,
      sort: 'raw',
      kindName: '工具',
      tagName: '效率',
    });

    expect(hmApi.get).toHaveBeenCalledWith('/rankings/reputation', {
      days: 30,
      min_samples: 100,
      sort: 'raw',
      kind_name: '工具',
      tag_name: '效率',
    });
    expect(result.items).toHaveLength(1);
    expect(result.categories).toEqual([{ kind_name: '工具', tag_name: '效率' }]);
  });

  it('每日下载王排除官方候选并按非华为应用日新增计算', async () => {
    vi.mocked(hmApi.get).mockImplementation(async (path: string) => {
      if (path === '/rankings/max_download') {
        return {
          success: true,
          data: [
            { app_id: 'official', app_name: '系统应用', pkg_name: 'com.huawei.demo', download_count: 999, report_date: '2026-12-16' },
            { app_id: 'official', app_name: '系统应用', pkg_name: 'com.huawei.demo', download_count: 999, report_date: '2026-12-17' },
          ],
        } as any;
      }
      if (path === '/apps/list/1') {
        return {
          success: true,
          data: {
            data: [
              { app_id: 'app-1', name: '旧应用', pkg_name: 'com.old', icon_url: 'old.webp', download_count: 100 },
              { app_id: 'app-2', name: '新应用', pkg_name: 'com.new', icon_url: 'new.webp', download_count: 200 },
            ],
          },
        } as any;
      }
      if (path.endsWith('com.old')) {
        return { data: [
          { created_at: '2026-12-15T01:00:00+08:00', download_count: 100 },
          { created_at: '2026-12-16T01:00:00+08:00', download_count: 110 },
          { created_at: '2026-12-17T01:00:00+08:00', download_count: 130 },
        ] } as any;
      }
      if (path.endsWith('com.new')) {
        return { data: [
          { created_at: '2026-12-15T01:00:00+08:00', download_count: 200 },
          { created_at: '2026-12-16T01:00:00+08:00', download_count: 230 },
          { created_at: '2026-12-17T01:00:00+08:00', download_count: 231 },
        ] } as any;
      }
      return { data: [] } as any;
    });

    const result = await getDailyDownloadKings();

    expect(hmApi.get).toHaveBeenCalledWith('/rankings/max_download');
    expect(hmApi.get).toHaveBeenCalledWith('/apps/list/1', {
      page_size: 20,
      sort: 'download_count',
      desc: true,
      exclude_huawei: true,
      detail: true,
    });
    expect(result.map((item) => [item.report_date, item.app_name, item.daily_increment])).toEqual([
      ['2026-12-16', '新应用', 30],
      ['2026-12-17', '旧应用', 20],
    ]);
  });
});
