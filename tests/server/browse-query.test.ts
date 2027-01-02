import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { isBrowseAppQuery } = require('../../server/lib/browse-query.cjs');

describe('应用查询类型判断', () => {
  it('同开发者精确查询属于浏览筛选', () => {
    expect(
      isBrowseAppQuery({
        and: [{ key: 'developer_name', value: '示例开发者', op: 'eq' }],
      })
    ).toBe(true);
  });

  it('关键词模糊查询仍属于搜索', () => {
    expect(
      isBrowseAppQuery({
        and: [{ key: 'developer_name', value: '%示例%', op: 'ilike' }],
      })
    ).toBe(false);
  });
});
