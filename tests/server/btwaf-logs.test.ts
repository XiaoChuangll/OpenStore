import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  parseLogLine,
  resolveLogDir,
  resolveLogPath,
  listLogFiles,
  readLogTail,
} = require('../../server/lib/btwaf-logs.cjs');

const tempDirs: string[] = [];

const makeTempDir = async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'openstore-btwaf-'));
  tempDirs.push(dir);
  return dir;
};

const sampleLine = (index: number) =>
  JSON.stringify([
    `2026-10-13 01:00:${String(index % 60).padStart(2, '0')}`,
    `45.138.12.${index % 255}`,
    'GET',
    `/.env${index}`,
    'Mozilla/5.0 Test',
    'cc',
    '堡塔云端恶意IP',
    `GET /.env${index} HTTP/1.1\nhost: example.com`,
    '云端恶意IP',
  ]);

afterEach(async () => {
  while (tempDirs.length) {
    const dir = tempDirs.pop();
    if (dir) await fs.rm(dir, { recursive: true, force: true });
  }
});

describe('BTWAF 日志读取', () => {
  it('解析标准 JSON 数组日志并保留异常行原文', () => {
    const parsed = parseLogLine(sampleLine(1));
    expect(parsed).toMatchObject({
      parsed: true,
      ip: '45.138.12.1',
      method: 'GET',
      path: '/.env1',
      attackType: 'cc',
      label: '云端恶意IP',
    });
    expect(parsed.request).toContain('GET /.env1 HTTP/1.1');

    const raw = parseLogLine('plain text line');
    expect(raw).toMatchObject({ parsed: false, raw: 'plain text line' });
  });

  it('限制日志文件只能位于指定目录且后缀为 .log', () => {
    expect(resolveLogPath('betahub.tech_2026-10-13.log', '/tmp/logs')).toBeTruthy();
    expect(resolveLogPath('../secret.log', '/tmp/logs')).toBeNull();
    expect(resolveLogPath('secret.txt', '/tmp/logs')).toBeNull();
    expect(resolveLogPath('/etc/passwd.log', '/tmp/logs')).toBeNull();
  });

  it('线上目录不存在时回退到项目内 btwaf 目录', async () => {
    const root = await makeTempDir();
    const systemDir = path.join(root, 'www', 'btwaf');
    const projectDir = path.join(root, 'btwaf');
    await fs.mkdir(projectDir, { recursive: true });

    await expect(resolveLogDir(undefined, { systemDir, projectDir })).resolves.toBe(projectDir);

    await fs.mkdir(systemDir, { recursive: true });
    await expect(resolveLogDir(undefined, { systemDir, projectDir })).resolves.toBe(systemDir);
  });

  it('列出 .log 文件并按时间排序，读取末尾行', async () => {
    const dir = await makeTempDir();
    const oldFile = path.join(dir, 'betahub.tech_2026-10-12.log');
    const newFile = path.join(dir, 'betahub.tech_2026-10-13.log');
    const ignored = path.join(dir, 'notes.txt');

    await fs.writeFile(oldFile, sampleLine(1));
    await fs.writeFile(
      newFile,
      Array.from({ length: 120 }, (_, index) => sampleLine(index + 1)).join('\n')
    );
    await fs.writeFile(ignored, 'ignore');
    const oldTime = new Date(Date.now() - 60_000);
    await fs.utimes(oldFile, oldTime, oldTime);

    const listed = await listLogFiles(dir);
    expect(listed.available).toBe(true);
    expect(listed.files.map((file: any) => file.name)).toEqual([
      'betahub.tech_2026-10-13.log',
      'betahub.tech_2026-10-12.log',
    ]);

    const result = await readLogTail('betahub.tech_2026-10-13.log', {
      dir,
      tail: 50,
    });
    expect(result.entries).toHaveLength(50);
    expect(result.truncated).toBe(true);
    expect(result.entries[0].path).toBe('/.env71');
    expect(result.entries[49].path).toBe('/.env120');
  });

  it('目录不存在时返回不可用状态而不是抛错', async () => {
    const dir = path.join(await makeTempDir(), 'missing');
    const result = await listLogFiles(dir);
    expect(result.available).toBe(false);
    expect(result.files).toEqual([]);
  });
});
