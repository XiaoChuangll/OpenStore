<template>
  <div class="rank-view">
    <div class="content">
      <RankHero
        :icon="Medal"
        eyebrow="口碑观察"
        title="找出近期真正变好的应用"
        description="比较当前与基线的逐星评分变化，并用样本数与可信权重过滤偶然波动。"
      >
        <template #highlights>
          <div class="highlight">
            <span>领先应用</span>
            <strong :title="topItem?.name">{{ loading ? '加载中…' : topItem?.name || '—' }}</strong>
          </div>
          <div class="highlight">
            <span>{{ sort === 'raw' ? '原始评分' : '加权得分' }}</span>
            <strong>{{ loading ? '加载中…' : topItem ? `${scoreOf(topItem).toFixed(2)} 分` : '—' }}</strong>
          </div>
          <div class="highlight">
            <span>评价样本</span>
            <strong>{{ loading ? '加载中…' : topItem ? formatCount(topItem.sample_count) : '—' }} <small v-if="topItem">条</small></strong>
          </div>
        </template>

        <div class="filter-group">
          <span class="filter-label">统计窗口</span>
          <el-radio-group v-model="days" size="small" @change="fetchData">
            <el-radio-button :label="1">1 天</el-radio-button>
            <el-radio-button :label="7">7 天</el-radio-button>
            <el-radio-button :label="30">30 天</el-radio-button>
          </el-radio-group>
        </div>

        <div class="filter-group">
          <span class="filter-label">最少样本</span>
          <el-select
            v-model="minSamples"
            size="small"
            :style="{ width: selectWidthOf(MIN_SAMPLE_LABELS) }"
            @change="fetchData"
          >
            <el-option v-for="count in MIN_SAMPLE_OPTIONS" :key="count" :label="`${count} 条`" :value="count" />
          </el-select>
        </div>

        <div class="filter-group">
          <span class="filter-label">排序方式</span>
          <el-select
            v-model="sort"
            size="small"
            :style="{ width: selectWidthOf(SORT_LABELS) }"
            @change="fetchData"
          >
            <el-option label="加权得分" value="weighted" />
            <el-option label="原始评分" value="raw" />
          </el-select>
        </div>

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
          <span class="filter-label">应用分类</span>
          <el-select
            v-model="categoryKey"
            size="small"
            filterable
            clearable
            placeholder="全部分类"
            class="category-select"
            @change="fetchData"
          >
            <el-option label="全部分类" value="" />
            <el-option
              v-for="item in categoryOptions"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </div>
      </RankHero>

      <el-card class="chart-card" shadow="hover">
        <template #header>
          <div class="card-header">
            <div class="header-left">
              <span class="card-title">口碑榜</span>
              <MaintenanceTag />
              <span class="card-hint">{{ reportHint }}</span>
            </div>
            <span class="card-note">当前展示 {{ rows.length }} 个应用</span>
          </div>
        </template>

        <RankBarList :rows="rows" :loading="loading" tone="success" @select="openApp" />
      </el-card>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onActivated, onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { Medal } from '@element-plus/icons-vue';
import RankHero from '../components/RankHero.vue';
import MaintenanceTag from '../components/MaintenanceTag.vue';
import RankBarList, { type RankBarRow } from '../components/RankBarList.vue';
import { useLayoutStore } from '../stores/layout';
import { goBackOrHome } from '../utils/route-scroll';
import { selectWidthOf } from '../utils/select-width';
import {
  getReputationRankingData,
  type ReputationCategory,
  type ReputationRankItem,
} from '../services/next-api';

defineOptions({ name: 'ReputationRankView' });

const MIN_SAMPLE_OPTIONS = [10, 50, 100];
const MIN_SAMPLE_LABELS = MIN_SAMPLE_OPTIONS.map((count) => `${count} 条`);
const SORT_LABELS = ['加权得分', '原始评分'];
const LIMIT_OPTIONS = [20, 30, 50];
const LIMIT_LABELS = LIMIT_OPTIONS.map((count) => `Top ${count}`);

const router = useRouter();
const layoutStore = useLayoutStore();
const goHome = () => goBackOrHome(router);

const loading = ref(false);
const days = ref(7);
const minSamples = ref(50);
const sort = ref<'weighted' | 'raw'>('weighted');
const limit = ref(20);
const categoryKey = ref('');
const rawItems = ref<ReputationRankItem[]>([]);
const categories = ref<ReputationCategory[]>([]);

const categoryOptions = computed(() => {
  const seen = new Set<string>();
  const options: Array<{ value: string; label: string }> = [];
  for (const item of categories.value) {
    const kind = String(item.kind_name || '').trim();
    if (!kind) continue;
    if (!seen.has(kind)) {
      seen.add(kind);
      options.push({ value: kind, label: kind });
    }
    const tag = String(item.tag_name || '').trim();
    if (tag) {
      const value = `${kind}::${tag}`;
      if (!seen.has(value)) {
        seen.add(value);
        options.push({ value, label: `${kind} · ${tag}` });
      }
    }
  }
  return options;
});

const scoreOf = (item: ReputationRankItem) =>
  sort.value === 'raw' ? Number(item.rating) || 0 : Number(item.weighted_score) || 0;

const rows = computed<RankBarRow[]>(() =>
  rawItems.value.slice(0, limit.value).map((item) => {
    const segment = item.tag_name && item.tag_name !== item.kind_name ? `${item.kind_name} · ${item.tag_name}` : item.kind_name;
    const correction = item.has_correction ? ' · 含修正' : '';
    return {
      key: item.app_id,
      name: item.name,
      icon: item.icon_url,
      value: scoreOf(item),
      valueText: `${scoreOf(item).toFixed(2)} 分`,
      sub: `${segment} · ${formatCount(item.sample_count)} 样本${correction}`,
      app_id: item.app_id,
      pkg_name: item.pkg_name,
    };
  })
);

const topItem = computed(() => rawItems.value[0] || null);

const reportHint = computed(() => {
  const item = topItem.value;
  if (!item) return '按评分净变化与样本可信度排序';
  const snapshot = item.snapshot_date || '最近报告日';
  const baseline = item.baseline_date || `${days.value} 天前`;
  return `${snapshot} 对比 ${baseline} · 实际跨度 ${item.actual_days ?? days.value} 天`;
});

const formatCount = (value: number) => {
  const n = Number(value) || 0;
  if (n >= 1e8) return `${(n / 1e8).toFixed(1)}亿`;
  if (n >= 1e4) return `${(n / 1e4).toFixed(1)}万`;
  return n.toLocaleString('zh-CN');
};

let requestId = 0;

const fetchData = async () => {
  const currentRequest = ++requestId;
  loading.value = true;
  try {
    let kindName = '';
    let tagName = '';
    if (categoryKey.value) {
      const [kind, tag] = categoryKey.value.split('::');
      kindName = kind || '';
      tagName = tag || '';
    }
    const result = await getReputationRankingData({
      days: days.value,
      minSamples: minSamples.value,
      sort: sort.value,
      kindName,
      tagName,
    });
    if (currentRequest !== requestId) return;
    rawItems.value = result.items;
    if (!categoryKey.value || categories.value.length === 0) {
      categories.value = result.categories;
    }
  } catch (error) {
    if (currentRequest !== requestId) return;
    console.error('Failed to fetch reputation ranking:', error);
    rawItems.value = [];
    ElMessage.error('口碑榜加载失败');
  } finally {
    if (currentRequest === requestId) loading.value = false;
  }
};

const openApp = (row: RankBarRow) => {
  if (!row?.app_id && !row?.pkg_name) return;
  router.push({ path: '/dashboard', query: { app_id: row.app_id, title: row.name } });
};

onMounted(() => {
  layoutStore.setPageInfo('口碑榜', true, goHome);
  void fetchData();
});

onActivated(() => {
  layoutStore.setPageInfo('口碑榜', true, goHome);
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

.category-select {
  width: 220px;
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

  .category-select {
    width: 200px;
  }
}
</style>
