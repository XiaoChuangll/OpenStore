<template>
  <div class="history-rank-view">
    <div class="content">
      <RankHero
        :icon="Histogram"
        eyebrow="长期趋势"
        title="跟随下载量最高的应用看长期变化"
        description="以当前下载量第一名为样本，观察累计下载曲线、每日新增和历史采样点。"
      >
        <template #highlights>
          <div class="highlight">
            <span>累计下载冠军</span>
            <strong :title="topAppName">{{ loading ? '加载中…' : topAppName }}</strong>
          </div>
          <div class="highlight">
            <span>最新累计下载</span>
            <strong>{{ loading ? '加载中…' : formatNumber(latestDownloads) }}</strong>
          </div>
          <div class="highlight">
            <span>历史采样</span>
            <strong>{{ loading ? '加载中…' : sampleCount }} <small>期</small></strong>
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
          <span class="filter-label">观察天数</span>
          <el-select v-model="stackDays" size="small" :style="{ width: selectWidthOf(STACK_DAY_LABELS) }">
            <el-option label="14 天" :value="14" />
            <el-option label="30 天" :value="30" />
            <el-option label="60 天" :value="60" />
          </el-select>
        </div>
      </RankHero>

      <TopAppsStackedChart
        title="热门应用累计下载量"
        mode="cumulative"
        :top-n="stackTopN"
        :days="stackDays"
        hide-filters
      />
      <HistoryChart />
    </div>
  </div>
</template>

<script setup lang="ts">
import { onActivated, onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Histogram } from '@element-plus/icons-vue';
import { useLayoutStore } from '../stores/layout';
import { goBackOrHome } from '../utils/route-scroll';
import { hmApi } from '../services/hm-api';
import { selectWidthOf } from '../utils/select-width';
import RankHero from '../components/RankHero.vue';
import HistoryChart from '../components/HistoryChart.vue';
import TopAppsStackedChart from '../components/TopAppsStackedChart.vue';

defineOptions({
  name: 'HistoryRankView'
});

const router = useRouter();
const layoutStore = useLayoutStore();
const STACK_TOP_LABELS = ['Top 6', 'Top 8', 'Top 10'];
const STACK_DAY_LABELS = ['14 天', '30 天', '60 天'];
const stackTopN = ref(8);
const stackDays = ref(60);
const goHome = () => goBackOrHome(router);
const loading = ref(true);
const topAppName = ref('—');
const latestDownloads = ref(0);
const sampleCount = ref(0);

const formatNumber = (value: unknown) => {
  const n = Number(value) || 0;
  if (n >= 1e8) return `${(n / 1e8).toFixed(1)}亿`;
  if (n >= 1e4) return `${(n / 1e4).toFixed(1)}万`;
  return n.toLocaleString('zh-CN');
};

const timeOf = (item: any) => {
  const raw = item?.report_date ?? item?.date ?? item?.created_at ?? item?.timestamp ?? item?.time ?? item?.updated_at;
  const time = new Date(raw || 0).getTime();
  return Number.isFinite(time) ? time : 0;
};

const fetchHero = async () => {
  loading.value = true;
  try {
    const [topRes, historyRes] = await Promise.all([
      hmApi.get<any>('/apps/list/1', {
        page_size: 1,
        sort: 'download_count',
        desc: true,
        detail: false
      }),
      hmApi.get<any>('/rankings/max_download'),
    ]);
    const top = topRes?.data?.data?.[0] || topRes?.data?.[0];
    topAppName.value = top?.name || top?.app_name || top?.pkg_name || '—';

    const raw = historyRes?.data?.data ?? historyRes?.data ?? historyRes;
    const list = Array.isArray(raw) ? raw : [];
    sampleCount.value = list.length;
    if (list.length) {
      const latest = [...list].sort((a, b) => timeOf(a) - timeOf(b))[list.length - 1];
      const value =
        latest?.download_count ??
        latest?.current_download_count ??
        latest?.downloads ??
        latest?.max_download_count ??
        latest?.max_downloads ??
        0;
      latestDownloads.value = Number(value) || 0;
    }
  } catch (error) {
    console.error('Failed to fetch history overview:', error);
  } finally {
    loading.value = false;
  }
};

onMounted(() => {
  void fetchHero();
});

onActivated(() => {
  layoutStore.setPageInfo('下载量', true, goHome);
});

onUnmounted(() => {
  layoutStore.reset();
});
</script>

<style scoped>
.history-rank-view {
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
