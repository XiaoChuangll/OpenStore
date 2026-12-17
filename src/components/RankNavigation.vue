<template>
  <div class="rank-navigation">
    <div ref="tabsRef" class="rank-tabs" role="tablist">
      <button
        v-for="(tabItem, index) in TABS"
        :key="tabItem.path"
        :ref="(el) => setTabEl(el, index)"
        type="button"
        role="tab"
        class="rank-tab"
        :class="{ 'is-active': tabItem.path === activePath }"
        :aria-selected="tabItem.path === activePath"
        @click="handleChange(tabItem.path)"
      >
        {{ tabItem.label }}
      </button>
      <span
        class="rank-tab-bar"
        :class="{ 'is-ready': barReady }"
        :style="{ width: barWidth + 'px', transform: `translateX(${barLeft}px)` }"
      ></span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRouter, useRoute } from 'vue-router';

const TABS = [
  // 与路由标题保持一致
  { label: '总榜', path: '/rank/total' },
  { label: '飙升榜', path: '/rank/growth' },
  { label: '新星榜', path: '/rank/rising' },
  { label: '下载量', path: '/rank/history' },
  { label: '每日下载王', path: '/rank/daily-kings' },
  { label: '第三方', path: '/rank/non-huawei' },
  { label: '评分榜', path: '/rank/rating' },
  { label: '口碑榜', path: '/rank/reputation' }
] as const;

const router = useRouter();
const route = useRoute();
const activePath = computed(() => route.path);

/* ---------- 会滑动的下划线 ---------- */
const tabsRef = ref<HTMLElement | null>(null);
const tabEls: Array<HTMLElement | null> = [];
const setTabEl = (el: unknown, index: number) => {
  tabEls[index] = (el as HTMLElement) || null;
};
const barLeft = ref(0);
const barWidth = ref(0);
const barReady = ref(false);

const updateBar = () => {
  const wrap = tabsRef.value;
  const index = TABS.findIndex((tabItem) => tabItem.path === activePath.value);
  const el = tabEls[index];
  if (!wrap || !el) return;
  const ratio = window.innerWidth <= 768 ? 0.84 : 0.7;
  const width = Math.round(el.offsetWidth * ratio);
  barWidth.value = width;
  barLeft.value = Math.round(el.offsetLeft + (el.offsetWidth - width) / 2);

  // 将当前页签滚入可视区域。
  if (window.innerWidth <= 768) {
    const edge = 12;
    if (el.offsetLeft < wrap.scrollLeft + edge) {
      wrap.scrollLeft = Math.max(0, el.offsetLeft - edge);
    } else if (el.offsetLeft + el.offsetWidth > wrap.scrollLeft + wrap.clientWidth - edge) {
      wrap.scrollLeft = el.offsetLeft + el.offsetWidth - wrap.clientWidth + edge;
    }
  }
};

watch(activePath, async () => {
  await nextTick();
  updateBar();
});

const handleResize = () => updateBar();

const handleChange = (target: string) => {
  if (!target || target === route.path) return;
  // 保留用户进入榜单前的返回栈。
  router.replace(target);
};

// 预加载榜单页面。
onMounted(() => {
  updateBar();
  window.addEventListener('resize', handleResize);
  requestAnimationFrame(() => requestAnimationFrame(() => { barReady.value = true; }));

  const preload = [
    () => import('../views/TotalRankView.vue'),
    () => import('../views/GrowthRankView.vue'),
    () => import('../views/NewStarRankView.vue'),
    () => import('../views/HistoryRankView.vue'),
    () => import('../views/DailyKingsView.vue'),
    () => import('../views/NonHuaweiRankView.vue'),
    () => import('../views/RatingRankView.vue'),
    () => import('../views/ReputationRankView.vue')
  ];
  window.setTimeout(() => {
    preload.forEach((load) => { void load().catch(() => {}); });
  }, 400);
});

onUnmounted(() => {
  window.removeEventListener('resize', handleResize);
});
</script>

<style scoped>
.rank-navigation {
  border-bottom: 1px solid var(--el-border-color-light);
}

/* 四等分的页签条：外层那条底边 + 激活项下面一小段主色下划线 */
.rank-tabs {
  position: relative;
  display: flex;
  align-items: stretch;
  gap: 4px;
}

.rank-tab {
  flex: 1 1 0;
  min-width: 0;
  padding: 0 12px 10px;
  border: 0;
  background: transparent;
  color: var(--el-text-color-regular);
  font-size: 14px;
  line-height: 20px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
  position: relative;
  transition: color 0.2s ease;
}

.rank-tab:hover {
  color: var(--el-color-primary);
}

.rank-tab.is-active {
  color: var(--el-color-primary);
  font-weight: 600;
}

.rank-tab-bar {
  position: absolute;
  left: 0;
  bottom: -1px;
  height: 2px;
  border-radius: 2px;
  background-color: var(--el-color-primary);
  pointer-events: none;
  will-change: transform, width;
}

.rank-tab-bar.is-ready {
  transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), width 0.28s cubic-bezier(0.22, 1, 0.36, 1);
}

/* 中宽屏允许页签换行 */
@media (max-width: 1024px) {
  .rank-tab {
    white-space: normal;
    text-overflow: clip;
    overflow: visible;
  }
}

@media (max-width: 768px) {
  .rank-tabs {
    gap: 10px;
    padding: 0 10px;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scrollbar-width: none;
  }

  .rank-tab {
    /* 窄屏单行横向滚动 */
    flex: 1 0 auto;
    min-width: 56px;
    padding: 0 10px 8px;
    font-size: 12px;
    line-height: 18px;
    white-space: nowrap;
    text-overflow: clip;
    overflow: visible;
  }
}
</style>
