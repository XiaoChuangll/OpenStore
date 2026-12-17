import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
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

import SidebarCardDeck from '../../src/components/SidebarCardDeck.vue';
import { usePlayerStore, type Track } from '../../src/stores/player';

const track: Track = {
  id: 123456,
  name: '不想休息专属',
  ar: [{ id: 1, name: 'DJ阿智' }],
  dt: 240000,
};

const mountDeck = () =>
  mount(SidebarCardDeck, {
    global: {
      stubs: {
        SidebarSystemStatus: { template: '<div class="status-stub">系统状态</div>' },
        SidebarMiniPlayer: { template: '<div class="mini-stub">播放器</div>' },
      },
    },
  });

describe('侧栏卡片轮播', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    setActivePinia(createPinia());
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('没有当前歌曲时始终显示系统状态', async () => {
    const wrapper = mountDeck();

    let layers = wrapper.findAll('.rail-card-layer');
    expect(layers).toHaveLength(2);
    expect(layers[0].classes()).toContain('is-active');
    expect(layers[1].classes()).not.toContain('is-active');
    expect(wrapper.find('.mini-stub').exists()).toBe(false);

    vi.advanceTimersByTime(15000);
    await nextTick();
    layers = wrapper.findAll('.rail-card-layer');
    expect(layers[0].classes()).toContain('is-active');
    expect(layers[1].classes()).not.toContain('is-active');
    wrapper.unmount();
  });

  it('有当前歌曲时每 5 秒在播放器卡和系统状态之间切换', async () => {
    const store = usePlayerStore();
    store.currentTrack = track;
    const wrapper = mountDeck();

    let layers = wrapper.findAll('.rail-card-layer');
    expect(layers).toHaveLength(2);
    expect(layers[0].classes()).not.toContain('is-active');
    expect(layers[1].classes()).toContain('is-active');

    vi.advanceTimersByTime(5000);
    await nextTick();
    layers = wrapper.findAll('.rail-card-layer');
    expect(layers[0].classes()).toContain('is-active');
    expect(layers[1].classes()).not.toContain('is-active');

    vi.advanceTimersByTime(5000);
    await nextTick();
    layers = wrapper.findAll('.rail-card-layer');
    expect(layers[0].classes()).not.toContain('is-active');
    expect(layers[1].classes()).toContain('is-active');
    wrapper.unmount();
  });

  it('鼠标停在卡片上时暂停轮播，移开后继续', async () => {
    const store = usePlayerStore();
    store.currentTrack = track;
    const wrapper = mountDeck();
    const deck = wrapper.find('.rail-card-deck');

    await deck.trigger('mouseenter');
    vi.advanceTimersByTime(8000);
    await nextTick();
    expect(wrapper.findAll('.rail-card-layer')[1].classes()).toContain('is-active');

    await deck.trigger('mouseleave');
    vi.advanceTimersByTime(5000);
    await nextTick();
    expect(wrapper.findAll('.rail-card-layer')[0].classes()).toContain('is-active');
    wrapper.unmount();
  });
});
