import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { DuckDBInstance } = require('@duckdb/node-api');
const { buildSiteStatsReport } = require('../../server/lib/site-stats.cjs');

const tempDirs: string[] = [];

const makeTempDir = async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'openstore-site-stats-'));
  tempDirs.push(dir);
  return dir;
};

const createSampleDatabase = async (dir: string) => {
  await fs.mkdir(path.join(dir, 'db'), { recursive: true });
  const dbPath = path.join(dir, 'db', 'bt_site_total.db');
  const instance = await DuckDBInstance.create(dbPath);
  const connection = await instance.connect();
  await connection.run(`
    CREATE TABLE website_event (
      created_at TIMESTAMPTZ,
      hostname VARCHAR,
      url_path VARCHAR,
      referrer_domain VARCHAR,
      event_type INTEGER,
      page_duration INTEGER,
      distinct_id VARCHAR,
      session_id UUID,
      ip VARCHAR,
      country VARCHAR,
      region VARCHAR,
      browser INTEGER,
      os INTEGER,
      device INTEGER,
      lcp DECIMAL(10, 1),
      inp DECIMAL(10, 1),
      ttfb DECIMAL(10, 1),
      cls DECIMAL(10, 4)
    )
  `);
  await connection.run(`
    INSERT INTO website_event VALUES
      ('2026-12-17 10:00:00+08', 'next.betahub.tech', 'https://next.betahub.tech/apps', NULL, 1, 12, 'u1', '00000000-0000-0000-0000-000000000001', '203.0.113.1', '中国', '广东', 24, 4, 2, NULL, NULL, NULL, NULL),
      ('2026-12-17 10:01:00+08', 'next.betahub.tech', 'https://next.betahub.tech/updates', 'next.betahub.tech', 1, 8, 'u1', '00000000-0000-0000-0000-000000000001', '203.0.113.1', '中国', '广东', 17, 4, 2, NULL, NULL, NULL, NULL),
      ('2026-12-17 10:02:00+08', 'next.betahub.tech', 'https://next.betahub.tech/updates', 'next.betahub.tech', 5, NULL, 'u1', '00000000-0000-0000-0000-000000000001', '203.0.113.1', '中国', '广东', 24, 4, 2, 250, 20, 50, 0.01),
      ('2026-12-17 09:00:00+08', 'open.betahub.tech', 'https://open.betahub.tech/updates', NULL, 1, 20, 'u2', '00000000-0000-0000-0000-000000000002', '203.0.113.2', '日本', NULL, 25, 2, 1, NULL, NULL, NULL, NULL)
  `);
  connection.closeSync();
  instance.closeSync();
  return dir;
};

afterEach(async () => {
  while (tempDirs.length) {
    const dir = tempDirs.pop();
    if (dir) await fs.rm(dir, { recursive: true, force: true });
  }
});

describe('网站统计报表', () => {
  it('聚合 PV、UV、会话、跳出率、来源和客户端环境', async () => {
    const dir = await createSampleDatabase(await makeTempDir());
    const now = new Date('2026-12-17T12:00:00+08:00');
    const report = await buildSiteStatsReport({ dir, range: '7d', now, refresh: true });

    expect(report.available).toBe(true);
    expect(report.sourceMode).toBe('live');
    expect(report.pv).toBe(3);
    expect(report.uv).toBe(2);
    expect(report.ipCount).toBe(2);
    expect(report.sessions).toBe(2);
    expect(report.bounceRate).toBe(50);
    expect(report.avgDuration).toBe(13.3);
    expect(report.hosts.map((item: any) => item.name)).toEqual([
      'next.betahub.tech',
      'open.betahub.tech',
    ]);
    expect(report.topPages[0]).toMatchObject({ name: '/updates', count: 2 });
    expect(report.topProvinces[0]).toEqual({ name: '广东', count: 2 });
    expect(report.topBrowsers).toEqual(
      expect.arrayContaining([
        { name: 'Chrome', count: 1 },
        { name: 'Huawei Browser', count: 1 },
        { name: 'Safari', count: 1 },
      ])
    );
    expect(report.topOs).toEqual(
      expect.arrayContaining([
        { name: 'Android', count: 2 },
        { name: 'macOS', count: 1 },
      ])
    );
    expect(report.devices).toEqual(
      expect.arrayContaining([
        { name: '移动端', count: 2 },
        { name: '桌面端', count: 1 },
      ])
    );
    expect(report.performance).toMatchObject({
      lcp: 250,
      inp: 20,
      ttfb: 50,
      cls: 0.01,
    });
    expect(report.trendGranularity).toBe('day');
    expect(report.trend.at(-1)).toEqual({ date: '2026-12-17', pv: 3, uv: 2 });

    const todayReport = await buildSiteStatsReport({
      dir,
      range: 'today',
      now,
      refresh: true,
    });
    expect(todayReport.trendGranularity).toBe('hour');
    expect(todayReport.trend).toHaveLength(13);
    expect(todayReport.trend.find((item: any) => item.date === '09:00')).toEqual({
      date: '09:00',
      pv: 1,
      uv: 1,
    });
    expect(todayReport.trend.find((item: any) => item.date === '10:00')).toEqual({
      date: '10:00',
      pv: 2,
      uv: 1,
    });
  });

  it('支持按站点过滤，并可通过快照方式读取', async () => {
    const dir = await createSampleDatabase(await makeTempDir());
    const now = new Date('2026-12-17T12:00:00+08:00');
    const filtered = await buildSiteStatsReport({
      dir,
      range: '7d',
      host: 'next.betahub.tech',
      now,
      refresh: true,
    });
    expect(filtered.pv).toBe(2);
    expect(filtered.uv).toBe(1);
    expect(filtered.bounceRate).toBe(0);

    const snapshot = await buildSiteStatsReport({
      dir,
      range: '7d',
      now,
      refresh: true,
      forceSnapshot: true,
    });
    expect(snapshot.available).toBe(true);
    expect(snapshot.sourceMode).toBe('snapshot');
    expect(snapshot.pv).toBe(3);
  });

  it('数据目录不存在时返回不可用状态', async () => {
    const dir = path.join(await makeTempDir(), 'missing');
    const report = await buildSiteStatsReport({ dir, range: '7d' });
    expect(report.available).toBe(false);
    expect(report.pv).toBe(0);
  });
});
