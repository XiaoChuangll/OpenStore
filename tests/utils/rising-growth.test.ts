import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/services/hm-api', () => ({
  hmApi: {
    get: vi.fn(),
  },
}));

import { hmApi } from '../../src/services/hm-api';
import {
  getNewAppDownloadGrowth,
  getSegmentDownloadGrowth,
  type TrackGrowthItem,
} from '../../src/services/next-api';

const item: TrackGrowthItem = {
  rank_type: 'segment',
  kind_id: 10000000,
  kind_name: '工具',
  segment_name: '工具',
  app_count: 8324,
  downloads_increase: 1354323,
  avg_increase_per_app: 162.7,
  growing_apps: 7534,
  growing_app_pct: 90.51,
  no_baseline_apps: 9,
  max_single_app_increase: 16369,
};

describe('新星榜接口封装', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('新应用下载增速会转换查询参数并解析 data/total', async () => {
    vi.mocked(hmApi.get).mockResolvedValue({ success: true, data: [item], total: 158, limit: 20 });

    const result = await getNewAppDownloadGrowth({
      days: 30,
      limit: 20,
      minApps: 10,
      minDownloads: 1000,
      maxDownloads: 100000,
      level: 'category',
    });

    expect(hmApi.get).toHaveBeenCalledWith('/rankings/new_app_download_growth', {
      days: 30,
      limit: 20,
      min_apps: 10,
      min_downloads: 1000,
      max_downloads: 100000,
      level: 'category',
    });
    expect(result.items).toEqual([item]);
    expect(result.total).toBe(158);
  });

  it('细分赛道增速使用独立的 min_apps / days 参数', async () => {
    vi.mocked(hmApi.get).mockResolvedValue({ success: true, data: [item], total: 179, limit: 10 });

    const result = await getSegmentDownloadGrowth({ days: 7, limit: 10, minApps: 20 });

    expect(hmApi.get).toHaveBeenCalledWith('/rankings/segment_download_growth', {
      days: 7,
      limit: 10,
      min_apps: 20,
    });
    expect(result.items).toHaveLength(1);
    expect(result.total).toBe(179);
  });
});
