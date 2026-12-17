<template>
  <div class="total-rank-view">
    <div class="content">
      <RankHero
        :icon="Trophy"
        eyebrow="下载总览"
        title="鸿蒙应用下载全景"
        description="从累计下载、近期增量与版本变化三个角度看整个应用市场的头部格局。"
      >
        <template #highlights>
          <div class="highlight">
            <span>应用总数</span>
            <strong>{{ loading ? '加载中…' : formatNumber(marketInfo.app_count?.total) }} <small v-if="!loading">款</small></strong>
          </div>
          <div class="highlight">
            <span>元服务总数</span>
            <strong>{{ loading ? '加载中…' : formatNumber(marketInfo.app_count?.atomic_services) }} <small v-if="!loading">款</small></strong>
          </div>
          <div class="highlight">
            <span>开发者总数</span>
            <strong>{{ loading ? '加载中…' : formatNumber(marketInfo.developer_count) }} <small v-if="!loading">位</small></strong>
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
          <span class="filter-label">总榜条数</span>
          <el-select v-model="totalPageSize" size="small" :style="{ width: selectWidthOf(PAGE_SIZE_LABELS) }">
            <el-option label="10条" :value="10" />
            <el-option label="20条" :value="20" />
            <el-option label="30条" :value="30" />
            <el-option label="50条" :value="50" />
          </el-select>
        </div>
      </RankHero>

      <TopAppsStackedChart :top-n="stackTopN" :days="stackDays" hide-filters />
      <TotalDownloadRank :page-size="totalPageSize" hide-filters />
    </div>
  </div>
</template>

<script setup lang="ts">
import { onActivated, onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Trophy } from '@element-plus/icons-vue';
import { useLayoutStore } from '../stores/layout';
import { goBackOrHome } from '../utils/route-scroll';
import { hmApi } from '../services/hm-api';
import { selectWidthOf } from '../utils/select-width';
import RankHero from '../components/RankHero.vue';
import TotalDownloadRank from '../components/TotalDownloadRank.vue';
import TopAppsStackedChart from '../components/TopAppsStackedChart.vue';

defineOptions({
  name: 'TotalRankView'
});

const router = useRouter();
const layoutStore = useLayoutStore();
const STACK_TOP_LABELS = ['Top 6', 'Top 8', 'Top 10'];
const STACK_DAY_LABELS = ['14 天', '30 天', '60 天'];
const PAGE_SIZE_LABELS = ['10条', '20条', '30条', '50条'];
const stackTopN = ref(8);
const stackDays = ref(30);
const totalPageSize = ref(30);
const goHome = () => goBackOrHome(router);
const loading = ref(true);
const marketInfo = ref<any>({});

const formatNumber = (value: unknown) => {
  const n = Number(value) || 0;
  if (n >= 1e8) return `${(n / 1e8).toFixed(1)}亿`;
  if (n >= 1e4) return `${(n / 1e4).toFixed(1)}万`;
  return n.toLocaleString('zh-CN');
};

const fetchHero = async () => {
  loading.value = true;
  try {
    const res = await hmApi.get<any>('/market_info');
    marketInfo.value = res?.data || res || {};
  } catch (error) {
    console.error('Failed to fetch market overview:', error);
  } finally {
    loading.value = false;
  }
};

onMounted(() => {
  void fetchHero();
});

onActivated(() => {
  layoutStore.setPageInfo('总榜', true, goHome);
});

onUnmounted(() => {
  layoutStore.reset();
});
</script>

<style scoped>
.total-rank-view {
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
