<template>
  <el-card class="chart-card" :class="{ 'is-list-view': viewMode === 'list' }" shadow="hover">
    <template #header>
      <div class="card-header">
        <div class="header-left">
          <span class="card-title" :class="{ 'title-link': route.path !== '/rank/non-huawei' }" @click="goToRank">非华为应用下载榜</span>
          <MaintenanceTag />
          <!-- 筛选控件 -->
          <div v-if="!hideFilters" class="header-filters">
            <el-select
              v-if="categoryOptions.length"
              v-model="category"
              size="small"
              clearable
              placeholder="全部分类"
              class="category-select"
              :style="{ width: categorySelectWidth }"
              @change="fetchData"
            >
              <el-option label="全部分类" value="" />
              <el-option v-for="opt in categoryOptions" :key="opt.name" :label="opt.name" :value="opt.name" />
            </el-select>
            <el-select v-model="pageSize" size="small" :style="{ width: selectWidthOf(PAGE_SIZE_LABELS) }">
              <el-option label="10条" :value="10" />
              <el-option label="20条" :value="20" />
              <el-option label="30条" :value="30" />
              <el-option label="50条" :value="50" />
            </el-select>
          </div>
        </div>
        <div class="controls">
          <el-tag 
            :effect="showTotal ? 'dark' : 'plain'" 
            @click="toggleTotal" 
            class="cursor-pointer"
            round
            size="small"
            type="danger" 
          >总量</el-tag>
          <el-tag 
            :effect="showIncrement ? 'dark' : 'plain'" 
            @click="toggleIncrement" 
            class="cursor-pointer"
            round
            type="success"
            size="small"
          >增量</el-tag>
          <!-- 图表 / 排名条切换 -->
          <el-tooltip :content="viewMode === 'list' ? '切换为图表' : '切换为排名条'" placement="top">
            <el-button
              size="small"
              class="view-toggle"
              :icon="viewMode === 'list' ? TrendCharts : List"
              @click="toggleView"
            />
          </el-tooltip>
        </div>
      </div>
    </template>
    <div v-if="viewMode === 'chart'" class="chart-wrap">
      <div ref="chartRef" class="chart-box"></div>
      <div v-if="loading && !listRows.length" class="chart-skeleton" aria-hidden="true">
        <span
          v-for="i in 12"
          :key="`cs-${i}`"
          class="chart-skeleton-bar"
          :style="{ height: `${26 + ((i * 9) % 48)}%` }"
        ></span>
      </div>
    </div>
    <template v-else>
      <div ref="listWrapRef">
        <RankBarList
          :rows="visibleRows"
          :tone="primaryMetric === 'total' ? 'danger' : 'success'"
          @select="openApp"
        />
      </div>
      <button
        v-if="collapsible"
        ref="moreButtonRef"
        type="button"
        class="rank-more"
        :aria-expanded="expanded"
        @click="toggleExpanded"
      >
        <span>{{ expanded ? '收起' : `展开全部 ${listRows.length} 条` }}</span>
        <svg viewBox="0 0 1024 1024" width="12" height="12" aria-hidden="true">
          <path v-if="expanded" fill="currentColor" d="M512 320 192 640h640z" />
          <path v-else fill="currentColor" d="M512 704 192 384h640z" />
        </svg>
      </button>
    </template>
  </el-card>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import * as echarts from 'echarts';
import { TrendCharts, List } from '@element-plus/icons-vue';
import RankBarList from './RankBarList.vue';
import { animateHeightChange } from '../utils/collapse-animate';
import { hmApi } from '../services/hm-api';
import MaintenanceTag from './MaintenanceTag.vue';
import { getCategoryGrowthRanking, mergeCategoryGrowth, getAppsByCategory } from '../services/next-api';
import { selectWidthOf } from '../utils/select-width';
import {
  getChartIconOffset,
  getChartIconSize,
  getVisibleCategoryCount,
  type ChartDataZoomState
} from '../utils/chart-icon-size';

/** 下拉框宽度按最长选项计算 */
const PAGE_SIZE_LABELS = ['10条', '20条', '30条', '50条'];

const router = useRouter();
const route = useRoute();
const chartRef = ref<HTMLElement | null>(null);
let chartInstance: echarts.ECharts | null = null;
const showTotal = ref(true);
const showIncrement = ref(false);
const chartData = ref<any[]>([]);

// 分类选项来自大分类增速榜。
interface CategoryOption {
  name: string;
  /** 该分类下的应用数（重名条目已合并） */
  count?: number;
  /** 窗口期内的下载增量，用来排序 */
  increase?: number;
}
const categoryOptions = ref<CategoryOption[]>([]);

const props = withDefaults(
  defineProps<{
    category?: string;
    pageSize?: number;
    hideFilters?: boolean;
  }>(),
  { category: '', hideFilters: false }
);
const emit = defineEmits<{
  'update:category': [string];
  'update:pageSize': [number];
  'categories-loaded': [CategoryOption[]];
}>();
const category = ref(props.category);
const internalPageSize = ref(30);
const pageSize = computed({
  get: () => props.pageSize ?? internalPageSize.value,
  set: (value: number) => {
    internalPageSize.value = value;
    emit('update:pageSize', value);
  }
});
const categorySelectWidth = computed(() =>
  selectWidthOf(['全部分类', ...categoryOptions.value.map((item) => item.name)])
);
const activeCategory = computed(
  () => categoryOptions.value.find((item) => item.name === category.value) || null
);

/** 分类筛选的选项来源：上游大分类增速榜 */
const CATEGORY_MIN_APPS = 50;
const loadCategories = async () => {
  try {
    const res: any = await getCategoryGrowthRanking({
      days: 7,
      limit: 300,
      minApps: CATEGORY_MIN_APPS
    });
    categoryOptions.value = mergeCategoryGrowth(res?.data || []).map((item) => ({
      name: item.kind_name,
      count: Number(item.app_count) || 0,
      increase: Number(item.downloads_increase) || 0
    }));
    emit('categories-loaded', categoryOptions.value);
  } catch (error) {
    console.warn('Failed to load categories for rank filter:', error);
    categoryOptions.value = [];
  }
};

/* 默认展示横向排名条，可切换图表 */
const viewMode = ref<'list' | 'chart'>('list');
const toggleView = () => {
  viewMode.value = viewMode.value === 'list' ? 'chart' : 'list';
  if (viewMode.value === 'list') { showTotal.value = true; showIncrement.value = false; }
  else { showTotal.value = true; showIncrement.value = true; }
};

/** 排名条模式下由哪个指标排序/画条 */
const primaryMetric = computed<'total' | 'increment'>(() =>
  showIncrement.value && !showTotal.value ? 'increment' : 'total'
);
const primaryValueOf = (item: any) =>
  primaryMetric.value === 'total'
    ? item.current_download_count || item.download_count || 0
    : item.download_increment || 0;

const formatCount = (value: number) => {
  const n = Number(value) || 0;
  if (Math.abs(n) >= 1e8) return `${(n / 1e8).toFixed(1)}亿`;
  if (Math.abs(n) >= 1e4) return `${(n / 1e4).toFixed(1)}万`;
  return n.toLocaleString('zh-CN');
};

const listRows = computed(() =>
  chartData.value
    .map((item: any) => ({
      key: item.pkg_name || item.name,
      name: item.name,
      icon: item.icon_url,
      value: primaryValueOf(item) as number,
      sub:
        primaryMetric.value === 'total'
          ? `+${formatCount(item.download_increment || 0)}`
          : `共 ${formatCount(item.current_download_count || item.download_count || 0)}`,
      app_id: item.app_id
    }))
    .sort((a, b) => b.value - a.value)
);

const COLLAPSED_ROWS = 10;
const COLLAPSE_OVER = 12;
const expanded = ref(false);
const listWrapRef = ref<HTMLElement | null>(null);
const moreButtonRef = ref<HTMLElement | null>(null);
const collapsible = computed(() => listRows.value.length > COLLAPSE_OVER);
const visibleRows = computed(() =>
  collapsible.value && !expanded.value ? listRows.value.slice(0, COLLAPSED_ROWS) : listRows.value
);
const toggleExpanded = () => {
  void animateHeightChange(
    listWrapRef.value,
    () => {
      expanded.value = !expanded.value;
    },
    moreButtonRef.value
  );
};


const openApp = (row: { app_id?: string }) => {
  if (row?.app_id) router.push({ name: 'app-dashboard', query: { app_id: row.app_id } });
};

const goToRank = () => {
  if (route.path !== '/rank/non-huawei') {
    router.push('/rank/non-huawei');
  }
};

const toggleTotal = () => {
  if (viewMode.value === 'chart') {
    showTotal.value = !showTotal.value;
    updateVisibility();
  } else {
    selectMetric('total');
  }
};

const toggleIncrement = () => {
  if (viewMode.value === 'chart') {
    showIncrement.value = !showIncrement.value;
    updateVisibility();
  } else {
    selectMetric('increment');
  }
};

// 排名条单选，图表可多选。
const selectMetric = (metric: 'total' | 'increment') => {
  const next = primaryMetric.value === metric ? (metric === 'total' ? 'increment' : 'total') : metric;
  showTotal.value = next === 'total';
  showIncrement.value = next === 'increment';
};

const updateVisibility = () => {
  if (!chartInstance || !chartData.value.length) return;
  
  const data = chartData.value;
  const downloads = data.map(item => item.current_download_count || item.download_count);
  const increments = data.map(item => item.download_increment || 0);

  // Determine icon data source
  // If Total is shown, icons follow Total (yAxis 0)
  // If Total is hidden but Increment is shown, icons follow Increment (yAxis 1)
  const useTotalForIcons = showTotal.value;
  const iconData = useTotalForIcons 
    ? data.map((item, index) => ({
        value: downloads[index],
        symbol: 'image://' + (item.icon_url || '')
      }))
    : data.map((item, index) => ({
        value: increments[index],
        symbol: 'image://' + (item.icon_url || '')
      }));
  
  const iconYAxisIndex = useTotalForIcons ? 0 : 1;
  const showIcons = showTotal.value || showIncrement.value;

  chartInstance.setOption({
    legend: {
      selected: {
        '总下载量': showTotal.value,
        '图标': showIcons,
        '新增下载': showIncrement.value
      }
    },
    yAxis: [
      { show: showTotal.value },
      { show: showIncrement.value }
    ],
    series: [
      {
        // Total bar
      },
      {
        name: '图标',
        yAxisIndex: iconYAxisIndex,
        data: iconData
      },
      {
        // Increment line
      }
    ]
  });
};

let iconSizeRaf: number | null = null;

const syncChartIconSize = () => {
  if (!chartInstance || !chartRef.value) return;
  const option = chartInstance.getOption() as { dataZoom?: ChartDataZoomState[] };
  const visibleCount = getVisibleCategoryCount(option.dataZoom?.[0], chartData.value.length);
  const iconSize = getChartIconSize({
    chartWidth: chartRef.value.clientWidth,
    totalCount: chartData.value.length,
    visibleCount
  });
  chartInstance.setOption({
    series: [
      {},
      {
        symbolSize: [iconSize, iconSize],
        symbolOffset: getChartIconOffset(iconSize)
      }
    ]
  });
};

const scheduleChartIconSize = () => {
  if (iconSizeRaf !== null) return;
  iconSizeRaf = requestAnimationFrame(() => {
    iconSizeRaf = null;
    syncChartIconSize();
  });
};

const disposeChart = () => {
  if (iconSizeRaf !== null) {
    cancelAnimationFrame(iconSizeRaf);
    iconSizeRaf = null;
  }
  chartInstance?.dispose();
  chartInstance = null;
};

const initChart = () => {
  if (viewMode.value !== 'chart' || !chartRef.value) return;
  ensureResizeObserver();
  // 等待容器获得有效尺寸。
  if (!chartRef.value.clientWidth || !chartRef.value.clientHeight) return;
  if (!chartInstance) {
    chartInstance = echarts.init(chartRef.value);
    chartInstance.on('datazoom', scheduleChartIconSize);
  }
  if (!chartData.value.length) {
    chartInstance.clear();
    return;
  }
  const data = chartData.value;
  
  const names = data.map(item => item.name);
  const downloads = data.map(item => item.current_download_count || item.download_count);
  const increments = data.map(item => item.download_increment || 0);
  const iconSize = getChartIconSize({
    chartWidth: chartRef.value.clientWidth,
    totalCount: data.length,
    visibleCount: Math.min(10, data.length)
  });
  
  const option = {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' }
    },
    legend: {
      show: false,
      selected: {
        '总下载量': showTotal.value,
        '图标': true,
        '新增下载': showIncrement.value
      }
    },
    grid: {
      left: '3%',
      right: '4%',
      bottom: '15%',
      top: '15%',
      containLabel: true
    },
    dataZoom: [
      {
        type: 'slider',
        show: true,
        xAxisIndex: [0],
        startValue: 0,
        endValue: 9,
        bottom: '2%'
      },
      {
        type: 'inside',
        xAxisIndex: [0],
        startValue: 0,
        endValue: 9
      }
    ],
    xAxis: {
      type: 'category',
      data: names,
      axisLabel: {
        interval: 0,
        rotate: 45
      }
    },
    yAxis: [
      {
        type: 'value',
        name: '总下载量',
        position: 'left',
        alignTicks: true,
        axisLine: {
          show: true,
          lineStyle: {
            color: '#EE6666'
          }
        },
        axisLabel: {
          formatter: function (value: number) {
             if (value > 100000000) return (value / 100000000).toFixed(0) + '亿';
             if (value > 10000) return (value / 10000).toFixed(0) + 'w';
             return value;
          }
        }
      },
      {
        type: 'value',
        name: '新增下载',
        position: 'right',
        alignTicks: true,
        axisLine: {
          show: true,
          lineStyle: {
            color: '#91CC75'
          }
        },
        axisLabel: {
          formatter: function (value: number) {
             if (value > 100000000) return (value / 100000000).toFixed(0) + '亿';
             if (value > 10000) return (value / 10000).toFixed(0) + 'w';
             return value;
          }
        }
      }
    ],
    series: [
      {
        name: '总下载量',
        type: 'bar',
        data: downloads,
        itemStyle: {
          color: '#EE6666'
        },
        barWidth: '40%'
      },
      {
        name: '图标',
        type: 'pictorialBar',
        symbolPosition: 'end',
        symbolSize: [iconSize, iconSize],
        symbolOffset: getChartIconOffset(iconSize),
        z: 10,
        tooltip: { show: false },
        yAxisIndex: 0,
        data: data.map((item, index) => ({
          value: downloads[index],
          symbol: 'image://' + (item.icon_url || '')
        })),
        label: {
          show: false
        }
      },
      {
        name: '新增下载',
        type: 'line',
        yAxisIndex: 1,
        data: increments,
        itemStyle: {
          color: '#91CC75'
        }
      }
    ]
  };
  
  chartInstance.setOption(option);
  syncChartIconSize();

  chartInstance.on('click', (params) => {
    const item = chartData.value[params.dataIndex];
    if (item && item.app_id) {
      router.push({ name: 'app-dashboard', query: { app_id: item.app_id } });
    }
  });
};

const loading = ref(false);

const fetchData = async () => {
  loading.value = true;
  try {
    // 多取余量抵消屏蔽过滤。
    const FETCH_EXTRA = 6;
    const fetchSize = pageSize.value + FETCH_EXTRA;
    let apps: any[] = [];

    if (activeCategory.value) {
      // 按分类和非华为条件筛选。
      const categoryRes: any = await getAppsByCategory(
        activeCategory.value.name,
        1,
        fetchSize,
        undefined,
        undefined,
        { sort: 'download_count', desc: true, excludeHuawei: true }
      );
      apps = (categoryRes?.data || []).slice(0, pageSize.value);
    } else {
      const listResponse = await hmApi.get<any>('/apps/list/1', {
        page_size: fetchSize,
        sort: 'download_count',
        desc: true,
        exclude_huawei: true,
        detail: true
      });
      apps = (listResponse.data?.data || []).slice(0, pageSize.value);
    }

    // 2. Fetch Growth data to map increments
    let growthMap = new Map<string, number>();
    try {
      const growthResponse = await hmApi.get<any>('/rankings/download_increase', {
        limit: 100, 
        days: 1
      });
      const growthList = growthResponse.data || [];
      growthList.forEach((item: any) => {
        if (item.pkg_name) {
          growthMap.set(item.pkg_name, item.download_increment || 0);
        }
      });
    } catch (e) {
      console.warn('Failed to fetch increment data');
    }

    // 3. Merge data
    apps = apps.map((item: any) => ({
      ...item,
      current_download_count: item.download_count,
      download_increment: growthMap.get(item.pkg_name) || 0
    }));

    // 4. Fallback for 0 increment
    const appsToFetch = apps.filter((item: any) => item.download_increment === 0 && item.pkg_name);
    
    if (appsToFetch.length > 0) {
      await Promise.all(appsToFetch.map(async (item: any) => {
          try {
              const res = await hmApi.get<any>(`/apps/metrics/${item.pkg_name}`);
              let metrics = Array.isArray(res) ? res : (res.data || []);
              
              if (Array.isArray(metrics) && metrics.length >= 2) {
                   metrics.sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
                   const latest = metrics[0];
                   const prev = metrics[1];
                   const inc = Math.max(0, latest.download_count - prev.download_count);
                   item.download_increment = inc;
              }
          } catch (e) {
              // ignore
          }
      }));
    }
    
    // 5. Fetch details for icons (if missing)
    const appsWithIcons = await Promise.all(apps.map(async (item: any) => {
      if (!item.icon_url && item.pkg_name) {
         try {
           const detailRes = await hmApi.get<any>('/apps/list/1', {
             search_key: 'pkg_name',
             search_value: item.pkg_name,
             search_exact: true,
             page_size: 1,
             // 只补一个图标，取简略信息即可
             detail: false
           });
           const detail = detailRes.data?.data?.[0];
           if (detail && detail.icon_url) {
             return { ...item, icon_url: detail.icon_url };
           }
         } catch (e) {
           // ignore
         }
      }
      return item;
    }));

    chartData.value = appsWithIcons;
    initChart();
  } catch (error) {
    console.error('Failed to fetch non-huawei download rank:', error);
  } finally {
    loading.value = false;
  }
};

watch(pageSize, () => {
  void fetchData();
});

watch(category, (value) => {
  if (value !== props.category) emit('update:category', value);
});
watch(
  () => props.category,
  (value) => {
    if (value === category.value) return;
    category.value = value;
    void fetchData();
  }
);

const handleResize = () => {
  if (viewMode.value !== 'chart' || !chartRef.value) return;
  const el = chartRef.value;
  if (!el.clientWidth || !el.clientHeight) return;
  if (!chartInstance) {
    initChart();
    return;
  }
  chartInstance.resize();
  syncChartIconSize();
};

let resizeObserver: ResizeObserver | null = null;
let observedEl: HTMLElement | null = null;

const ensureResizeObserver = () => {
  const el = chartRef.value;
  if (!el || el === observedEl) return;
  resizeObserver?.disconnect();
  if (!resizeObserver) resizeObserver = new ResizeObserver(handleResize);
  resizeObserver.observe(el);
  observedEl = el;
};

// 切换视图时释放图表实例。
watch(viewMode, async (mode) => {
  if (mode === 'chart') {
    await nextTick();
    initChart();
  } else {
    disposeChart();
  }
});

onMounted(() => {
  fetchData();
  loadCategories();
  window.addEventListener('resize', handleResize);
  ensureResizeObserver();
});

onUnmounted(() => {
  window.removeEventListener('resize', handleResize);
  if (resizeObserver) {
    resizeObserver.disconnect();
    resizeObserver = null;
  }
  observedEl = null;
  disposeChart();
});
</script>

<style scoped>
.chart-card {
  margin-bottom: 20px;
}

.chart-card.is-list-view :deep(.el-card__body) {
  padding-bottom: 0;
}
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  height: 32px;
}
.header-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.header-filters {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.card-title {
  white-space: nowrap;
}
@media (max-width: 768px) {
  .card-header {
    height: auto;
    row-gap: 8px;
  }

  .card-header {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    column-gap: 8px;
    row-gap: 6px;
  }
  .header-left {
    display: contents;
  }
  .card-title {
    grid-area: 1 / 1 / 2 / 2;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .controls {
    grid-area: 1 / 2 / 2 / 3;
    justify-self: end;
    margin-left: 0;
  }
  .header-filters {
    grid-area: 2 / 1 / 3 / 3;
    min-width: 0;
  }
}
.controls {
  display: flex;
  align-items: center;
  gap: 8px;
}
.view-toggle {
  width: 24px;
  height: 24px;
  padding: 0;
}
.rank-more {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 100%;
  margin-top: 6px;
  padding: 10px 2px;
  border: 0;
  border-top: 1px solid var(--el-border-color-lighter);
  background: transparent;
  color: var(--el-text-color-regular);
  font-size: 12px;
  line-height: 1;
  cursor: pointer;
  transition: color 0.2s ease;
}

.rank-more > span {
  line-height: 1;
}

.rank-more:hover {
  color: var(--el-color-primary);
}

.chart-box {
  width: 100%;
  height: 300px;
}

/* 图表骨架样式见 styles/skeleton.css */

.cursor-pointer {
  cursor: pointer;
}

.title-link {
  cursor: pointer;
  transition: color 0.3s;
}

.title-link:hover {
  color: var(--el-color-primary);
}
</style>
