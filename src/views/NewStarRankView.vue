<template>
  <div class="new-star-rank-view">
    <div class="content">
      <section class="rising-hero">
        <div class="hero-copy">
          <span class="hero-eyebrow">
            <el-icon :size="14"><Opportunity /></el-icon>
            新星观察
          </span>
          <h1>发现正在起跑的应用赛道</h1>
          <p>从早期应用的下载增速找潜力方向，再看哪些细分赛道整体在上涨。</p>
        </div>

        <div class="hero-highlights">
          <div class="highlight">
            <span>领先新星赛道</span>
            <strong :title="topNewName">{{ topNewName }}</strong>
          </div>
          <div class="highlight">
            <span>领先细分赛道</span>
            <strong :title="topSegmentName">{{ topSegmentName }}</strong>
          </div>
          <div class="highlight">
            <span>本轮上榜赛道</span>
            <strong>{{ newTotal || '—' }} <small>个</small></strong>
          </div>
        </div>

        <div class="hero-filters">
          <div class="filter-group">
            <span class="filter-label">统计窗口</span>
            <el-radio-group v-model="days" size="small" @change="fetchAll">
              <el-radio-button :label="7">7 天</el-radio-button>
              <el-radio-button :label="14">14 天</el-radio-button>
              <el-radio-button :label="30">30 天</el-radio-button>
            </el-radio-group>
          </div>

          <div class="filter-group">
            <span class="filter-label">最少应用</span>
            <el-select
              v-model="minApps"
              size="small"
              :style="{ width: selectWidthOf(MIN_APPS_LABELS) }"
              @change="fetchAll"
            >
              <el-option v-for="count in MIN_APPS_OPTIONS" :key="count" :label="`${count} 个`" :value="count" />
            </el-select>
          </div>

          <div class="filter-group">
            <span class="filter-label">展示数量</span>
            <el-select
              v-model="limit"
              size="small"
              :style="{ width: selectWidthOf(LIMIT_LABELS) }"
              @change="fetchAll"
            >
              <el-option v-for="count in LIMIT_OPTIONS" :key="count" :label="`Top ${count}`" :value="count" />
            </el-select>
          </div>

          <div class="filter-group">
            <span class="filter-label">统计粒度</span>
            <el-radio-group v-model="level" size="small" @change="fetchNewStars">
              <el-radio-button label="segment">细分赛道</el-radio-button>
              <el-radio-button label="category">大分类</el-radio-button>
            </el-radio-group>
          </div>

          <div class="filter-group">
            <span class="filter-label">下载量区间</span>
            <el-select
              v-model="rangeValue"
              size="small"
              :style="{ width: selectWidthOf(RANGE_LABELS) }"
              @change="fetchNewStars"
            >
              <el-option v-for="item in DOWNLOAD_RANGES" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </div>
        </div>
      </section>

      <el-card class="chart-card" shadow="hover">
        <template #header>
          <div class="card-header">
            <div class="header-left">
              <span class="card-title">新星榜</span>
              <MaintenanceTag />
              <span class="card-hint">{{ newTotal }} 个早期赛道 · 当前下载量 {{ currentRange.label }}</span>
            </div>
            <span class="card-note">当前展示 {{ newStarRows.length }} 个赛道</span>
          </div>
        </template>

        <RankBarList
          :rows="newStarRows"
          :loading="newStarLoading"
          tone="success"
          @select="openTrack"
        />
      </el-card>

      <el-card class="chart-card" shadow="hover">
        <template #header>
          <div class="card-header">
            <div class="header-left">
              <span class="card-title">细分赛道增速</span>
              <MaintenanceTag />
              <span class="card-hint">{{ segmentTotal }} 个细分赛道 · 按近 {{ days }} 天下载增量排序</span>
            </div>
            <span class="card-note">不限制应用当前下载量，观察整个赛道的增长热度</span>
          </div>
        </template>

        <RankBarList
          :rows="segmentRows"
          :loading="segmentLoading"
          tone="primary"
          @select="openTrack"
        />
      </el-card>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onActivated, onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { Connection, Opportunity } from '@element-plus/icons-vue';
import MaintenanceTag from '../components/MaintenanceTag.vue';
import RankBarList, { type RankBarRow } from '../components/RankBarList.vue';
import { useLayoutStore } from '../stores/layout';
import { goBackOrHome } from '../utils/route-scroll';
import { CATEGORY_ICON_MAP } from '../utils/category-icons';
import { selectWidthOf } from '../utils/select-width';
import {
  getNewAppDownloadGrowth,
  getSegmentDownloadGrowth,
  type TrackGrowthItem,
} from '../services/next-api';

defineOptions({ name: 'NewStarRankView' });

const DOWNLOAD_RANGES = [
  { value: 'early', label: '1千–10万（早期）', min: 1000, max: 100000 },
  { value: 'cold', label: '1千–1万（冷启动）', min: 1000, max: 10000 },
  { value: 'grow', label: '1万–10万（成长期）', min: 10000, max: 100000 },
  { value: 'scale', label: '10万–100万（放量期）', min: 100000, max: 1000000 },
] as const;
const RANGE_LABELS = DOWNLOAD_RANGES.map((item) => item.label);
const MIN_APPS_OPTIONS = [5, 10, 20, 50];
const MIN_APPS_LABELS = MIN_APPS_OPTIONS.map((count) => `${count} 个`);
const LIMIT_OPTIONS = [10, 20, 30, 50];
const LIMIT_LABELS = LIMIT_OPTIONS.map((count) => `Top ${count}`);

const router = useRouter();
const layoutStore = useLayoutStore();
const goHome = () => goBackOrHome(router);

const days = ref(7);
const minApps = ref(10);
const limit = ref(20);
const level = ref<'segment' | 'category'>('segment');
const rangeValue = ref<(typeof DOWNLOAD_RANGES)[number]['value']>('early');

const newStarLoading = ref(false);
const segmentLoading = ref(false);
const newStarItems = ref<TrackGrowthItem[]>([]);
const segmentItems = ref<TrackGrowthItem[]>([]);
const newTotal = ref(0);
const segmentTotal = ref(0);

const currentRange = computed(
  () => DOWNLOAD_RANGES.find((item) => item.value === rangeValue.value) || DOWNLOAD_RANGES[0]
);

const trackName = (item: TrackGrowthItem, mode: 'segment' | 'category' = level.value) => {
  const kind = String(item.kind_name || '').trim() || '未分类';
  const segment = String(item.segment_name || '').trim();
  if (mode === 'category' || !segment || segment === kind) return kind;
  return `${segment} · ${kind}`;
};

const topNewName = computed(() =>
  newStarItems.value[0]
    ? trackName(newStarItems.value[0], level.value)
    : newStarLoading.value ? '加载中…' : '—'
);
const topSegmentName = computed(() =>
  segmentItems.value[0]
    ? trackName(segmentItems.value[0], 'segment')
    : segmentLoading.value ? '加载中…' : '—'
);

const formatCompact = (value: number) => {
  const n = Number(value) || 0;
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  if (abs >= 1e8) return `${sign}${(abs / 1e8).toFixed(2)}亿`;
  if (abs >= 1e4) return `${sign}${(abs / 1e4).toFixed(1)}万`;
  return `${sign}${abs.toLocaleString('zh-CN')}`;
};

const formatIncrease = (value: number) => {
  const n = Number(value) || 0;
  return `${n >= 0 ? '+' : ''}${formatCompact(n)}`;
};

const trackSub = (item: TrackGrowthItem, early: boolean) => {
  const appCount = Number(item.app_count) || 0;
  const pct = Math.round(Number(item.growing_app_pct) || 0);
  return `${appCount.toLocaleString('zh-CN')} 个${early ? '早期应用' : '应用'} · 人均 ${formatIncrease(
    Number(item.avg_increase_per_app) || 0
  )} · ${pct}% 在涨`;
};

const toRow = (item: TrackGrowthItem, mode: 'segment' | 'category', early: boolean): RankBarRow => ({
  key: `${item.kind_id ?? item.kind_name}:${item.segment_name ?? ''}`,
  name: trackName(item, mode),
  iconComponent: CATEGORY_ICON_MAP[item.kind_name] || Connection,
  value: Number(item.downloads_increase) || 0,
  valueText: formatIncrease(Number(item.downloads_increase) || 0),
  sub: trackSub(item, early),
  // 复用 app_id 字段存跳转用的大分类名，点击后进入 /apps?category=...
  app_id: item.kind_name,
});

const newStarRows = computed<RankBarRow[]>(() =>
  newStarItems.value.map((item) => toRow(item, level.value, true))
);

const segmentRows = computed<RankBarRow[]>(() =>
  segmentItems.value.map((item) => toRow(item, 'segment', false))
);

let newStarRequestId = 0;
let segmentRequestId = 0;

const fetchNewStars = async () => {
  const requestId = ++newStarRequestId;
  newStarLoading.value = true;
  try {
    const result = await getNewAppDownloadGrowth({
      days: days.value,
      limit: limit.value,
      minApps: minApps.value,
      minDownloads: currentRange.value.min,
      maxDownloads: currentRange.value.max,
      level: level.value,
    });
    if (requestId !== newStarRequestId) return;
    newStarItems.value = result.items;
    newTotal.value = result.total || result.items.length;
  } catch (error) {
    if (requestId !== newStarRequestId) return;
    console.error('Failed to fetch new app growth:', error);
    newStarItems.value = [];
    newTotal.value = 0;
    ElMessage.error('新星榜加载失败');
  } finally {
    if (requestId === newStarRequestId) newStarLoading.value = false;
  }
};

const fetchSegments = async () => {
  const requestId = ++segmentRequestId;
  segmentLoading.value = true;
  try {
    const result = await getSegmentDownloadGrowth({
      days: days.value,
      limit: limit.value,
      minApps: minApps.value,
    });
    if (requestId !== segmentRequestId) return;
    segmentItems.value = result.items;
    segmentTotal.value = result.total || result.items.length;
  } catch (error) {
    if (requestId !== segmentRequestId) return;
    console.error('Failed to fetch segment growth:', error);
    segmentItems.value = [];
    segmentTotal.value = 0;
  } finally {
    if (requestId === segmentRequestId) segmentLoading.value = false;
  }
};

const fetchAll = async () => {
  await Promise.all([fetchNewStars(), fetchSegments()]);
};

const openTrack = (row: { app_id?: string }) => {
  if (!row?.app_id) return;
  router.push({ path: '/apps', query: { category: row.app_id } });
};

onMounted(() => {
  layoutStore.setPageInfo('新星榜', true, goHome);
  void fetchAll();
});

onActivated(() => {
  layoutStore.setPageInfo('新星榜', true, goHome);
});

onUnmounted(() => layoutStore.reset());
</script>

<style scoped>
.new-star-rank-view {
  max-width: 1200px;
  margin: 0 auto;
  padding: 20px;
}

.content {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.content > :deep(.chart-card) {
  margin-bottom: 0;
}

.rising-hero {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
  gap: 20px;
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

.hero-copy {
  min-width: 0;
}

.hero-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--el-color-success);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
}

.hero-copy h1 {
  margin: 8px 0 6px;
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--el-text-color-primary);
}

.hero-copy p {
  margin: 0;
  max-width: 560px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.hero-highlights {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  align-self: stretch;
}

.highlight {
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

.highlight span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 10.5px;
  color: var(--el-text-color-secondary);
}

.highlight strong {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 14px;
  font-weight: 650;
  color: var(--el-text-color-primary);
}

.highlight strong small {
  font-size: 10.5px;
  font-weight: 500;
  color: var(--el-text-color-secondary);
}

.hero-filters {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 16px;
  padding-top: 16px;
  border-top: 1px dashed var(--el-border-color-light);
}

.filter-group {
  display: flex;
  align-items: center;
  gap: 8px;
}

.filter-label {
  white-space: nowrap;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}

.header-left {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  min-width: 0;
}

.card-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.card-hint,
.card-note {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.controls {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

@media (max-width: 900px) {
  .rising-hero {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 768px) {
  .new-star-rank-view {
    padding: 14px;
  }

  .content {
    gap: 14px;
  }

  .rising-hero {
    gap: 14px;
    padding: 16px;
    border-radius: 16px;
  }

  .hero-copy h1 {
    font-size: 19px;
  }

  .hero-highlights {
    gap: 6px;
  }

  .highlight {
    padding: 9px;
  }

  .highlight strong {
    font-size: 12.5px;
  }

  .hero-filters {
    align-items: flex-start;
    gap: 10px 14px;
  }

  .card-header {
    align-items: flex-start;
  }

  .controls {
    width: 100%;
  }

  .card-note {
    width: 100%;
  }
}
</style>
