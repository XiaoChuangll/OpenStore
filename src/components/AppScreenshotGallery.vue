<template>
  <section v-if="screenshots.length" class="app-shot-section">
    <div class="shot-head">
      <div>
        <h2>{{ title }}</h2>
        <p>共 {{ screenshots.length }} 张，点击可放大查看</p>
      </div>
    </div>

    <div class="shot-strip">
      <button
        v-for="(shot, index) in screenshots"
        :key="shot.url"
        type="button"
        class="shot-thumb"
        :style="thumbStyle(shot)"
        :aria-label="`查看第 ${index + 1} 张截图`"
        @click="openViewer(index)"
      >
        <img
          :src="shotSrc(shot.url)"
          :alt="`${appName || '应用'} 截图 ${index + 1}`"
          loading="lazy"
          decoding="async"
          referrerpolicy="no-referrer"
          @error="handleShotError(shot.url)"
        />
      </button>
    </div>

    <Teleport to="body">
      <div v-if="viewerOpen && viewerUrl" class="shot-viewer" @click.self="closeViewer">
        <img
          class="shot-viewer-img"
          :src="shotSrc(viewerUrl)"
          :alt="`${appName || '应用'} 截图`"
          referrerpolicy="no-referrer"
          @error="handleShotError(viewerUrl)"
        />

        <button
          v-if="screenshots.length > 1"
          type="button"
          class="shot-nav shot-nav-prev"
          aria-label="上一张"
          @click.stop="stepViewer(-1)"
        >
          <el-icon><ArrowLeft /></el-icon>
        </button>
        <button
          v-if="screenshots.length > 1"
          type="button"
          class="shot-nav shot-nav-next"
          aria-label="下一张"
          @click.stop="stepViewer(1)"
        >
          <el-icon><ArrowRight /></el-icon>
        </button>
        <button type="button" class="shot-close" aria-label="关闭" @click.stop="closeViewer">
          <el-icon><Close /></el-icon>
        </button>

        <div class="shot-counter">{{ viewerIndex + 1 }} / {{ screenshots.length }}</div>
      </div>
    </Teleport>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { ArrowLeft, ArrowRight, Close } from '@element-plus/icons-vue';
import {
  isDirectScreenshotUrl,
  resolveScreenshotSrc,
  useScreenshotProxyFallback,
} from '../utils/screenshot-source';

defineOptions({ name: 'AppScreenshotGallery' });

type Screenshot = {
  url: string;
  resolution?: string;
  rotated?: number;
};

const props = withDefaults(
  defineProps<{
    source?: Record<string, any> | any[] | null;
    appName?: string;
    title?: string;
  }>(),
  {
    source: null,
    appName: '',
    title: '应用截图',
  }
);

const screenshots = ref<Screenshot[]>([]);
const proxiedScreenshots = ref(new Set<string>());
const viewerOpen = ref(false);
const viewerIndex = ref(0);
let previousOverflow = '';

const viewerUrl = computed(() => screenshots.value[viewerIndex.value]?.url || '');
const shotSrc = (url: string) => resolveScreenshotSrc(url, proxiedScreenshots.value);

const collectScreenshots = (source: Record<string, any> | any[] | null): Screenshot[] => {
  if (!source) return [];
  if (Array.isArray(source)) return normalizeScreenshots(source);

  const pools = [source.new_screen_shots, source.screen_shots, source.screenshots];
  for (const pool of pools) {
    if (!Array.isArray(pool) || !pool.length) continue;
    const list = normalizeScreenshots(pool);
    if (list.length) return list;
  }
  return [];
};

const normalizeScreenshots = (raw: unknown[]): Screenshot[] => {
  const seen = new Set<string>();
  const list: Screenshot[] = [];

  for (const item of raw as any[]) {
    const record = typeof item === 'object' && item ? (item as Record<string, any>) : null;
    const url = typeof item === 'string' ? item : record?.url;
    if (typeof url !== 'string') continue;
    const trimmed = url.trim();
    if (!isDirectScreenshotUrl(trimmed) || seen.has(trimmed)) continue;
    seen.add(trimmed);
    list.push({
      url: trimmed,
      resolution: record
        ? String(record.resolution || record.resolution_str || '')
        : undefined,
      rotated: record ? Number(record.rotated || 0) : undefined,
    });
  }

  return list;
};

const dropShot = (url: string) => {
  const next = screenshots.value.filter((shot) => shot.url !== url);
  screenshots.value = next;
  if (viewerIndex.value >= next.length) viewerIndex.value = 0;
  if (!next.length) closeViewer();
};

const handleShotError = (url: string) => {
  if (useScreenshotProxyFallback(url, proxiedScreenshots.value)) return;
  dropShot(url);
};

const thumbStyle = (shot: Screenshot) => {
  const match = /^(\d+)\s*[*x×]\s*(\d+)$/.exec(shot.resolution || '');
  let ratio = 9 / 16;
  if (match) {
    let width = Number(match[1]);
    let height = Number(match[2]);
    if (shot.rotated === 90 || shot.rotated === 270) [width, height] = [height, width];
    if (width > 0 && height > 0) ratio = width / height;
  }
  return { aspectRatio: String(ratio) };
};

const openViewer = (index: number) => {
  viewerIndex.value = index;
  viewerOpen.value = true;
};

const closeViewer = () => {
  viewerOpen.value = false;
};

const stepViewer = (delta: number) => {
  const total = screenshots.value.length;
  if (total < 2) return;
  viewerIndex.value = (viewerIndex.value + delta + total) % total;
};

const onViewerKey = (event: KeyboardEvent) => {
  if (event.key === 'Escape') closeViewer();
  else if (event.key === 'ArrowRight') stepViewer(1);
  else if (event.key === 'ArrowLeft') stepViewer(-1);
};

const stopViewerListeners = () => {
  window.removeEventListener('keydown', onViewerKey);
  document.documentElement.style.overflow = previousOverflow;
};

watch(viewerOpen, (open) => {
  if (open) {
    previousOverflow = document.documentElement.style.overflow;
    window.addEventListener('keydown', onViewerKey);
    document.documentElement.style.overflow = 'hidden';
  } else {
    stopViewerListeners();
  }
});

watch(
  () => props.source,
  (source) => {
    closeViewer();
    proxiedScreenshots.value = new Set<string>();
    screenshots.value = collectScreenshots(source);
    viewerIndex.value = 0;
  },
  { immediate: true }
);

onBeforeUnmount(() => {
  stopViewerListeners();
});
</script>

<style scoped>
.app-shot-section {
  min-width: 0;
  padding: 18px 20px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 16px;
  background: var(--el-bg-color);
}

.shot-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.shot-head h2 {
  margin: 0;
  color: var(--el-text-color-primary);
  font-size: 16px;
  font-weight: 650;
  line-height: 1.35;
}

.shot-head p {
  margin: 3px 0 0;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.shot-strip {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  overflow-x: auto;
  padding: 2px 2px 8px;
  scroll-snap-type: x proximity;
  overscroll-behavior-inline: contain;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: thin;
  scrollbar-color: var(--el-border-color) transparent;
}

.shot-strip::-webkit-scrollbar {
  height: 6px;
}

.shot-strip::-webkit-scrollbar-thumb {
  border-radius: 3px;
  background: var(--el-border-color);
}

.shot-thumb {
  flex: 0 0 auto;
  height: 220px;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 11px;
  background: var(--el-fill-color-light);
  cursor: zoom-in;
  scroll-snap-align: start;
  transition: border-color 0.18s ease, transform 0.18s ease, box-shadow 0.18s ease;
}

.shot-thumb:hover {
  border-color: var(--el-color-primary);
  box-shadow: var(--el-box-shadow-light);
  transform: translateY(-2px);
}

.shot-thumb:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 2px;
}

.shot-thumb img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.shot-viewer {
  position: fixed;
  inset: 0;
  z-index: 3000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 40px 72px;
  background: rgba(0, 0, 0, 0.9);
  animation: shot-fade 0.18s ease-out;
}

.shot-viewer-img {
  max-width: 100%;
  max-height: 100%;
  border-radius: 12px;
  background: #000;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
  object-fit: contain;
}

.shot-nav,
.shot-close {
  position: absolute;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.14);
  color: #fff;
  font-size: 18px;
  cursor: pointer;
  transition: background-color 0.18s ease;
}

.shot-nav:hover,
.shot-close:hover {
  background: rgba(255, 255, 255, 0.28);
}

.shot-nav-prev {
  top: 50%;
  left: 16px;
  transform: translateY(-50%);
}

.shot-nav-next {
  top: 50%;
  right: 16px;
  transform: translateY(-50%);
}

.shot-close {
  top: 16px;
  right: 16px;
}

.shot-counter {
  position: absolute;
  bottom: 16px;
  left: 50%;
  padding: 4px 12px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.14);
  color: #fff;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  transform: translateX(-50%);
}

@keyframes shot-fade {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@media (max-width: 768px) {
  .app-shot-section {
    padding: 15px 14px;
    border-radius: 14px;
  }

  .shot-strip {
    gap: 10px;
  }

  .shot-thumb {
    height: 178px;
  }

  .shot-viewer {
    padding: 54px 12px 64px;
  }

  .shot-nav,
  .shot-close {
    width: 40px;
    height: 40px;
  }

  .shot-nav-prev {
    left: 8px;
  }

  .shot-nav-next {
    right: 8px;
  }
}
</style>
