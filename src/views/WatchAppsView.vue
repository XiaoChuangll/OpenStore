<template>
  <div class="watch-apps-view">
    <div class="content">
      <section class="watch-hero">
        <div class="watch-hero-top">
          <div class="watch-hero-copy">
            <span class="watch-eyebrow">
              <el-icon :size="14"><Watch /></el-icon>
              穿戴设备
            </span>
            <h1>手表应用专区</h1>
            <p>集中浏览鸿蒙手表应用，查看手表专属截图、版本更新与权限声明。</p>
          </div>

          <div class="watch-highlights">
            <div class="watch-highlight">
              <span>支持手表</span>
              <strong>{{ loading && !total ? '加载中…' : `${total} 款应用` }}</strong>
            </div>
            <div class="watch-highlight">
              <span>当前页手表专属</span>
              <strong>{{ loading && !apps.length ? '加载中…' : `${exclusiveOnPage} 款` }}</strong>
            </div>
            <div class="watch-highlight">
              <span>当前第一</span>
              <strong :title="leadingApp?.name">
                {{ loading && !apps.length ? '加载中…' : leadingApp?.name || '—' }}
              </strong>
            </div>
          </div>
        </div>

        <div class="watch-toolbar">
          <div class="watch-sort">
            <span class="toolbar-label">排序</span>
            <div class="sort-options" role="group" aria-label="排序方式">
              <button
                v-for="item in SORT_OPTIONS"
                :key="item.value"
                type="button"
                class="sort-chip"
                :class="{ 'is-active': sortKey === item.value }"
                :aria-pressed="sortKey === item.value"
                @click="sortKey = item.value"
              >
                {{ item.label }}
              </button>
            </div>
          </div>

          <div class="watch-search-wrap">
            <span class="toolbar-label">搜索</span>
            <el-input
              v-model="keyword"
              class="watch-search"
              placeholder="应用名 / 开发者 / 包名"
              clearable
              :prefix-icon="Search"
              @keyup.enter="handleSearchNow"
            />
          </div>
        </div>
      </section>

      <el-card class="watch-panel" shadow="never">
        <template #header>
          <div class="panel-header">
            <div class="panel-heading">
              <span class="panel-title">手表应用</span>
              <span class="panel-count">共 {{ total }} 个</span>
              <MaintenanceTag />
            </div>
            <span class="panel-note">{{ sortNote }}</span>
          </div>
        </template>

        <div v-if="loading && !apps.length" class="watch-grid" aria-hidden="true">
          <div v-for="i in pageSize" :key="`watch-skeleton-${i}`" class="watch-card skeleton-card">
            <div class="card-head">
              <span class="skeleton-icon"></span>
              <div class="skeleton-copy">
                <span></span>
                <span></span>
              </div>
            </div>
            <div class="skeleton-foot"></div>
          </div>
        </div>

        <div v-else-if="apps.length" class="watch-grid" v-loading="loading">
          <button
            v-for="app in apps"
            :key="app.app_id"
            type="button"
            class="watch-card"
            @click="openDetail(app)"
          >
            <div class="card-head">
              <el-image
                :src="app.icon_url"
                :alt="`${app.name} 图标`"
                class="app-icon"
                fit="cover"
                lazy
              >
                <template #error>
                  <div class="icon-fallback">{{ initialOf(app.name) }}</div>
                </template>
              </el-image>

              <div class="card-copy">
                <div class="name-line">
                  <span class="app-name" :title="app.name">{{ app.name }}</span>
                  <span
                    class="mode-badge"
                    :class="{ 'is-exclusive': app.watch_only }"
                  >
                    {{ app.watch_only ? '手表专属' : '兼容手表' }}
                  </span>
                </div>
                <span class="developer" :title="app.developer_name">
                  {{ app.developer_name || '未知开发者' }}
                </span>
              </div>

              <el-icon class="card-arrow" :size="16"><ArrowRight /></el-icon>
            </div>

            <div class="card-foot">
              <span class="category-chip">{{ app.kind_name || '应用' }}</span>
              <span v-if="app.version" class="metric">v{{ app.version }}</span>
              <span class="metric">
                <el-icon><Download /></el-icon>
                {{ formatCount(app.download_count) }}
              </span>
              <span v-if="ratingText(app)" class="rating">★ {{ ratingText(app) }}</span>
            </div>
          </button>
        </div>

        <el-empty
          v-else
          :description="keyword.trim() ? '没有找到匹配的手表应用' : '暂时没有支持手表的应用'"
        >
          <el-button v-if="keyword.trim()" @click="clearKeyword">清除搜索</el-button>
        </el-empty>

        <nav v-if="total > pageSize" class="pager">
          <el-pagination
            v-model:current-page="currentPage"
            :page-size="pageSize"
            :total="total"
            :pager-count="5"
            layout="prev, pager, next"
            :small="isMobile"
            @current-change="fetchApps"
          />
        </nav>
      </el-card>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onActivated, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowRight, Download, Search, Watch } from '@element-plus/icons-vue';
import MaintenanceTag from '../components/MaintenanceTag.vue';
import { getWatchApps, type WatchAppItem, type WatchAppSort } from '../services/next-api';
import { useLayoutStore } from '../stores/layout';

defineOptions({ name: 'WatchAppsView' });

const PAGE_SIZE = 12;
const SEARCH_DEBOUNCE_MS = 350;
const SORT_OPTIONS: Array<{ label: string; value: WatchAppSort }> = [
  { label: '下载', value: 'download_count' },
  { label: '最近', value: 'release_date' },
  { label: '评分', value: 'average_rating' },
  { label: '上新', value: 'listed_at' },
];
const SORT_NOTES: Record<WatchAppSort, string> = {
  download_count: '按累计下载量排序',
  release_date: '按版本更新时间排序',
  average_rating: '按应用评分排序',
  listed_at: '按上架时间排序',
};

const router = useRouter();
const layoutStore = useLayoutStore();

const apps = ref<WatchAppItem[]>([]);
const total = ref(0);
const currentPage = ref(1);
const pageSize = ref(PAGE_SIZE);
const sortKey = ref<WatchAppSort>('download_count');
const keyword = ref('');
const loading = ref(true);
const isMobile = ref(window.innerWidth <= 768);

const leadingApp = computed(() => apps.value[0] || null);
const exclusiveOnPage = computed(() => apps.value.filter((app) => app.watch_only).length);
const sortNote = computed(() => SORT_NOTES[sortKey.value]);

const formatCount = (value: WatchAppItem['download_count']) => {
  const num = Number(String(value ?? '').replace(/,/g, ''));
  if (!Number.isFinite(num) || num <= 0) return '暂无下载';
  if (num >= 1e8) return `${(num / 1e8).toFixed(1).replace(/\.0$/, '')}亿`;
  if (num >= 1e4) return `${(num / 1e4).toFixed(1).replace(/\.0$/, '')}万`;
  return num.toLocaleString('zh-CN');
};

const ratingText = (app: WatchAppItem) => {
  const value = Number(app.average_rating);
  return Number.isFinite(value) && value > 0 ? value.toFixed(1) : '';
};

const initialOf = (name: string) => String(name || '?').trim().charAt(0) || '?';

let requestId = 0;
const fetchApps = async () => {
  const id = ++requestId;
  loading.value = true;
  try {
    const result = await getWatchApps({
      page: currentPage.value,
      pageSize: pageSize.value,
      sort: sortKey.value,
      keyword: keyword.value,
    });
    if (id !== requestId) return;
    apps.value = result.data;
    total.value = result.total;
  } catch (error) {
    if (id !== requestId) return;
    console.error('Failed to fetch watch apps:', error);
    apps.value = [];
    total.value = 0;
  } finally {
    if (id === requestId) loading.value = false;
  }
};

let searchTimer: number | null = null;
let skipNextKeywordWatch = false;
const handleSearchNow = () => {
  if (searchTimer) {
    window.clearTimeout(searchTimer);
    searchTimer = null;
  }
  currentPage.value = 1;
  void fetchApps();
};

const clearKeyword = () => {
  if (keyword.value) skipNextKeywordWatch = true;
  keyword.value = '';
  handleSearchNow();
};

const openDetail = (app: WatchAppItem) => {
  router.push({ name: 'watch-app-detail', params: { id: app.app_id } });
};

watch(sortKey, () => {
  currentPage.value = 1;
  void fetchApps();
});

watch(keyword, () => {
  if (skipNextKeywordWatch) {
    skipNextKeywordWatch = false;
    return;
  }
  if (searchTimer) window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(() => {
    searchTimer = null;
    currentPage.value = 1;
    void fetchApps();
  }, SEARCH_DEBOUNCE_MS);
});

const handleResize = () => {
  isMobile.value = window.innerWidth <= 768;
};

const applyPageInfo = () => {
  layoutStore.setPageInfo('手表应用', false);
};

onMounted(() => {
  applyPageInfo();
  window.addEventListener('resize', handleResize, { passive: true });
  void fetchApps();
});

onActivated(applyPageInfo);

onUnmounted(() => {
  if (searchTimer) window.clearTimeout(searchTimer);
  window.removeEventListener('resize', handleResize);
});
</script>

<style scoped>
.watch-apps-view {
  max-width: 1200px;
  margin: 0 auto;
  padding: 20px;
}

.content {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.watch-hero {
  display: flex;
  flex-direction: column;
  gap: 18px;
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  padding: 22px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 18px;
  background:
    radial-gradient(
      circle at 0% 0%,
      color-mix(in srgb, var(--el-color-success) 13%, transparent),
      transparent 42%
    ),
    radial-gradient(
      circle at 100% 0%,
      color-mix(in srgb, var(--el-color-primary) 11%, transparent),
      transparent 46%
    ),
    var(--el-bg-color);
  box-shadow: var(--el-box-shadow-light);
}

.watch-hero-top {
  display: grid;
  grid-template-columns: minmax(240px, 1fr) minmax(280px, 1.05fr);
  align-items: stretch;
  gap: 20px;
  min-width: 0;
}

.watch-hero-copy {
  min-width: 0;
  overflow: hidden;
}

.watch-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--el-color-success);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
}

.watch-hero-copy h1 {
  margin: 6px 0 4px;
  color: var(--el-text-color-primary);
  font-size: 22px;
  line-height: 1.3;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.watch-hero-copy p {
  margin: 0;
  max-width: 560px;
  display: -webkit-box;
  overflow: hidden;
  color: var(--el-text-color-secondary);
  font-size: 13px;
  line-height: 1.6;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.watch-highlights {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  min-width: 0;
}

.watch-highlight {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 6px;
  min-width: 0;
  padding: 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  background: color-mix(in srgb, var(--el-fill-color-lighter) 88%, transparent);
}

.watch-highlight span,
.watch-highlight strong {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.watch-highlight span {
  color: var(--el-text-color-secondary);
  font-size: 10.5px;
}

.watch-highlight strong {
  color: var(--el-text-color-primary);
  font-size: 14px;
  font-weight: 650;
}

.watch-toolbar {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(220px, 280px);
  align-items: center;
  gap: 16px;
  min-width: 0;
  padding-top: 16px;
  border-top: 1px dashed var(--el-border-color-light);
}

.watch-sort,
.watch-search-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.toolbar-label {
  flex: 0 0 auto;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  white-space: nowrap;
}

.sort-options {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding: 1px;
  overflow-x: auto;
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.sort-options::-webkit-scrollbar {
  display: none;
}

.sort-chip {
  flex: 0 0 auto;
  height: 28px;
  padding: 0 12px;
  border: 1px solid var(--el-border-color);
  border-radius: 9px;
  background: var(--el-fill-color-lighter);
  color: var(--el-text-color-regular);
  font: inherit;
  font-size: 12px;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  transition:
    color 0.16s ease,
    border-color 0.16s ease,
    background-color 0.16s ease;
}

.sort-chip.is-active {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary);
  color: var(--el-color-white, #fff);
}

.sort-chip:focus-visible {
  outline: 2px solid var(--el-color-primary-light-5);
  outline-offset: 2px;
}

.watch-search-wrap {
  justify-content: flex-end;
}

.watch-panel {
  margin-bottom: 0;
}

.watch-panel :deep(.el-card__body) {
  padding: 18px;
}

.panel-header,
.panel-heading {
  display: flex;
  align-items: center;
}

.panel-header {
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.panel-heading {
  gap: 10px;
  min-width: 0;
}

.panel-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.panel-count,
.panel-note {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.watch-search {
  flex: 1 1 auto;
  width: auto;
  min-width: 0;
  max-width: 100%;
}

.watch-search :deep(.el-input__wrapper) {
  height: 28px;
  min-height: 28px;
  padding: 0 10px;
  box-sizing: border-box;
  border-radius: 9px;
  background: var(--el-fill-color-lighter);
  box-shadow: 0 0 0 1px var(--el-border-color) inset;
  transition: box-shadow 0.16s ease;
}

.watch-search :deep(.el-input__wrapper:hover) {
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--el-color-primary) 42%, var(--el-border-color)) inset;
}

.watch-search :deep(.el-input__wrapper.is-focus) {
  box-shadow: 0 0 0 1px var(--el-color-primary) inset;
}

.watch-search :deep(.el-input__inner) {
  font-size: 12px;
}

.watch-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.watch-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  padding: 14px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 14px;
  background: var(--el-bg-color);
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.18s ease, background-color 0.18s ease;
}

.watch-card:focus-visible {
  outline: 2px solid var(--el-color-primary-light-5);
  outline-offset: 2px;
}

.card-head {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.app-icon {
  width: 52px;
  height: 52px;
  flex: 0 0 auto;
  overflow: hidden;
  border: 1px solid var(--el-border-color-extra-light);
  border-radius: 13px;
  background: var(--el-fill-color-light);
}

.icon-fallback {
  display: grid;
  width: 100%;
  height: 100%;
  place-items: center;
  color: var(--el-text-color-secondary);
  font-size: 18px;
  font-weight: 700;
}

.card-copy {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.name-line {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.app-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-primary);
  font-size: 14.5px;
  font-weight: 600;
}

.mode-badge {
  flex: 0 0 auto;
  padding: 2px 7px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 999px;
  background: var(--el-fill-color-lighter);
  color: var(--el-text-color-secondary);
  font-size: 10px;
  line-height: 1.2;
}

.mode-badge.is-exclusive {
  border-color: color-mix(in srgb, var(--el-color-primary) 25%, var(--el-border-color));
  background: color-mix(in srgb, var(--el-color-primary) 9%, transparent);
  color: var(--el-color-primary);
}

.developer {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.card-arrow {
  flex: 0 0 auto;
  color: var(--el-text-color-placeholder);
  transition: color 0.18s ease, transform 0.18s ease;
}

.card-foot {
  display: flex;
  align-items: center;
  gap: 8px 12px;
  min-width: 0;
  padding-top: 11px;
  border-top: 1px solid var(--el-border-color-extra-light);
  color: var(--el-text-color-secondary);
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
}

.category-chip {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--el-fill-color-light);
  color: var(--el-text-color-regular);
}

.metric {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex: 0 0 auto;
  white-space: nowrap;
}

.rating {
  flex: 0 0 auto;
  margin-left: auto;
  color: var(--el-color-warning);
  font-weight: 600;
}

.pager {
  display: flex;
  justify-content: center;
  margin-top: 18px;
  overflow-x: auto;
  padding-top: 2px;
}

.skeleton-card {
  pointer-events: none;
}

.skeleton-icon,
.skeleton-copy span,
.skeleton-foot {
  display: block;
  border-radius: 8px;
  background: var(--el-fill-color);
  animation: watch-pulse 1.4s ease-in-out infinite;
}

.skeleton-icon {
  width: 52px;
  height: 52px;
  flex: 0 0 auto;
  border-radius: 13px;
}

.skeleton-copy {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 8px;
}

.skeleton-copy span:first-child {
  width: 46%;
  height: 14px;
}

.skeleton-copy span:last-child {
  width: 68%;
  height: 11px;
}

.skeleton-foot {
  width: 72%;
  height: 12px;
}

@keyframes watch-pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.45;
  }
}

@media (max-width: 768px) {
  .watch-apps-view {
    padding: 14px;
  }

  .content {
    gap: 14px;
  }

  .watch-panel :deep(.el-card__body) {
    padding: 12px;
  }

  .watch-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
  }

  .watch-card {
    padding: 12px;
    border-radius: 13px;
  }

  .app-icon {
    width: 48px;
    height: 48px;
    border-radius: 12px;
  }

  .rating {
    margin-left: auto;
  }

  .panel-note {
    width: 100%;
  }
}

@media (max-width: 640px) {
  .watch-hero {
    gap: 14px;
    padding: 16px;
    border-radius: 16px;
  }

  .watch-hero-top {
    grid-template-columns: minmax(0, 1fr);
    gap: 14px;
  }

  .watch-hero-copy h1 {
    font-size: 19px;
  }

  .watch-highlights {
    gap: 6px;
  }

  .watch-highlight {
    gap: 4px;
    padding: 9px;
  }

  .watch-highlight strong {
    font-size: 12.5px;
  }

  .watch-toolbar {
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
    padding-top: 14px;
  }

  .watch-sort,
  .watch-search-wrap {
    width: 100%;
  }
}

@media (hover: hover) and (pointer: fine) {
  .sort-chip:not(.is-active):hover {
    border-color: color-mix(in srgb, var(--el-color-primary) 42%, var(--el-border-color));
    color: var(--el-color-primary);
  }

  .watch-card:hover {
    border-color: var(--el-border-color);
    background: var(--el-fill-color-extra-light);
  }

  .watch-card:hover .card-arrow {
    color: var(--el-color-primary);
    transform: translateX(2px);
  }
}

@media (hover: none) {
  .watch-card:active {
    border-color: var(--el-border-color);
    background: var(--el-fill-color-light);
  }
}
</style>
