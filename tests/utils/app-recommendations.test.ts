import { describe, expect, it } from 'vitest';
import { selectRecommendedApps } from '../../src/utils/app-recommendations';

describe('应用详情页推荐列表', () => {
  it('排除当前应用并去重', () => {
    const result = selectRecommendedApps(
      [
        { app_id: '1', pkg_name: 'com.current', name: '当前应用' },
        { app_id: '2', pkg_name: 'com.a', name: '应用 A' },
        { app_id: '3', pkg_name: 'com.a', name: '应用 A 重复项' },
        { app_id: '4', pkg_name: 'com.b', name: '应用 B' }
      ],
      { app_id: '1', pkg_name: 'com.current' }
    );

    expect(result.map((item) => item.name)).toEqual(['应用 A', '应用 B']);
  });

  it('最多返回指定数量', () => {
    const list = Array.from({ length: 12 }, (_, index) => ({
      app_id: String(index),
      pkg_name: `com.demo.${index}`,
      name: `应用 ${index}`
    }));
    const result = selectRecommendedApps(list, { app_id: '0', pkg_name: 'com.demo.0' }, 8);
    expect(result).toHaveLength(8);
    expect(result[0].app_id).toBe('1');
    expect(result.at(-1)?.app_id).toBe('8');
  });

  it('兼容 info 包裹的数据', () => {
    const result = selectRecommendedApps(
      [{ info: { app_id: '2', pkg_name: 'com.info', name: '信息应用' } }],
      { app_id: '1', pkg_name: 'com.current' }
    );
    expect(result[0].name).toBe('信息应用');
  });
});
