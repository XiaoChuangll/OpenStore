import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/services/hm-api', () => ({
  hmApi: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

import { hmApi } from '../../src/services/hm-api';
import {
  collectWatchScreenshots,
  getWatchAppDetail,
  getWatchApps,
} from '../../src/services/next-api';

describe('手表应用专区接口封装', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('按 device code 7 查询支持手表的应用并标记手表专属', async () => {
    vi.mocked(hmApi.post).mockResolvedValue({
      success: true,
      data: {
        data: [
          {
            app_id: 'watch-1',
            name: '支付宝',
            pkg_name: 'com.example.watch',
            main_device_codes: ['7'],
          },
          {
            app_id: 'multi-1',
            name: '天气',
            pkg_name: 'com.example.weather',
            main_device_codes: ['0', '4', '7'],
          },
        ],
        total_count: 234,
      },
    } as any);

    const result = await getWatchApps({
      page: 2,
      pageSize: 12,
      sort: 'release_date',
      keyword: '天气',
    });

    expect(hmApi.post).toHaveBeenCalledWith(
      '/apps/query?page=2&page_size=12&sort=release_date&desc=true&detail=true',
      {
        and: [
          { key: 'main_device_codes', value: '7', op: 'array_contains' },
          {
            or: [
              { key: 'name', value: '%天气%', op: 'ilike' },
              { key: 'developer_name', value: '%天气%', op: 'ilike' },
              { key: 'pkg_name', value: '%天气%', op: 'ilike' },
            ],
          },
        ],
      }
    );
    expect(result.total).toBe(234);
    expect(result.data[0].watch_only).toBe(true);
    expect(result.data[1].watch_only).toBe(false);
    expect(result.data[1].main_device_codes).toEqual(['0', '4', '7']);
  });

  it('合并应用详情和 appinfo，并把手表截图补成 watch 路径', async () => {
    vi.mocked(hmApi.get).mockImplementation(async (path: string) => {
      if (path === '/miaomiao/wearable') {
        return {
          success: false,
          data: { error: 'app is filtered by appInfo' },
        } as any;
      }
      if (path.startsWith('/apps/app_id/')) {
        return {
          success: true,
          data: {
            full_info: {
              app_id: 'C-watch',
              name: '喜马拉雅',
              pkg_name: 'com.ximalaya.wearnext',
              icon_url: 'https://appimg-drcn.dbankcdn.com/application/icon144/watch/a.png',
              main_device_codes: ['7'],
              version: '1.0.0',
              description: '手表应用介绍',
              size_bytes: 4096,
              screen_shots: [
                'https://appimg-drcn.dbankcdn.com/application/screenshut1/abc.jpg',
                'https://appimg-drcn.dbankcdn.com/application/screenshut2/abc.jpg',
              ],
              new_screen_shots: [],
            },
          },
        } as any;
      }
      if (path === '/miaomiao/appinfo') {
        return {
          success: true,
          data: {
            app_id: 'C-watch',
            name: '喜马拉雅',
            version: '1.0.1',
            down_count: '1356583',
            new_features: '1. 修复问题\n2. 优化体验',
            permissions: [
              {
                label: '完全的网络访问权限',
                description: '允许应用访问网络。',
                group_desc: '其他权限',
                permission_str: 'ohos.permission.INTERNET',
              },
            ],
          },
        } as any;
      }
      return null;
    });

    const detail = await getWatchAppDetail('C-watch');

    expect(detail?.name).toBe('喜马拉雅');
    expect(detail?.version).toBe('1.0.0');
    expect(detail?.download_count).toBe(1356583);
    expect(detail?.new_features).toContain('修复问题');
    expect(detail?.permissions[0].label).toBe('完全的网络访问权限');
    expect(detail?.watch_screen_shots).toEqual([
      'https://appimg-drcn.dbankcdn.com/application/screenshut1/watch/abc.jpg',
      'https://appimg-drcn.dbankcdn.com/application/screenshut2/watch/abc.jpg',
    ]);
    expect(detail?.watch_only).toBe(true);
  });

  it('只保留合法手表 CDN 截图并去重', () => {
    const list = collectWatchScreenshots({
      watch_screen_shots: [
        'https://appimg-drcn.dbankcdn.com/application/screenshut1/watch/abc.jpg',
      ],
      screen_shots: [
        'https://appimg-drcn.dbankcdn.com/application/screenshut1/abc.jpg',
        'https://evil.example.com/application/screenshut1/abc.jpg',
      ],
    });

    expect(list).toEqual([
      'https://appimg-drcn.dbankcdn.com/application/screenshut1/watch/abc.jpg',
    ]);
  });
});
