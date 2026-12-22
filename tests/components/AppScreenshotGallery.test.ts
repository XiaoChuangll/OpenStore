import { afterEach, describe, expect, it } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import { nextTick } from 'vue';
import AppScreenshotGallery from '../../src/components/AppScreenshotGallery.vue';

const firstShot =
  'https://appimg-drcn.dbankcdn.com/application/screenshut1/phone/first.jpg';
const secondShot =
  'https://appimg-drcn.dbankcdn.com/application/screenshut2/phone/second.jpg';

let wrapper: VueWrapper<any> | null = null;

afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  document.body.innerHTML = '';
  document.documentElement.style.overflow = '';
});

describe('AppScreenshotGallery', () => {
  it('只保留有效截图并按分辨率生成占位比例', () => {
    wrapper = mount(AppScreenshotGallery, {
      props: {
        appName: '测试应用',
        source: {
          new_screen_shots: [
            { url: firstShot, resolution: '2560*1440', rotated: 0 },
            firstShot,
            { url: 'https://evil.example/screenshot.jpg', resolution: '1080*1920' },
            { url: secondShot, resolution: '1080*2400', rotated: 90 },
          ],
        },
      },
      global: { stubs: { 'el-icon': true } },
    });

    const thumbs = wrapper.findAll('.shot-thumb');
    expect(thumbs).toHaveLength(2);
    expect(thumbs[0].attributes('style')).toContain('aspect-ratio: 1.777');
    expect(thumbs[1].attributes('style')).toContain('aspect-ratio: 2.222');
    expect(wrapper.text()).toContain('共 2 张');
  });

  it('没有有效截图时整个截图区块不渲染', () => {
    wrapper = mount(AppScreenshotGallery, {
      props: {
        appName: '无截图应用',
        source: {
          new_screen_shots: [],
          screen_shots: ['https://evil.example/screenshot.jpg'],
        },
      },
      global: { stubs: { 'el-icon': true } },
    });

    expect(wrapper.find('.app-shot-section').exists()).toBe(false);
  });

  it('点击截图可打开大图并切换、关闭', async () => {
    wrapper = mount(AppScreenshotGallery, {
      props: {
        appName: '测试应用',
        source: { new_screen_shots: [{ url: firstShot }, { url: secondShot }] },
      },
      global: { stubs: { 'el-icon': true } },
    });

    await wrapper.findAll('.shot-thumb')[0].trigger('click');
    await nextTick();
    expect(document.body.querySelector('.shot-viewer')).not.toBeNull();
    expect(document.body.querySelector('.shot-counter')?.textContent).toContain('1 / 2');
    expect(document.documentElement.style.overflow).toBe('hidden');

    (document.body.querySelector('.shot-nav-next') as HTMLButtonElement).click();
    await nextTick();
    expect(document.body.querySelector('.shot-counter')?.textContent).toContain('2 / 2');

    (document.body.querySelector('.shot-close') as HTMLButtonElement).click();
    await nextTick();
    expect(document.body.querySelector('.shot-viewer')).toBeNull();
    expect(document.documentElement.style.overflow).toBe('');
  });
});
