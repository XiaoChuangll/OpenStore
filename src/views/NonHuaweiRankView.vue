<template>
  <div class="non-huawei-rank-view">
    <div class="content">
      <RankHero
        :icon="Connection"
        eyebrow="第三方生态"
        title="看非华为来源应用的下载表现"
        description="排除华为官方与关联来源，聚焦第三方开发者在鸿蒙生态中的累计下载和增长。"
      >
        <template #highlights>
          <div class="highlight">
            <span>全榜领先应用</span>
            <strong :title="topAppName">{{ loading ? '加载中…' : topAppName }}</strong>
          </div>
          <div class="highlight">
            <span>榜首累计下载</span>
            <strong>{{ loading ? '加载中…' : formatNumber(topDownloads) }}</strong>
          </div>
          <div class="highlight">
            <span>榜首当日新增</span>
            <strong>{{ loading ? '加载中…' : topIncrement == null ? '—' : `+${formatNumber(topIncrement)}` }}</strong>
          </div>
        </template>

        <div class="filter-group">
          <span class="filter-label">应用分类</span>
          <el-select
            v-model="category"
            size="small"
            clearable
            placeholder="全部分类"
            :style="{ width: categorySelectWidth }"
          >
            <el-option label="全部分类" value="" />
            <el-option v-for="item in categories" :key="item.name" :label="item.name" :value="item.name" />
          </el-select>
        </div>
        <div class="filter-group">
          <span class="filter-label">榜单条数</span>
          <el-select v-model="pageSize" size="small" :style="{ width: selectWidthOf(PAGE_SIZE_LABELS) }">
            <el-option label="10条" :value="10" />
            <el-option label="20条" :value="20" />
            <el-option label="30条" :value="30" />
            <el-option label="50条" :value="50" />
          </el-select>
        </div>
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
      </RankHero>

      <TopAppsStackedChart
        title="非华为应用用量"
        exclude-huawei
        :category="category"
        :top-n="stackTopN"
        :days="stackDays"
        hide-filters
      />
      <NonHuaweiChart
        v-model:category="category"
        v-model:page-size="pageSize"
        hide-filters
        @categories-loaded="categories = $event"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onActivated, onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Connection } from '@element-plus/icons-vue';
import { useLayoutStore } from '../stores/layout';
import { goBackOrHome } from '../utils/route-scroll';
import { hmApi } from '../services/hm-api';
import { selectWidthOf } from '../utils/select-width';
import RankHero from '../components/RankHero.vue';
import NonHuaweiChart from '../components/NonHuaweiChart.vue';
import TopAppsStackedChart from '../components/TopAppsStackedChart.vue';

defineOptions({
  name: 'NonHuaweiRankView'
});

const router = useRouter();
const layoutStore = useLayoutStore();
const STACK_TOP_LABELS = ['Top 6', 'Top 8', 'Top 10'];
const STACK_DAY_LABELS = ['14 天', '30 天', '60 天'];
const PAGE_SIZE_LABELS = ['10条', '20条', '30条', '50条'];
interface CategoryOption { name: string; count?: number; increase?: number }
/** 非华为榜的分类筛选：堆叠用量图 + 榜单卡共用 */
const category = ref('');
const categories = ref<CategoryOption[]>([]);
const pageSize = ref(30);
const stackTopN = ref(8);
const stackDays = ref(30);
const categorySelectWidth = computed(() =>
  selectWidthOf(['全部分类', ...categories.value.map((item) => item.name)])
);
const goHome = () => goBackOrHome(router);
const loading = ref(true);
const topAppName = ref('—');
const topDownloads = ref(0);
const topIncrement = ref<number | null>(null);

const formatNumber = (value: unknown) => {
  const n = Number(value) || 0;
  if (n >= 1e8) return `${(n / 1e8).toFixed(1)}亿`;
  if (n >= 1e4) return `${(n / 1e4).toFixed(1)}万`;
  return n.toLocaleString('zh-CN');
};

const fetchHero = async () => {
  loading.value = true;
  try {
    const [listRes, growthRes] = await Promise.all([
      hmApi.get<any>('/apps/list/1', {
        page_size: 36,
        sort: 'download_count',
        desc: true,
        exclude_huawei: true,
        detail: true
      }),
      hmApi.get<any>('/rankings/download_increase', { limit: 100, days: 1 }).catch(() => null),
    ]);
    const list = listRes?.data?.data || listRes?.data || [];
    const top = Array.isArray(list) ? list[0] : null;
    if (top) {
      topAppName.value = top.name || top.pkg_name || '—';
      topDownloads.value = Number(top.download_count) || 0;
      const growth = Array.isArray(growthRes?.data) ? growthRes.data : [];
      const matched = growth.find((item: any) => item.pkg_name === top.pkg_name);
      topIncrement.value = matched ? Number(matched.download_increment) || 0 : null;
    }
  } catch (error) {
    console.error('Failed to fetch non-Huawei overview:', error);
  } finally {
    loading.value = false;
  }
};

onMounted(() => {
  void fetchHero();
});

onActivated(() => {
  layoutStore.setPageInfo('第三方', true, goHome);
});

onUnmounted(() => {
  layoutStore.reset();
});
</script>

<style scoped>
.non-huawei-rank-view {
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
