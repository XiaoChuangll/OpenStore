<template>
  <el-card class="chart-card" :class="{ 'is-list-view': viewMode === 'list' }" shadow="hover">
    <template #header>
      <div class="card-header">
        <div class="header-left">
          <span class="card-title" :class="{ 'title-link': route.path !== '/rank/growth' }" @click="goToRank">应用下载增长对比</span>
          <MaintenanceTag />
          <el-select v-if="!hideFilters" v-model="pageSize" size="small" :style="{ width: selectWidthOf(PAGE_SIZE_LABELS) }">
            <el-option label="10条" :value="10" />
            <el-option label="20条" :value="20" />
            <el-option label="30条" :value="30" />
            <el-option label="50条" :value="50" />
          </el-select>
        </div>
        <div class="controls">
          <el-select v-if="!hideFilters" v-model="timeRange" size="small" class="time-select" :style="{ width: selectWidthOf(TIME_LABELS) }">
            <el-option label="最近1天" :value="1" />
            <el-option label="最近7天" :value="7" />
            <el-option label="最近30天" :value="30" />
          </el-select>
          <el-select v-if="!hideFilters" v-model="metricType" size="small" class="metric-select" :style="{ width: selectWidthOf(METRIC_LABELS) }">
            <el-option label="下载增长量" value="increase" />
            <el-option label="增长前下载量" value="prior" />
            <el-option label="增长后下载量" value="current" />
          </el-select>
          <!-- 图表 / 排名条 切换，默认图表 -->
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
        <RankBarList :rows="visibleRows" :tone="listTone" @select="openApp" />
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
import MaintenanceTag from './MaintenanceTag.vue';
import { animateHeightChange } from '../utils/collapse-animate';
import { hmApi } from '../services/hm-api';
import { selectWidthOf } from '../utils/select-width';
import {
  getChartIconOffset,
  getChartIconSize,
  getVisibleCategoryCount,
  type ChartDataZoomState
} from '../utils/chart-icon-size';

/** 下拉框宽度按最长选项计算 */
const PAGE_SIZE_LABELS = ['10条', '20条', '30条', '50条'];
const TIME_LABELS = ['最近1天', '最近7天', '最近30天'];
const METRIC_LABELS = ['下载增长量', '增长前下载量', '增长后下载量'];

const props = withDefaults(
  defineProps<{
    pageSize?: number;
    timeRange?: number;
    metricType?: string;
    hideFilters?: boolean;
  }>(),
  { hideFilters: false }
);
const emit = defineEmits<{
  'update:pageSize': [value: number];
  'update:timeRange': [value: number];
  'update:metricType': [value: string];
}>();

const router = useRouter();
const route = useRoute();
const chartRef = ref<HTMLElement | null>(null);
let chartInstance: echarts.ECharts | null = null;

const internalTimeRange = ref(30);
const internalPageSize = ref(30);
const internalMetricType = ref('increase');
const timeRange = computed({
  get: () => props.timeRange ?? internalTimeRange.value,
  set: (value: number) => {
    internalTimeRange.value = value;
    emit('update:timeRange', value);
  }
});
const pageSize = computed({
  get: () => props.pageSize ?? internalPageSize.value,
  set: (value: number) => {
    internalPageSize.value = value;
    emit('update:pageSize', value);
  }
});
const metricType = computed({
  get: () => props.metricType ?? internalMetricType.value,
  set: (value: string) => {
    internalMetricType.value = value;
    emit('update:metricType', value);
  }
});
const chartData = ref<any[]>([]);
const excludedPkgs = new Set<string>(['com.leisu.yuan']);

/* 默认展示横向排名条，可切换图表 */
const viewMode = ref<'list' | 'chart'>('list');
const toggleView = () => {
  viewMode.value = viewMode.value === 'list' ? 'chart' : 'list';
  if (viewMode.value === 'chart') initChart();
};

/** 排名条用的当前指标（跟图表上方那个下拉同一份数据） */
const listMetric = computed(() => {
  if (metricType.value === 'prior') return { key: 'prior' as const, color: '#fac858', tone: 'warning' as const };
  if (metricType.value === 'current') return { key: 'current' as const, color: '#5470c6', tone: 'primary' as const };
  return { key: 'increase' as const, color: '#91CC75', tone: 'success' as const };
});

const metricValueOf = (item: any) => {
  if (listMetric.value.key === 'prior') return item.prior_download_count || 0;
  if (listMetric.value.key === 'current') return item.current_download_count || item.download_count || 0;
  return item.download_increment || item.increase || 0;
};

const formatCount = (value: number) => {
  const n = Number(value) || 0;
  if (Math.abs(n) >= 1e8) return `${(n / 1e8).toFixed(1)}亿`;
  if (Math.abs(n) >= 1e4) return `${(n / 1e4).toFixed(1)}万`;
  return n.toLocaleString('zh-CN');
};

const listTone = computed(() => listMetric.value.tone);

/*
 * 折叠：默认只铺前 10 条，底部留一个「展开全部 N 条」，与总下载榜一致 ——
 * 名单长了在手机上要滑两屏多，看完想回到上面的图表得滑很久。
 */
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


const listRows = computed(() =>
  chartData.value
    .map((item: any) => ({
      key: item.pkg_name || item.name || item.app?.name,
      name: item.name || item.app?.name || '未知应用',
      icon: item.icon_url,
      value: metricValueOf(item) as number,
      // 小字用"增长量"做参照：看图时最关心的就是这批应用涨了多少
      sub:
        listMetric.value.key === 'increase'
          ? `共 ${formatCount(item.current_download_count || item.download_count || 0)}`
          : `+${formatCount(item.download_increment || item.increase || 0)}`,
      app_id: item.app_id
    }))
    .sort((a, b) => b.value - a.value)
);

const openApp = (row: { app_id?: string }) => {
  if (row?.app_id) router.push({ name: 'app-dashboard', query: { app_id: row.app_id } });
};

const goToRank = () => {
  if (route.path !== '/rank/growth') {
    router.push('/rank/growth');
  }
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
  const el = chartRef.value;
  if (viewMode.value !== 'chart' || !el) return;
  ensureResizeObserver();
  if (!el.clientWidth || !el.clientHeight) return;

  if (!chartInstance) {
    chartInstance = echarts.init(el);
    chartInstance.on('click', (params) => {
      const item = chartData.value[params.dataIndex];
      if (item?.app_id) {
        router.push({ name: 'app-dashboard', query: { app_id: item.app_id } });
      }
    });
    chartInstance.on('datazoom', scheduleChartIconSize);
  }

  if (!chartData.value.length) {
    chartInstance.clear();
    return;
  }
  
  const data = chartData.value;
  const names = data.map(item => item.name || item.app?.name || 'Unknown');
  const iconSize = getChartIconSize({
    chartWidth: el.clientWidth,
    totalCount: data.length,
    visibleCount: Math.min(10, data.length)
  });
  
  let values: number[] = [];
  let seriesName = '';
  let color = '';

  if (metricType.value === 'increase') {
    values = data.map(item => item.download_increment || item.increase || 0);
    seriesName = '增长量';
    color = '#91CC75';
  } else if (metricType.value === 'prior') {
    values = data.map(item => item.prior_download_count || 0);
    seriesName = '增长前下载量';
    color = '#fac858';
  } else {
    values = data.map(item => item.current_download_count || 0);
    seriesName = '增长后下载量';
    color = '#5470c6';
  }

  const option = {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' }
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
    yAxis: {
      type: 'value'
    },
    series: [
      {
        name: seriesName,
        type: 'bar',
        data: values,
        itemStyle: {
          color: color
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
        data: data.map((item, index) => ({
          value: values[index],
          symbol: item.icon_url ? 'image://' + item.icon_url : 'circle' 
        })),
        label: {
          show: false,
          position: 'top',
          distance: 5,
          formatter: function(params: any) {
             const val = params.value;
             if (val === undefined || val === null) return '';
             if (val > 100000000) return (val / 100000000).toFixed(1) + '亿';
             if (val > 10000) return (val / 10000).toFixed(0) + 'w';
             return val;
          },
          fontWeight: 'bold'
        }
      }
    ]
  };

  chartInstance.setOption(option, true);
  syncChartIconSize();
};

const loading = ref(false);

const updateChart = () => {
  initChart();
};

const fetchData = async () => {
  loading.value = true;
  try {
    let apps = [];
    try {
      const response = await hmApi.get<any>('/rankings/download_increase', {
        limit: pageSize.value,
        days: timeRange.value
      });
      apps = (response.data || []).filter((item: any) => {
        const pkg = item?.pkg_name || item?.app?.pkg_name || '';
        return !excludedPkgs.has(String(pkg));
      });
    } catch (e) {
      console.warn('Failed to fetch growth data, falling back to apps/list');
    }

    // Fallback if no data
    if (apps.length === 0) {
      const listResponse = await hmApi.get<any>('/apps/list/1', {
        page_size: 30,
        sort: 'download_count',
        desc: true,
        // 兜底列表要按下载量排序/展示，必须完整信息
        detail: true
      });
      // Adapt list data to growth data structure
      apps = (listResponse.data?.data || [])
        .filter((item: any) => {
          const pkg = item?.pkg_name || '';
          return !excludedPkgs.has(String(pkg));
        })
        .map((item: any) => ({
        ...item,
        current_download_count: item.download_count,
        prior_download_count: item.download_count,
        download_increment: 0,
        increase: 0
      }));
    }
    
    const topApps = apps.slice(0, 30);

    // Fetch details for icons
    const appsWithIcons = await Promise.all(topApps.map(async (item: any) => {
      try {
        if (item.pkg_name) {
           const detailRes = await hmApi.get<any>('/apps/list/1', {
             search_key: 'pkg_name',
             search_value: item.pkg_name,
             search_exact: true,
             page_size: 1,
             // 这里只是为了拿图标/ app_id，用简略信息就够了（完整信息一条要 4.5KB，这里最多 30 条）
             detail: false
           });
           const detail = detailRes.data?.data?.[0];
           if (detail) {
             return { 
               ...item, 
               icon_url: detail.icon_url || item.icon_url,
               app_id: detail.app_id || item.app_id
             };
           }
        }
      } catch (e) {
        console.warn('Failed to fetch detail for', item.name);
      }
      return item;
    }));

    chartData.value = appsWithIcons;
    initChart();
  } catch (error) {
    console.error('Failed to fetch growth data:', error);
  } finally {
    loading.value = false;
  }
};

const handleResize = () => {
  if (viewMode.value !== 'chart' || !chartRef.value?.clientWidth || !chartRef.value?.clientHeight) return;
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
  if (!el || el === observedEl || typeof ResizeObserver === 'undefined') return;
  resizeObserver?.disconnect();
  if (!resizeObserver) resizeObserver = new ResizeObserver(handleResize);
  resizeObserver.observe(el);
  observedEl = el;
};

watch(viewMode, async (mode) => {
  if (mode === 'chart') {
    await nextTick();
    ensureResizeObserver();
    initChart();
  } else {
    disposeChart();
    resizeObserver?.disconnect();
    observedEl = null;
  }
});

watch([pageSize, timeRange], () => {
  void fetchData();
});

watch(metricType, () => {
  if (viewMode.value === 'chart') updateChart();
});

onMounted(() => {
  fetchData();
  window.addEventListener('resize', handleResize);
});

onUnmounted(() => {
  window.removeEventListener('resize', handleResize);
  resizeObserver?.disconnect();
  resizeObserver = null;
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
.card-title {
  white-space: nowrap;
}
.controls {
  display: flex;
  align-items: center;
  gap: 8px;
}
.metric-select {
  margin-left: 10px;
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

@media (max-width: 768px) {
  /*
    这张卡有 3 个筛选框（条数 / 时间 / 指标），手机上塞不进标题那一行，
    所以整组换到第二行 —— 关键是"整组"，不能拆散成"跟着标题一个、剩下两个掉下去"。
    只有 1 个筛选框的卡片（总下载榜 / 非华为榜）就是标题 + 下拉同行。
  */
  .card-header {
    height: auto;
    row-gap: 8px;
  }

  .header-left {
    flex: 1 1 auto;
    gap: 8px;
  }

  .controls {
    flex: 1 1 100%;
    margin-left: 0;
    gap: 8px;
    flex-wrap: wrap;
  }

  .time-select,
  .metric-select {
    margin-left: 0;
  }
}

.title-link {
  cursor: pointer;
  transition: color 0.3s;
}

.title-link:hover {
  color: var(--el-color-primary);
}
</style>
