import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { buildBtwafReport } = require('../../server/lib/btwaf-report.cjs');

const tempDirs: string[] = [];

const makeTempDir = async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'openstore-btwaf-report-'));
  tempDirs.push(dir);
  return dir;
};

const logLine = (time: string, ip: string, method: string, target: string, host: string, ua: string, type: string) =>
  JSON.stringify([
    time,
    ip,
    method,
    target,
    ua,
    'cc',
    `命中规则 ${type}`,
    `${method} ${target} HTTP/1.1\nhost: ${host}\nuser-agent: ${ua}\n\n`,
    type,
  ]);

afterEach(async () => {
  while (tempDirs.length) {
    const dir = tempDirs.pop();
    if (dir) await fs.rm(dir, { recursive: true, force: true });
  }
});

describe('BTWAF 报表统计', () => {
  it('按时间范围聚合拦截趋势、来源、路径和客户端', async () => {
    const dir = await makeTempDir();
    await fs.writeFile(
      path.join(dir, 'betahub.tech_2026-12-17.log'),
      [
        logLine('2026-12-17 08:00:00', '203.0.113.1', 'GET', '/.env', 'betahub.tech', 'curl/8.0', '信息泄漏'),
        logLine('2026-12-17 09:00:00', '203.0.113.1', 'POST', '/xmlrpc.php', 'next.betahub.tech', 'python-requests/2.0', 'CMS专属规则'),
      ].join('\n')
    );
    await fs.writeFile(
      path.join(dir, 'betahub.tech_2026-12-01.log'),
      logLine('2026-12-01 08:00:00', '203.0.113.2', 'GET', '/old', 'betahub.tech', 'curl/8.0', '旧记录')
    );

    const now = new Date('2026-12-17T12:00:00+08:00');
    const report = await buildBtwafReport({ dir, range: '7d', now, refresh: true });

    expect(report.available).toBe(true);
    expect(report.scannedFiles).toBe(1);
    expect(report.totalEntries).toBe(2);
    expect(report.uniqueIps).toBe(1);
    expect(report.uniquePaths).toBe(2);
    expect(report.typeCount).toBe(2);
    expect(report.topIps[0]).toMatchObject({ ip: '203.0.113.1', count: 2 });
    expect(report.topPaths.map((item: any) => item.name)).toContain('/.env');
    expect(report.topHosts.map((item: any) => item.name)).toEqual(
      expect.arrayContaining(['betahub.tech', 'next.betahub.tech'])
    );
    expect(report.methodDistribution).toEqual(
      expect.arrayContaining([
        { name: 'GET', count: 1 },
        { name: 'POST', count: 1 },
      ])
    );
    expect(report.topClients.map((item: any) => item.name)).toEqual(
      expect.arrayContaining(['curl', expect.stringMatching(/Python/i)])
    );
    expect(report.trend.at(-1)).toEqual({
      date: '2026-12-17',
      count: 2,
      uniqueIps: 1,
    });

    const allReport = await buildBtwafReport({ dir, range: 'all', now, refresh: true });
    expect(allReport.scannedFiles).toBe(2);
    expect(allReport.totalEntries).toBe(3);
  });

  it('日志目录不存在时返回不可用报表', async () => {
    const dir = path.join(await makeTempDir(), 'missing');
    const report = await buildBtwafReport({ dir, range: '7d' });
    expect(report.available).toBe(false);
    expect(report.totalEntries).toBe(0);
    expect(report.trend).toEqual([]);
  });
});
