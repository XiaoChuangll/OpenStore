<template>
  <div class="site-stats-view">
    <AdminPageHeader :embedded="embedded" title="网站统计" />

    <AdminSection title="访问概览" head-wrap>
      <template #meta>
        <span class="report-meta" :title="data?.directory || ''">
          {{ reportMeta || '正在读取网站统计数据' }}
        </span>
      </template>
      <template #actions>
        <el-select
          v-model="host"
          size="small"
          class="host-select"
          :disabled="loading"
          placeholder="全部站点"
          @change="handleFilterChange"
        >
          <el-option label="全部站点" value="" />
          <el-option
            v-for="item in hostOptions"
            :key="item.name"
            :label="`${item.name}（${formatCount(item.count)}）`"
            :value="item.name"
          />
        </el-select>
        <el-radio-group
          v-model="range"
          size="small"
          :disabled="loading"
          @change="handleFilterChange"
        >
          <el-radio-button
            v-for="option in RANGE_OPTIONS"
            :key="option.value"
            :value="option.value"
          >
            {{ option.label }}
          </el-radio-button>
        </el-radio-group>
        <el-button size="small" :icon="Refresh" :loading="loading" @click="loadReport(true)">
          刷新
        </el-button>
      </template>

      <div v-loading="loading && !!data" class="stats-body">
        <div v-if="error" class="stats-state">
          <el-empty :description="error" :image-size="72">
            <el-button size="small" :icon="Refresh" @click="loadReport(true)">重新加载</el-button>
          </el-empty>
        </div>

        <div v-else-if="data && !data.available" class="stats-state">
          <el-empty :description="data.error || '无法读取网站统计数据'" :image-size="72">
            <p class="state-hint">请确认 {{ data.directory || 'bt_site_total 数据目录' }} 存在且数据库可读取</p>
          </el-empty>
        </div>

        <div v-else-if="data && !data.pv" class="stats-state">
          <el-empty description="当前时间范围内没有访问数据" :image-size="72" />
        </div>

        <template v-else-if="data">
          <div class="metric-grid">
            <div
              v-for="metric in metrics"
              :key="metric.key"
              class="metric-card"
              :class="`tone-${metric.tone}`"
            >
              <div class="metric-icon">
                <el-icon><component :is="metric.icon" /></el-icon>
              </div>
              <div class="metric-copy">
                <span class="metric-label">{{ metric.label }}</span>
                <strong class="metric-value">{{ metric.value }}</strong>
                <span class="metric-hint">{{ metric.hint }}</span>
              </div>
            </div>
          </div>

          <div class="analysis-grid">
            <article class="analysis-panel trend-panel">
              <header class="panel-head">
                <div>
                  <h4>访问趋势</h4>
                  <span>{{ trendHint }}</span>
                </div>
                <span class="panel-note">{{ data.host || '全部站点' }}</span>
              </header>
              <div ref="trendRef" class="trend-chart"></div>
            </article>

            <article class="analysis-panel browser-panel">
              <header class="panel-head">
                <div>
                  <h4>浏览器分布</h4>
                  <span>按页面访问事件统计</span>
                </div>
              </header>
              <div class="browser-layout">
                <div ref="browserRef" class="browser-chart"></div>
                <ul class="browser-legend">
                  <li
                    v-for="item in browserLegend"
                    :key="item.name"
                    :title="`${item.name}：${formatCount(item.count)} 次`"
                  >
                    <i :style="{ backgroundColor: item.color }"></i>
                    <span class="legend-name">{{ item.name }}</span>
                    <span class="legend-value">{{ item.percent }}%</span>
                  </li>
                </ul>
              </div>
            </article>
          </div>

          <SiteStatsBreakdown :report="data" />

          <p class="scope-note">
            统计口径：PV、UV、访问来源和客户端环境来自 bt_site_total 的页面访问事件；性能指标取 event_type=5 的 P75 值。
          </p>
        </template>

        <div v-else class="stats-skeleton" aria-hidden="true">
          <div class="skeleton-metrics">
            <span v-for="i in 6" :key="`metric-sk-${i}`"></span>
          </div>
          <div class="skeleton-charts">
            <span></span>
            <span></span>
          </div>
        </div>
      </div>
    </AdminSection>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import * as echarts from 'echarts';
import {
  ChatLineRound,
  Connection,
  Odometer,
  Refresh,
  Timer,
  User,
  View,
} from '@element-plus/icons-vue';
import AdminPageHeader from '../../components/admin/AdminPageHeader.vue';
import AdminSection from '../../components/admin/AdminSection.vue';
import SiteStatsBreakdown from '../../components/admin/SiteStatsBreakdown.vue';
import {
  getSiteStatsReport,
  type SiteStatsRange,
  type SiteStatsReport,
} from '../../services/admin';
import { useThemeStore } from '../../stores/theme';
import { cssVar } from '../../utils/chart-theme';

defineOptions({ name: 'SiteStatsView' });

const props = defineProps<{ embedded?: boolean }>();
const embedded = props.embedded === true;

const RANGE_OPTIONS: Array<{ value: SiteStatsRange; label: string }> = [
  { value: 'today', label: '今日' },
  { value: '7d', label: '近 7 天' },
  { value: '30d', label: '近 30 天' },
  { value: 'all', label: '全部' },
];

const range = ref<SiteStatsRange>('7d');
const host = ref('');
const data = ref<SiteStatsReport | null>(null);
const loading = ref(false);
const error = ref('');
const themeStore = useThemeStore();

const trendRef = ref<HTMLElement | null>(null);
const browserRef = ref<HTMLElement | null>(null);
let trendChart: echarts.ECharts | null = null;
let browserChart: echarts.ECharts | null = null;
let resizeObserver: ResizeObserver | null = null;
let requestId = 0;

const formatCount = (value: number) => Math.max(0, Number(value) || 0).toLocaleString('zh-CN');
const formatDuration = (seconds: number) => {
  const value = Math.max(0, Number(seconds) || 0);
  if (value < 60) return `${Number(value.toFixed(1))}s`;
  const minutes = Math.floor(value / 60);
  const rest = Math.round(value % 60);
  return `${minutes}m${rest ? `${String(rest).padStart(2, '0')}s` : ''}`;
};

const hostOptions = computed(() => data.value?.hosts || []);
const reportMeta = computed(() => {
  const current = data.value;
  if (!current) return '';
  if (!current.available) return current.directory || '网站统计不可用';
  const scope = current.startDate
    ? current.startDate === current.endDate
      ? current.startDate
      : `${current.startDate} ~ ${current.endDate}`
    : '全部时间';
  const update = current.lastEventAt ? ` · 更新至 ${current.lastEventAt}` : '';
  const source = current.sourceMode === 'snapshot' ? ' · 快照读取' : ' · 数据库读取';
  return `${scope}${update}${source}`;
});

const metrics = computed(() => {
  const current = data.value;
  if (!current) return [];
  const pagesPerVisitor = current.uv ? (current.pv / current.uv).toFixed(1) : '0';
  const pagesPerSession = current.sessions ? (current.pv / current.sessions).toFixed(1) : '0';
  const topCountry = current.topCountries[0]?.name || '未知地区';
  return [
    {
      key: 'pv',
      label: '浏览量 PV',
      value: formatCount(current.pv),
      hint: '页面浏览事件',
      icon: View,
      tone: 'primary',
    },
    {
      key: 'uv',
      label: '独立访客 UV',
      value: formatCount(current.uv),
      hint: `人均 ${pagesPerVisitor} 页`,
      icon: User,
      tone: 'success',
    },
    {
      key: 'ip',
      label: '独立 IP',
      value: formatCount(current.ipCount),
      hint: `主要来自 ${topCountry}`,
      icon: Connection,
      tone: 'warning',
    },
    {
      key: 'sessions',
      label: '会话数',
      value: formatCount(current.sessions),
      hint: `每次 ${pagesPerSession} 页`,
      icon: ChatLineRound,
      tone: 'info',
    },
    {
      key: 'bounce',
      label: '跳出率',
      value: `${current.bounceRate.toFixed(1)}%`,
      hint: '仅浏览 1 页的会话',
      icon: Odometer,
      tone: 'danger',
    },
    {
      key: 'duration',
      label: '平均停留',
      value: formatDuration(current.avgDuration),
      hint: '已记录停留的页面',
      icon: Timer,
      tone: 'purple',
    },
  ];
});

const browserPalette = computed(() =>
  themeStore.isDark
    ? ['#4f86f7', '#55b685', '#e6a23c', '#d96b7b', '#8b7cf6', '#39a8b8', '#c49a58', '#677488']
    : ['#409eff', '#52a777', '#d99a2b', '#d85c6d', '#7e6de8', '#3197a6', '#b78843', '#86909c']
);

const browserLegend = computed(() => {
  const source = data.value?.topBrowsers || [];
  const head = source.slice(0, 6);
  const rest = source.slice(6).reduce((sum, item) => sum + item.count, 0);
  const items = rest > 0 ? [...head, { name: '其余浏览器', count: rest }] : [...head];
  const pv = data.value?.pv || 0;
  return items.map((item, index) => ({
    ...item,
    color: browserPalette.value[index % browserPalette.value.length],
    percent: pv ? ((item.count / pv) * 100).toFixed(1) : '0.0',
  }));
});

const trendHint = computed(() =>
  data.value?.trendGranularity === 'hour'
    ? '今日按小时统计 PV 与 UV'
    : '页面浏览量 PV 与独立访客 UV'
);

const parseColor = (input: string) => {
  const value = String(input || '').trim();
  if (value.startsWith('#')) {
    let hex = value.slice(1);
    if (hex.length === 3) hex = hex.split('').map((part) => part + part).join('');
    if (/^[0-9a-f]{6}$/i.test(hex)) {
      return {
        r: parseInt(hex.slice(0, 2), 16),
        g: parseInt(hex.slice(2, 4), 16),
        b: parseInt(hex.slice(4, 6), 16),
      };
    }
  }
  const matched = value.match(/rgba?\(([^)]+)\)/i);
  if (matched) {
    const parts = matched[1].split(/[,\s/]+/).map(Number);
    if (parts.length >= 3 && parts.slice(0, 3).every(Number.isFinite)) {
      return { r: parts[0], g: parts[1], b: parts[2] };
    }
  }
  return { r: 64, g: 158, b: 255 };
};
const withAlpha = (color: string, alpha: number) => {
  const { r, g, b } = parseColor(color);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

const chartColors = () => ({
  text: cssVar('--el-text-color-secondary', '#909399'),
  textStrong: cssVar('--el-text-color-primary', '#303133'),
  line: cssVar('--el-border-color-lighter', '#ebeef5'),
  primary: cssVar('--el-color-primary', '#409eff'),
  success: cssVar('--el-color-success', '#67c23a'),
  tooltipBg: cssVar('--el-bg-color-overlay', '#ffffff'),
});

const disposeCharts = () => {
  trendChart?.dispose();
  browserChart?.dispose();
  trendChart = null;
  browserChart = null;
};

const renderTrend = () => {
  if (!trendRef.value || !data.value?.trend.length) return;
  const colors = chartColors();
  if (!trendChart) {
    trendChart = echarts.init(trendRef.value, themeStore.isDark ? 'dark' : undefined);
  }

  const hourly = data.value.trendGranularity === 'hour';
  const dates = data.value.trend.map((item) =>
    hourly ? item.date : item.date.slice(5)
  );
  const pv = data.value.trend.map((item) => item.pv);
  const uv = data.value.trend.map((item) => item.uv);
  const showSymbol = hourly || data.value.trend.length <= 12;

  trendChart.setOption(
    {
      backgroundColor: 'transparent',
      animationDuration: 360,
      tooltip: {
        trigger: 'axis',
        backgroundColor: colors.tooltipBg,
        borderColor: colors.line,
        textStyle: { color: colors.textStrong, fontSize: 12 },
      },
      legend: {
        data: ['浏览量 PV', '独立访客 UV'],
        top: 0,
        right: 0,
        icon: 'roundRect',
        itemWidth: 9,
        itemHeight: 9,
        textStyle: { color: colors.text, fontSize: 11 },
      },
      grid: { left: 8, right: 12, top: 34, bottom: 6, containLabel: true },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: dates,
        axisTick: { show: false },
        axisLine: { lineStyle: { color: colors.line } },
        axisLabel: {
          color: colors.text,
          fontSize: 10,
          hideOverlap: true,
          interval: hourly && dates.length > 12 ? 1 : 'auto',
        },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        splitLine: { lineStyle: { color: colors.line, type: 'dashed' } },
        axisLabel: { color: colors.text, fontSize: 10 },
      },
      series: [
        {
          name: '浏览量 PV',
          type: 'line',
          smooth: true,
          showSymbol,
          symbolSize: 6,
          lineStyle: { width: 2.2, color: colors.primary },
          itemStyle: { color: colors.primary },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: withAlpha(colors.primary, 0.28) },
              { offset: 1, color: withAlpha(colors.primary, 0.02) },
            ]),
          },
          data: pv,
        },
        {
          name: '独立访客 UV',
          type: 'line',
          smooth: true,
          showSymbol,
          symbolSize: 5,
          lineStyle: { width: 1.8, color: colors.success },
          itemStyle: { color: colors.success },
          data: uv,
        },
      ],
    },
    true
  );
};

const renderBrowsers = () => {
  if (!browserRef.value || !browserLegend.value.length) return;
  const colors = chartColors();
  if (!browserChart) {
    browserChart = echarts.init(browserRef.value, themeStore.isDark ? 'dark' : undefined);
  }
  const segments = browserLegend.value;
  const top = segments[0];
  const topPercent = data.value?.pv ? Math.round((top.count / data.value.pv) * 100) : 0;

  browserChart.setOption(
    {
      backgroundColor: 'transparent',
      animationDuration: 360,
      tooltip: {
        trigger: 'item',
        backgroundColor: colors.tooltipBg,
        borderColor: colors.line,
        textStyle: { color: colors.textStrong, fontSize: 12 },
        formatter: (params: any) =>
          `${params.name}<br/>${formatCount(Number(params.value || 0))} 次（${params.percent}%）`,
      },
      title: {
        text: `${topPercent}%`,
        subtext: top.name,
        left: 'center',
        top: 'middle',
        itemGap: 3,
        textStyle: { color: colors.textStrong, fontSize: 17, fontWeight: 650 },
        subtextStyle: { color: colors.text, fontSize: 10.5 },
      },
      series: [
        {
          type: 'pie',
          radius: ['55%', '78%'],
          center: ['50%', '50%'],
          minAngle: 3,
          label: { show: false },
          labelLine: { show: false },
          itemStyle: { borderColor: 'transparent', borderWidth: 2 },
          emphasis: { scale: true, scaleSize: 4 },
          data: segments.map((item) => ({
            name: item.name,
            value: item.count,
            itemStyle: { color: item.color },
          })),
        },
      ],
    },
    true
  );
};

const observeCharts = () => {
  if (!resizeObserver) return;
  resizeObserver.disconnect();
  if (trendRef.value) resizeObserver.observe(trendRef.value);
  if (browserRef.value) resizeObserver.observe(browserRef.value);
};

const loadReport = async (force = false) => {
  const currentRequest = ++requestId;
  loading.value = true;
  error.value = '';
  try {
    const result = await getSiteStatsReport(range.value, host.value, force);
    if (currentRequest !== requestId) return;
    data.value = result;
    if (!result.available || !result.pv) {
      disposeCharts();
      return;
    }
    await nextTick();
    if (currentRequest !== requestId) return;
    renderTrend();
    renderBrowsers();
    observeCharts();
  } catch (cause) {
    if (currentRequest !== requestId) return;
    console.error('Failed to load site stats:', cause);
    data.value = null;
    error.value = '读取网站统计数据失败';
    disposeCharts();
  } finally {
    if (currentRequest === requestId) loading.value = false;
  }
};

const handleFilterChange = () => {
  void loadReport(false);
};

watch(
  () => themeStore.isDark,
  async () => {
    disposeCharts();
    if (!data.value?.available || !data.value.pv) return;
    await nextTick();
    renderTrend();
    renderBrowsers();
    observeCharts();
  }
);

const handleWindowResize = () => {
  trendChart?.resize();
  browserChart?.resize();
};

onMounted(() => {
  resizeObserver = new ResizeObserver(handleWindowResize);
  window.addEventListener('resize', handleWindowResize);
  void loadReport();
});

onBeforeUnmount(() => {
  requestId += 1;
  resizeObserver?.disconnect();
  window.removeEventListener('resize', handleWindowResize);
  disposeCharts();
});
</script>

<style scoped>
.host-select {
  width: 190px;
}

.report-meta {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-secondary);
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
}

.stats-body {
  position: relative;
  min-height: 120px;
}

.stats-state {
  padding: 16px 0;
}

.state-hint {
  margin: 0;
  color: var(--el-text-color-placeholder);
  font-size: 12px;
  text-align: center;
  overflow-wrap: anywhere;
}

.metric-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 10px;
}

.metric-card {
  --metric-color: var(--el-color-primary);
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  padding: 13px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 11px;
  background: var(--el-fill-color-extra-light);
}

.metric-card.tone-primary { --metric-color: var(--el-color-primary); }
.metric-card.tone-success { --metric-color: var(--el-color-success); }
.metric-card.tone-warning { --metric-color: var(--el-color-warning); }
.metric-card.tone-info { --metric-color: #39a8b8; }
.metric-card.tone-danger { --metric-color: var(--el-color-danger); }
.metric-card.tone-purple { --metric-color: #8b7cf6; }

.metric-icon {
  display: grid;
  flex: 0 0 auto;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--metric-color) 12%, transparent);
  color: var(--metric-color);
  font-size: 19px;
}

.metric-copy {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.metric-label {
  color: var(--el-text-color-secondary);
  font-size: 11.5px;
}

.metric-value {
  margin: 1px 0;
  color: var(--el-text-color-primary);
  font-size: 22px;
  font-weight: 700;
  line-height: 1.25;
  font-variant-numeric: tabular-nums;
}

.metric-hint {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-placeholder);
  font-size: 10.5px;
}

.analysis-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.75fr) minmax(290px, 1fr);
  gap: 12px;
  margin-top: 12px;
}

.analysis-panel {
  min-width: 0;
  padding: 14px 15px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 11px;
  background: var(--el-fill-color-extra-light);
}

.panel-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}

.panel-head h4 {
  margin: 0;
  color: var(--el-text-color-primary);
  font-size: 13px;
  font-weight: 650;
  line-height: 1.35;
}

.panel-head span {
  display: block;
  margin-top: 2px;
  color: var(--el-text-color-placeholder);
  font-size: 10.5px;
  font-weight: 400;
}

.panel-head .panel-note {
  flex: 0 0 auto;
  margin: 0;
  color: var(--el-text-color-secondary);
  font-size: 11px;
}

.trend-chart {
  width: 100%;
  height: 252px;
}

.browser-layout {
  display: grid;
  grid-template-columns: minmax(128px, 0.85fr) minmax(120px, 1fr);
  gap: 8px;
  align-items: center;
}

.browser-chart {
  width: 100%;
  height: 194px;
}

.browser-legend {
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-width: 0;
  margin: 0;
  padding: 0;
  list-style: none;
}

.browser-legend li {
  display: grid;
  grid-template-columns: 8px minmax(0, 1fr) auto;
  gap: 6px;
  align-items: center;
  min-width: 0;
  color: var(--el-text-color-regular);
  font-size: 11px;
}

.browser-legend i {
  width: 8px;
  height: 8px;
  border-radius: 2px;
}

.legend-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.legend-value {
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;
}

.scope-note {
  margin: 12px 0 0;
  color: var(--el-text-color-placeholder);
  font-size: 11px;
  line-height: 1.6;
}

.stats-skeleton {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.skeleton-metrics {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 10px;
}

.skeleton-charts {
  display: grid;
  grid-template-columns: minmax(0, 1.75fr) minmax(280px, 1fr);
  gap: 12px;
}

.skeleton-metrics span,
.skeleton-charts span {
  display: block;
  border-radius: 11px;
  background: var(--el-fill-color);
  animation: stats-pulse 1.4s ease-in-out infinite;
}

.skeleton-metrics span {
  height: 78px;
}

.skeleton-charts span {
  height: 300px;
}

@keyframes stats-pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.45;
  }
}

@media (max-width: 1180px) {
  .metric-grid,
  .skeleton-metrics {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .analysis-grid,
  .skeleton-charts {
    grid-template-columns: minmax(0, 1fr);
  }

}

@media (max-width: 760px) {
  .site-stats-view :deep(.section-card) {
    padding: 14px 12px;
  }

  .site-stats-view :deep(.section-head) {
    gap: 10px;
    margin-bottom: 10px;
    padding-bottom: 10px;
  }

  .site-stats-view :deep(.section-left) {
    width: 100%;
  }

  .site-stats-view :deep(.section-actions) {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 8px;
    width: 100%;
    max-width: 100%;
    align-items: center;
  }

  .site-stats-view :deep(.section-actions .el-radio-group) {
    grid-row: 2;
    grid-column: 1 / -1;
    display: flex;
    width: 100%;
    max-width: 100%;
    flex-wrap: nowrap;
    gap: 10px;
  }

  .site-stats-view :deep(.section-actions .el-radio-button) {
    flex: 1 1 0;
    min-width: 0;
    margin: 0;
  }

  .site-stats-view :deep(.section-actions .el-radio-button__inner) {
    width: 100%;
    margin-left: 0 !important;
    padding-right: 6px;
    padding-left: 6px;
    box-sizing: border-box;
  }

  .site-stats-view :deep(.section-actions > .el-button) {
    grid-row: 1;
    grid-column: 2;
    margin-left: 0;
  }

  .report-meta {
    width: 100%;
    overflow: visible;
    white-space: normal;
    text-overflow: clip;
    line-height: 1.45;
  }

  .host-select {
    grid-row: 1;
    grid-column: 1;
    width: 100%;
  }

  .metric-grid,
  .skeleton-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .trend-chart {
    height: 224px;
  }
}

@media (max-width: 520px) {
  .site-stats-view :deep(.section-actions .el-radio-button__inner) {
    padding-right: 4px;
    padding-left: 4px;
  }

  .metric-card {
    gap: 8px;
    padding: 11px;
  }

  .metric-icon {
    width: 32px;
    height: 32px;
    font-size: 16px;
  }

  .metric-label {
    font-size: 11px;
  }

  .metric-value {
    font-size: 20px;
  }

  .metric-hint {
    font-size: 9.5px;
  }

  .browser-layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .browser-chart {
    height: 184px;
  }

  .browser-legend {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 7px 12px;
  }
}

@media (max-width: 340px) {
  .metric-grid,
  .skeleton-metrics {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
