<template>
  <div class="report-panel">
    <div class="report-meta-row">
      <span v-if="reportMeta" class="report-meta">{{ reportMeta }}</span>
      <span v-else class="report-meta">正在加载日志统计</span>
    </div>

    <div v-loading="loading && !!data" class="report-body">
      <div v-if="error" class="report-state">
        <el-empty :description="error" :image-size="72">
          <el-button size="small" :icon="Refresh" @click="loadReport(true)">重新加载</el-button>
        </el-empty>
      </div>

      <div v-else-if="data && !data.available" class="report-state">
        <el-empty :description="data.error || '无法读取防护日志目录'" :image-size="72">
          <p class="state-hint">请确认 {{ data.directory || '日志目录' }} 存在且当前运行账号有读取权限</p>
        </el-empty>
      </div>

      <div v-else-if="data && !data.totalEntries" class="report-state">
        <el-empty description="当前时间范围内没有拦截日志" :image-size="72" />
      </div>

      <template v-else-if="data">
        <div v-if="data.truncated || data.invalidLines" class="report-notice">
          <span v-if="data.truncated">日志数据量较大，仅统计当前可用范围内的记录</span>
          <span v-if="data.invalidLines">忽略了 {{ formatCount(data.invalidLines) }} 条非标准日志行</span>
        </div>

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
              <strong class="metric-value">{{ formatCount(metric.value) }}</strong>
              <span class="metric-hint">{{ metric.hint }}</span>
            </div>
          </div>
        </div>

        <div class="analysis-grid">
          <article class="analysis-panel trend-panel">
            <header class="panel-head">
              <div>
                <h4>拦截趋势</h4>
                <span>拦截次数与独立来源 IP</span>
              </div>
              <span class="panel-note">{{ data.scannedFiles }} 个文件</span>
            </header>
            <div ref="trendRef" class="trend-chart"></div>
          </article>

          <article class="analysis-panel type-panel">
            <header class="panel-head">
              <div>
                <h4>攻击类型占比</h4>
                <span>按拦截规则类型统计</span>
              </div>
            </header>
            <div class="type-layout">
              <div ref="typeRef" class="type-chart"></div>
              <ul class="type-legend">
                <li v-for="item in typeLegend" :key="item.name" :title="item.name">
                  <i :style="{ backgroundColor: item.color }"></i>
                  <span class="legend-name">{{ item.name }}</span>
                  <span class="legend-value">{{ item.percent }}%</span>
                </li>
              </ul>
            </div>
          </article>
        </div>

        <BtwafBreakdown :report="data" />

        <article class="analysis-panel method-panel method-panel--wide">
          <header class="panel-head">
            <div>
              <h4>请求方法</h4>
              <span>攻击请求使用的 HTTP 方法</span>
            </div>
          </header>
          <div v-if="methodRows.length" class="method-list">
            <div v-for="item in methodRows" :key="item.name" class="method-item">
              <div class="method-line">
                <span class="method-name">{{ item.name }}</span>
                <span class="method-value">
                  {{ formatCount(item.count) }}
                  <small>{{ item.percent }}%</small>
                </span>
              </div>
              <div class="method-track">
                <i :style="{ width: `${item.percent}%`, backgroundColor: methodColor(item.name) }"></i>
              </div>
            </div>
          </div>
          <p v-else class="panel-empty">暂无请求方法数据</p>
        </article>

        <p class="scope-note">
          统计口径：仅包含 BTWAF 已拦截请求，不包含正常访问流量、响应状态码和带宽数据。
        </p>
      </template>

      <div v-else class="report-skeleton" aria-hidden="true">
        <div class="skeleton-metrics">
          <span v-for="i in 4" :key="`metric-sk-${i}`"></span>
        </div>
        <div class="skeleton-charts">
          <span></span>
          <span></span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import * as echarts from 'echarts';
import { CollectionTag, Connection, Link, Lock, Refresh } from '@element-plus/icons-vue';
import {
  getBtwafLogReport,
  type BtwafReport,
  type BtwafReportRange,
  type BtwafReportRankItem,
} from '../../services/admin';
import BtwafBreakdown from './BtwafBreakdown.vue';
import { useThemeStore } from '../../stores/theme';
import { cssVar } from '../../utils/chart-theme';

defineOptions({ name: 'BtwafReport' });

const props = defineProps<{ range: BtwafReportRange }>();
const emit = defineEmits<{
  (event: 'loading-change', value: boolean): void;
}>();

const data = ref<BtwafReport | null>(null);
const loading = ref(false);
const error = ref('');
const themeStore = useThemeStore();

const trendRef = ref<HTMLElement | null>(null);
const typeRef = ref<HTMLElement | null>(null);
let trendChart: echarts.ECharts | null = null;
let typeChart: echarts.ECharts | null = null;
let resizeObserver: ResizeObserver | null = null;
let requestId = 0;

const formatCount = (value: number) => {
  const safe = Math.max(0, Number(value) || 0);
  return safe.toLocaleString('zh-CN');
};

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

const reportMeta = computed(() => {
  const current = data.value;
  if (!current) return '';
  if (!current.available) return current.directory || '日志目录不可用';
  const scope =
    current.startDate && current.endDate
      ? current.startDate === current.endDate
        ? current.startDate
        : `${current.startDate} ~ ${current.endDate}`
      : '暂无日期范围';
  return `${scope} · ${current.scannedFiles} 个文件`;
});

const total = computed(() => data.value?.totalEntries || 0);

const metrics = computed(() => {
  const current = data.value;
  if (!current) return [];
  const topCountry = current.topCountries[0]?.name;
  return [
    {
      key: 'requests',
      label: '拦截请求',
      value: current.totalEntries,
      hint: `${current.scannedFiles} 个日志文件`,
      icon: Lock,
      tone: 'danger',
    },
    {
      key: 'ips',
      label: '独立来源 IP',
      value: current.uniqueIps,
      hint: topCountry ? `主要来源：${topCountry}` : '暂无来源地区',
      icon: Connection,
      tone: 'primary',
    },
    {
      key: 'paths',
      label: '攻击路径',
      value: current.uniquePaths,
      hint: `涉及 ${current.uniqueHosts} 个目标站点`,
      icon: Link,
      tone: 'warning',
    },
    {
      key: 'types',
      label: '攻击类型',
      value: current.typeCount,
      hint: `命中 ${current.ruleCount} 条规则`,
      icon: CollectionTag,
      tone: 'success',
    },
  ];
});

const typePalette = computed(() =>
  themeStore.isDark
    ? ['#4f86f7', '#55b685', '#e6a23c', '#d96b7b', '#8b7cf6', '#39a8b8', '#c49a58', '#677488']
    : ['#409eff', '#52a777', '#d99a2b', '#d85c6d', '#7e6de8', '#3197a6', '#b78843', '#86909c']
);

const typeLegend = computed(() => {
  const source = data.value?.typeDistribution || [];
  const head = source.slice(0, 6);
  const rest = source.slice(6).reduce((sum, item) => sum + item.count, 0);
  const items = rest > 0 ? [...head, { name: '其他类型', count: rest }] : [...head];
  return items.map((item, index) => ({
    ...item,
    color: typePalette.value[index % typePalette.value.length],
    percent: total.value ? ((item.count / total.value) * 100).toFixed(1) : '0.0',
  }));
});

const methodRows = computed<Array<BtwafReportRankItem & { percent: string }>>(() =>
  (data.value?.methodDistribution || []).map((item) => ({
    ...item,
    percent: total.value ? ((item.count / total.value) * 100).toFixed(1) : '0.0',
  }))
);

const methodColor = (method: string) => {
  const upper = String(method || '').toUpperCase();
  if (upper === 'GET') return cssVar('--el-color-success', '#67c23a');
  if (upper === 'POST') return cssVar('--el-color-warning', '#e6a23c');
  if (upper === 'PUT' || upper === 'PATCH') return '#8b7cf6';
  if (upper === 'DELETE') return cssVar('--el-color-danger', '#f56c6c');
  if (upper === 'HEAD') return cssVar('--el-color-primary', '#409eff');
  return cssVar('--el-text-color-placeholder', '#a8abb2');
};

const disposeCharts = () => {
  trendChart?.dispose();
  typeChart?.dispose();
  trendChart = null;
  typeChart = null;
};

const renderTrend = () => {
  if (!trendRef.value || !data.value?.trend.length) return;
  const colors = chartColors();
  if (!trendChart) {
    trendChart = echarts.init(trendRef.value, themeStore.isDark ? 'dark' : undefined);
  }

  const dates = data.value.trend.map((item) => item.date.slice(5));
  const counts = data.value.trend.map((item) => item.count);
  const uniqueIps = data.value.trend.map((item) => item.uniqueIps);
  const showSymbol = data.value.trend.length <= 12;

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
        data: ['拦截请求', '独立 IP'],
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
        axisLabel: { color: colors.text, fontSize: 10, hideOverlap: true },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        splitLine: { lineStyle: { color: colors.line, type: 'dashed' } },
        axisLabel: { color: colors.text, fontSize: 10 },
      },
      series: [
        {
          name: '拦截请求',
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
          data: counts,
        },
        {
          name: '独立 IP',
          type: 'line',
          smooth: true,
          showSymbol,
          symbolSize: 5,
          lineStyle: { width: 1.8, color: colors.success },
          itemStyle: { color: colors.success },
          data: uniqueIps,
        },
      ],
    },
    true
  );
};

const renderTypes = () => {
  if (!typeRef.value || !typeLegend.value.length) return;
  const colors = chartColors();
  if (!typeChart) {
    typeChart = echarts.init(typeRef.value, themeStore.isDark ? 'dark' : undefined);
  }

  const segments = typeLegend.value;
  const top = segments[0];
  const topPercent = total.value ? Math.round((top.count / total.value) * 100) : 0;

  typeChart.setOption(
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
  if (typeRef.value) resizeObserver.observe(typeRef.value);
};

const loadReport = async (force = false) => {
  const currentRequest = ++requestId;
  loading.value = true;
  emit('loading-change', true);
  error.value = '';
  try {
    const result = await getBtwafLogReport(props.range, force);
    if (currentRequest !== requestId) return;
    data.value = result;
    if (!result.available || !result.totalEntries) {
      disposeCharts();
      return;
    }
    await nextTick();
    if (currentRequest !== requestId) return;
    renderTrend();
    renderTypes();
    observeCharts();
  } catch (cause) {
    if (currentRequest !== requestId) return;
    console.error('Failed to load BTWAF report:', cause);
    data.value = null;
    error.value = '生成 BTWAF 报表失败';
    disposeCharts();
  } finally {
    if (currentRequest === requestId) {
      loading.value = false;
      emit('loading-change', false);
    }
  }
};

watch(
  () => props.range,
  () => {
    void loadReport(false);
  }
);

watch(
  () => themeStore.isDark,
  async () => {
    disposeCharts();
    if (!data.value?.available || !data.value.totalEntries) return;
    await nextTick();
    renderTrend();
    renderTypes();
    observeCharts();
  }
);

const handleWindowResize = () => {
  trendChart?.resize();
  typeChart?.resize();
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

defineExpose({
  reload: () => loadReport(true),
});
</script>

<style scoped>
.report-panel {
  min-width: 0;
}

.report-meta-row {
  display: flex;
  align-items: center;
  min-height: 18px;
  margin-bottom: 14px;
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

.report-body {
  position: relative;
  min-height: 120px;
}

.report-state {
  padding: 16px 0;
}

.state-hint {
  margin: 0;
  color: var(--el-text-color-placeholder);
  font-size: 12px;
  text-align: center;
  overflow-wrap: anywhere;
}

.report-notice {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 18px;
  margin-bottom: 12px;
  padding: 8px 11px;
  border: 1px solid color-mix(in srgb, var(--el-color-warning) 28%, var(--el-border-color-lighter));
  border-radius: 8px;
  background: color-mix(in srgb, var(--el-color-warning) 8%, transparent);
  color: var(--el-color-warning);
  font-size: 11.5px;
}

.metric-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.metric-card {
  --metric-color: var(--el-color-primary);
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  padding: 15px 16px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 11px;
  background: var(--el-fill-color-extra-light);
}

.metric-card.tone-danger { --metric-color: var(--el-color-danger); }
.metric-card.tone-primary { --metric-color: var(--el-color-primary); }
.metric-card.tone-warning { --metric-color: var(--el-color-warning); }
.metric-card.tone-success { --metric-color: var(--el-color-success); }

.metric-icon {
  display: grid;
  flex: 0 0 auto;
  place-items: center;
  width: 42px;
  height: 42px;
  border-radius: 11px;
  background: color-mix(in srgb, var(--metric-color) 12%, transparent);
  color: var(--metric-color);
  font-size: 20px;
}

.metric-copy {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.metric-label {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.metric-value {
  margin: 1px 0 2px;
  color: var(--el-text-color-primary);
  font-size: 25px;
  font-weight: 700;
  line-height: 1.25;
  font-variant-numeric: tabular-nums;
}

.metric-hint {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-placeholder);
  font-size: 11px;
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
  font-variant-numeric: tabular-nums;
}

.trend-chart {
  width: 100%;
  height: 252px;
}

.type-layout {
  display: grid;
  grid-template-columns: minmax(128px, 0.85fr) minmax(120px, 1fr);
  gap: 8px;
  align-items: center;
}

.type-chart {
  width: 100%;
  height: 194px;
}

.type-legend {
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-width: 0;
  margin: 0;
  padding: 0;
  list-style: none;
}

.type-legend li {
  display: grid;
  grid-template-columns: 8px minmax(0, 1fr) auto;
  gap: 6px;
  align-items: center;
  min-width: 0;
  color: var(--el-text-color-regular);
  font-size: 11px;
}

.type-legend i {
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

.method-line {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.method-track {
  height: 4px;
  margin-top: 5px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--el-fill-color);
}

.method-track i {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--el-color-primary);
}

.method-panel--wide {
  margin-top: 12px;
}

.method-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.method-panel--wide .method-list {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px 24px;
}

.method-line {
  align-items: center;
}

.method-name {
  color: var(--el-text-color-primary);
  font-size: 12px;
  font-weight: 650;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

.method-value {
  color: var(--el-text-color-regular);
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
}

.method-value small {
  margin-left: 5px;
  color: var(--el-text-color-placeholder);
  font-size: 10px;
}

.method-track {
  height: 6px;
  margin-top: 6px;
}

.panel-empty {
  margin: 28px 0;
  color: var(--el-text-color-placeholder);
  font-size: 12px;
  text-align: center;
}

.scope-note {
  margin: 12px 0 0;
  color: var(--el-text-color-placeholder);
  font-size: 11px;
  line-height: 1.6;
}

.report-skeleton {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.skeleton-metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.skeleton-metrics span,
.skeleton-charts span {
  display: block;
  border-radius: 11px;
  background: var(--el-fill-color);
  animation: btwaf-report-pulse 1.4s ease-in-out infinite;
}

.skeleton-metrics span {
  height: 84px;
}

.skeleton-charts {
  display: grid;
  grid-template-columns: minmax(0, 1.75fr) minmax(280px, 1fr);
  gap: 12px;
}

.skeleton-charts span {
  height: 300px;
}

@keyframes btwaf-report-pulse {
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
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .analysis-grid,
  .skeleton-charts {
    grid-template-columns: minmax(0, 1fr);
  }

}

@media (max-width: 760px) {
  .metric-grid,
  .skeleton-metrics {
    grid-template-columns: minmax(0, 1fr);
  }

  .metric-card {
    padding: 13px 14px;
  }

  .trend-chart {
    height: 224px;
  }
}

@media (max-width: 520px) {
  .type-layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .type-chart {
    height: 184px;
  }

  .type-legend {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 7px 12px;
  }
}
</style>
