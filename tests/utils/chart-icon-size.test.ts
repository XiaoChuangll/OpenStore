import { describe, expect, it } from 'vitest';
import {
  getChartIconOffset,
  getChartIconSize,
  getVisibleCategoryCount
} from '../../src/utils/chart-icon-size';

describe('图表应用图标自适应尺寸', () => {
  it('可见分类越多，图标越小', () => {
    const base = { chartWidth: 450, totalCount: 50 };
    const ten = getChartIconSize({ ...base, visibleCount: 10 });
    const twenty = getChartIconSize({ ...base, visibleCount: 20 });
    const thirty = getChartIconSize({ ...base, visibleCount: 30 });

    expect(ten).toBe(30);
    expect(twenty).toBeLessThan(ten);
    expect(thirty).toBeLessThan(twenty);
    expect(thirty).toBeGreaterThanOrEqual(6);
  });

  it('窄容器会主动缩小图标', () => {
    const narrow = getChartIconSize({ chartWidth: 300, totalCount: 10, visibleCount: 10 });
    const wide = getChartIconSize({ chartWidth: 800, totalCount: 10, visibleCount: 10 });
    expect(narrow).toBeLessThan(wide);
  });

  it('从 dataZoom 的索引或百分比计算可见分类数', () => {
    expect(getVisibleCategoryCount({ startValue: 0, endValue: 9 }, 30)).toBe(10);
    expect(getVisibleCategoryCount({ startValue: 5, endValue: 14 }, 30)).toBe(10);
    expect(getVisibleCategoryCount({ start: 0, end: 50 }, 30)).toBe(15);
    expect(getVisibleCategoryCount(null, 30)).toBe(30);
  });

  it('图标越小时垂直偏移同步收紧', () => {
    expect(getChartIconOffset(30)).toEqual([0, -19]);
    expect(getChartIconOffset(12)).toEqual([0, -10]);
  });
});
