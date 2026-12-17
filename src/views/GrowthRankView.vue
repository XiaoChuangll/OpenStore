<template>
  <div class="growth-rank-view">
    <div class="content">
      <RankHero
        :icon="TrendCharts"
        eyebrow="增长雷达"
        title="看谁在最近窗口里涨得最快"
        description="对比周期前后的下载量变化，快速锁定近期增长最明显的应用。"
      >
        <template #highlights>
          <div class="highlight">
            <span>领先应用</span>
            <strong :title="topItem?.name">{{ loading ? '加载中…' : topItem?.name || '—' }}</strong>
          </div>
          <div class="highlight">
            <span>榜首增量</span>
            <strong>{{ loading ? '加载中…' : topItem ? `+${formatNumber(topItem.download_increment)}` : '—' }}</strong>
          </div>
          <div class="highlight">
            <span>前三增量合计</span>
            <strong>{{ loading ? '加载中…' : `+${formatNumber(top3Increase)}` }}</strong>
          </div>
        </template>

        <div class="filter-group">
          <span class="filter-label">堆叠应用</span>
          <el-select v-model="stackTopN" size="small" :style="{ width: selectWidthOf(STACK_TOP_LABELS) }">
            <el-option label="Top 6" :value="6" />
            <el-option label="Top 8" :value="8" />
            <el-option label="Top 10" :value="10" />
          </el-select>
        </div>
        <div class="filter-group">
          <span class="filter-label">堆叠窗口</span>
          <el-select v-model="stackDays" size="small" :style="{ width: selectWidthOf(STACK_DAY_LABELS) }">
            <el-option label="14 天" :value="14" />
            <el-option label="30 天" :value="30" />
            <el-option label="60 天" :value="60" />
          </el-select>
        </div>
        <div class="filter-group">
          <span class="filter-label">榜单条数</span>
          <el-select v-model="growthPageSize" size="small" :style="{ width: selectWidthOf(PAGE_SIZE_LABELS) }">
            <el-option label="10条" :value="10" />
            <el-option label="20条" :value="20" />
            <el-option label="30条" :value="30" />
            <el-option label="50条" :value="50" />
          </el-select>
        </div>
        <div class="filter-group">
          <span class="filter-label">增长窗口</span>
          <el-select v-model="growthTimeRange" size="small" :style="{ width: selectWidthOf(TIME_LABELS) }">
            <el-option label="最近1天" :value="1" />
            <el-option label="最近7天" :value="7" />
            <el-option label="最近30天" :value="30" />
          </el-select>
        </div>
        <div class="filter-group">
          <span class="filter-label">展示指标</span>
          <el-select v-model="growthMetricType" size="small" :style="{ width: selectWidthOf(METRIC_LABELS) }">
            <el-option label="下载增长量" value="increase" />
            <el-option label="增长前下载量" value="prior" />
            <el-option label="增长后下载量" value="current" />
          </el-select>
        </div>
      </RankHero>

      <TopAppsStackedChart title="增长最快的应用" rank-by="growth" :top-n="stackTopN" :days="stackDays" hide-filters />
      <GrowthChart
        :page-size="growthPageSize"
        :time-range="growthTimeRange"
        :metric-type="growthMetricType"
        hide-filters
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onActivated, onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { TrendCharts } from '@element-plus/icons-vue';
import { useLayoutStore } from '../stores/layout';
import { goBackOrHome } from '../utils/route-scroll';
import { hmApi } from '../services/hm-api';
import { selectWidthOf } from '../utils/select-width';
import RankHero from '../components/RankHero.vue';
import GrowthChart from '../components/GrowthChart.vue';
import TopAppsStackedChart from '../components/TopAppsStackedChart.vue';

defineOptions({
  name: 'GrowthRankView'
});

const router = useRouter();
const layoutStore = useLayoutStore();
const STACK_TOP_LABELS = ['Top 6', 'Top 8', 'Top 10'];
const STACK_DAY_LABELS = ['14 天', '30 天', '60 天'];
const PAGE_SIZE_LABELS = ['10条', '20条', '30条', '50条'];
const TIME_LABELS = ['最近1天', '最近7天', '最近30天'];
const METRIC_LABELS = ['下载增长量', '增长前下载量', '增长后下载量'];
const stackTopN = ref(8);
const stackDays = ref(30);
const growthPageSize = ref(30);
const growthTimeRange = ref(30);
const growthMetricType = ref('increase');
const goHome = () => goBackOrHome(router);
const loading = ref(true);
const growthItems = ref<any[]>([]);

const topItem = computed(() => growthItems.value[0] || null);
const top3Increase = computed(() =>
  growthItems.value
    .slice(0, 3)
    .reduce((sum, item) => sum + (Number(item.download_increment) || 0), 0)
);

const formatNumber = (value: unknown) => {
  const n = Number(value) || 0;
  if (n >= 1e8) return `${(n / 1e8).toFixed(1)}亿`;
  if (n >= 1e4) return `${(n / 1e4).toFixed(1)}万`;
  return n.toLocaleString('zh-CN');
};

const fetchHero = async () => {
  loading.value = true;
  try {
    const res = await hmApi.get<any>('/rankings/download_increase', { limit: 30, days: 30 });
    growthItems.value = Array.isArray(res?.data) ? res.data : [];
  } catch (error) {
    console.error('Failed to fetch growth overview:', error);
    growthItems.value = [];
  } finally {
    loading.value = false;
  }
};

onMounted(() => {
  void fetchHero();
});

onActivated(() => {
  layoutStore.setPageInfo('飙升榜', true, goHome);
});

onUnmounted(() => {
  layoutStore.reset();
});
</script>

<style scoped>
.growth-rank-view {
  padding: 20px;
  max-width: 1200px;
  margin: 0 auto;
}
.page-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 20px;
  flex-wrap: wrap;
  gap: 10px;
}
.header-left {
  flex: 1;
  min-width: 300px;
}

.content {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.content > :deep(.chart-card) {
  margin-bottom: 0;
}
</style>
