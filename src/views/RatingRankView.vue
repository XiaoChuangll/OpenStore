<template>
  <div class="rank-view">
    <div class="content">
      <RankHero
        :icon="Star"
        eyebrow="评分观察"
        title="看看哪些应用真正叫好又叫座"
        description="按用户评分从高到低排列，同时用评价人数和下载量辅助判断口碑的可信度。"
      >
        <template #highlights>
          <div class="highlight">
            <span>榜首应用</span>
            <strong :title="topItem?.name">{{ loading ? '加载中…' : topItem?.name || '—' }}</strong>
          </div>
          <div class="highlight">
            <span>榜首评分</span>
            <strong>{{ loading ? '加载中…' : topItem ? `${ratingOf(topItem).toFixed(1)} 星` : '—' }}</strong>
          </div>
          <div class="highlight">
            <span>收录应用</span>
            <strong>{{ total ? total.toLocaleString('zh-CN') : '—' }} <small>个</small></strong>
          </div>
        </template>

        <div class="filter-group">
          <span class="filter-label">展示数量</span>
          <el-select
            v-model="limit"
            size="small"
            :style="{ width: selectWidthOf(LIMIT_LABELS) }"
            @change="fetchData"
          >
            <el-option v-for="count in LIMIT_OPTIONS" :key="count" :label="`Top ${count}`" :value="count" />
          </el-select>
        </div>

        <div class="filter-group">
          <span class="filter-label">评价门槛</span>
          <el-select
            v-model="minReviews"
            size="small"
            :style="{ width: selectWidthOf(MIN_REVIEW_LABELS) }"
            @change="fetchData"
          >
            <el-option v-for="item in MIN_REVIEW_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </div>
      </RankHero>

      <el-card class="chart-card" shadow="hover">
        <template #header>
          <div class="card-header">
            <div class="header-left">
              <span class="card-title">评分榜</span>
              <MaintenanceTag />
              <span class="card-hint">按星级评分排序 · 条形长度反映评价人数</span>
            </div>
            <span class="card-note">当前展示 {{ rows.length }} 个应用</span>
          </div>
        </template>

        <RankBarList :rows="rows" :loading="loading" tone="warning" @select="openApp" />
      </el-card>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onActivated, onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { Star } from '@element-plus/icons-vue';
import RankHero from '../components/RankHero.vue';
import MaintenanceTag from '../components/MaintenanceTag.vue';
import RankBarList, { type RankBarRow } from '../components/RankBarList.vue';
import { useLayoutStore } from '../stores/layout';
import { goBackOrHome } from '../utils/route-scroll';
import { selectWidthOf } from '../utils/select-width';
import { getRatingRankingData, type RatingRankItem } from '../services/next-api';

defineOptions({ name: 'RatingRankView' });

const LIMIT_OPTIONS = [10, 20, 30, 50];
const LIMIT_LABELS = LIMIT_OPTIONS.map((count) => `Top ${count}`);
const MIN_REVIEW_OPTIONS = [
  { value: 0, label: '不限评价数' },
  { value: 100, label: '≥ 100 人评分' },
  { value: 1000, label: '≥ 1,000 人评分' },
  { value: 10000, label: '≥ 1 万人评分' },
];
const MIN_REVIEW_LABELS = MIN_REVIEW_OPTIONS.map((item) => item.label);

const router = useRouter();
const layoutStore = useLayoutStore();
const goHome = () => goBackOrHome(router);

const loading = ref(false);
const limit = ref(20);
const minReviews = ref(100);
const rawItems = ref<RatingRankItem[]>([]);
const total = ref(0);

const ratingOf = (item: RatingRankItem) => Number(item.average_rating) || 0;
const reviewsOf = (item: RatingRankItem) => Number(item.total_star_rating_count) || 0;

const visibleItems = computed(() =>
  [...rawItems.value]
    .filter((item) => reviewsOf(item) >= minReviews.value)
    .sort((a, b) => ratingOf(b) - ratingOf(a) || reviewsOf(b) - reviewsOf(a))
    .slice(0, limit.value)
);

const topItem = computed(() => visibleItems.value[0] || null);

const formatCompact = (value: number) => {
  const n = Number(value) || 0;
  if (n >= 1e8) return `${(n / 1e8).toFixed(1)}亿`;
  if (n >= 1e4) return `${(n / 1e4).toFixed(1)}万`;
  return n.toLocaleString('zh-CN');
};

const rows = computed<RankBarRow[]>(() =>
  visibleItems.value.map((item) => {
    const reviews = reviewsOf(item);
    return {
      key: item.app_id,
      name: item.name,
      icon: item.icon_url,
      value: reviews,
      valueText: `${ratingOf(item).toFixed(1)} 星`,
      sub: `${formatCompact(reviews)} 人评分 · 下载 ${formatCompact(Number(item.download_count) || 0)}`,
      app_id: item.app_id,
      pkg_name: item.pkg_name,
    };
  })
);

let requestId = 0;

const fetchData = async () => {
  const currentRequest = ++requestId;
  loading.value = true;
  try {
    const fetchLimit = minReviews.value > 0 ? 100 : Math.max(limit.value, 60);
    const result = await getRatingRankingData({ limit: fetchLimit });
    if (currentRequest !== requestId) return;
    rawItems.value = result.items;
    total.value = result.total || result.items.length;
  } catch (error) {
    if (currentRequest !== requestId) return;
    console.error('Failed to fetch rating ranking:', error);
    rawItems.value = [];
    total.value = 0;
    ElMessage.error('评分榜加载失败');
  } finally {
    if (currentRequest === requestId) loading.value = false;
  }
};

const openApp = (row: RankBarRow) => {
  if (!row?.app_id && !row?.pkg_name) return;
  router.push({ path: '/dashboard', query: { app_id: row.app_id, title: row.name } });
};

onMounted(() => {
  layoutStore.setPageInfo('评分榜', true, goHome);
  void fetchData();
});

onActivated(() => {
  layoutStore.setPageInfo('评分榜', true, goHome);
});

onUnmounted(() => layoutStore.reset());
</script>

<style scoped>
.rank-view {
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

@media (max-width: 768px) {
  .rank-view {
    padding: 14px;
  }

  .content {
    gap: 14px;
  }

  .card-header {
    align-items: flex-start;
  }
}
</style>
