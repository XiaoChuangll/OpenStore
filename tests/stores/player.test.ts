import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

vi.mock('element-plus', () => ({
  ElMessage: {
    error: vi.fn(),
    warning: vi.fn(),
    success: vi.fn(),
  },
}));

vi.mock('../../src/services/api', () => ({
  proxyRequest: vi.fn().mockResolvedValue({ data: {} }),
}));

import { usePlayerStore, type Track } from '../../src/stores/player';

const track: Track = {
  id: 123456,
  name: '幸福大G',
  ar: [{ id: 1, name: 'DJ苏瑞Mix' }],
  al: { id: 2, name: '播客节目', picUrl: '' },
  dt: 240000,
};

describe('播放队列数据清洗', () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('播客分页的空项不会进入播放队列', async () => {
    const store = usePlayerStore();
    await store.playTrack(track, [track, null as unknown as Track, undefined as unknown as Track]);

    expect(store.playlist).toEqual([track]);
    expect(store.currentTrack).toEqual(track);
    expect(store.currentIndex).toBe(0);
  });

  it('旧的损坏缓存会在恢复时自动过滤空项并重算当前下标', async () => {
    localStorage.setItem(
      'player_queue',
      JSON.stringify({
        trackId: track.id,
        index: 2,
        playlist: [null, track, null],
        playMode: 'normal',
        personalFm: [],
      })
    );
    const store = usePlayerStore();

    const restored = await store.restoreTrackById(track.id);

    expect(restored?.id).toBe(track.id);
    expect(store.playlist).toEqual([track]);
    expect(store.currentIndex).toBe(0);
  });
});
