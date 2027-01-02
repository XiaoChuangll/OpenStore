import { beforeEach, describe, expect, it, vi } from 'vitest';

const loadStatus = async () => import('../../src/services/upstream-status');

describe('自动上游维护状态', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('超时与代理繁忙不会触发维护', async () => {
    const status = await loadStatus();
    status.noteUpstreamFailure(504, 'upstream_timeout');
    status.noteUpstreamFailure(503, 'proxy_busy');
    status.noteUpstreamFailure(504, 'upstream_timeout');
    expect(status.isUpstreamMaintenance.value).toBe(false);
  });

  it('连续三次真实 5xx 才进入自动维护', async () => {
    const status = await loadStatus();
    status.noteUpstreamFailure(500);
    status.noteUpstreamFailure(502);
    expect(status.isUpstreamMaintenance.value).toBe(false);

    status.noteUpstreamFailure(503);
    expect(status.isUpstreamMaintenance.value).toBe(true);
  });

  it('成功请求会重置失败计数并恢复状态', async () => {
    const status = await loadStatus();
    status.noteUpstreamFailure(500);
    status.noteUpstreamFailure(500);
    status.noteUpstreamSuccess();
    status.noteUpstreamFailure(500);
    status.noteUpstreamFailure(500);
    expect(status.isUpstreamMaintenance.value).toBe(false);

    status.noteUpstreamFailure(500);
    expect(status.isUpstreamMaintenance.value).toBe(true);
    status.noteUpstreamSuccess();
    expect(status.isUpstreamMaintenance.value).toBe(false);
  });

  it('4xx 不算上游维护', async () => {
    const status = await loadStatus();
    status.noteUpstreamFailure(400);
    status.noteUpstreamFailure(404);
    status.noteUpstreamFailure(429);
    expect(status.isUpstreamMaintenance.value).toBe(false);
  });
});
