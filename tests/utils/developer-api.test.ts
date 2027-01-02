import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/services/hm-api', () => ({
  hmApi: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

import { hmApi } from '../../src/services/hm-api';
import { getAppsByDeveloper } from '../../src/services/next-api';

describe('同开发者应用接口', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('按开发者名称精确查询并按下载量排序', async () => {
    vi.mocked(hmApi.post).mockResolvedValue({
      data: {
        data: [
          { app_id: '2', name: '同开发者应用', pkg_name: 'com.demo.two' },
        ],
        total_count: 18,
      },
    } as any);

    const result = await getAppsByDeveloper('示例开发者', 1, 9);

    expect(hmApi.post).toHaveBeenCalledWith(
      '/apps/query?page=1&page_size=9&sort=download_count&desc=true&detail=true',
      {
        and: [{ key: 'developer_name', value: '示例开发者', op: 'eq' }],
      }
    );
    expect(result.total).toBe(18);
    expect(result.data[0].name).toBe('同开发者应用');
  });

  it('开发者名称为空时不发请求', async () => {
    const result = await getAppsByDeveloper('  ');
    expect(hmApi.post).not.toHaveBeenCalled();
    expect(result).toEqual({ data: [], total: 0 });
  });
});
