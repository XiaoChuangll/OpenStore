<template>
  <div class="stats-breakdown">
    <div class="visual-grid visual-grid--top">
      <article class="visual-panel pages-panel">
        <header class="panel-head">
          <div>
            <h4>热门页面</h4>
            <span>面积越大，页面浏览量越高</span>
          </div>
          <span class="panel-note">TOP 12</span>
        </header>
        <div ref="pagesRef" class="visual-chart pages-chart"></div>
      </article>

      <article class="visual-panel referrer-panel">
        <header class="panel-head">
          <div>
            <h4>来源域名</h4>
            <span>按访问来源占比展开</span>
          </div>
          <span class="panel-note">TOP 8</span>
        </header>
        <div ref="referrerRef" class="visual-chart referrer-chart"></div>
        <ul class="rose-legend">
          <li v-for="item in roseLegend" :key="item.name" :title="`${item.name}：${item.percent}%`">
            <i :style="{ backgroundColor: item.color }"></i>
            <span>{{ item.name }}</span>
            <strong>{{ item.percent }}%</strong>
          </li>
        </ul>
      </article>
    </div>

    <div class="visual-grid visual-grid--region">
      <article class="visual-panel region-panel">
        <header class="panel-head">
          <div>
            <h4>来源地区</h4>
            <span>中国省份访问热力分布</span>
          </div>
          <span class="panel-note">海外 {{ overseasShare }}%</span>
        </header>

        <div v-if="mapReady" ref="regionRef" class="visual-chart region-chart"></div>
        <div v-else class="region-fallback">
          <span v-if="mapLoading" class="map-state">地图资源加载中…</span>
          <div v-else class="fallback-tiles">
            <div v-for="item in topProvinceChips" :key="item.name" class="fallback-tile">
              <span>{{ item.name }}</span>
              <strong>{{ item.percent }}%</strong>
              <small>{{ formatCount(item.count) }} 次</small>
            </div>
            <p v-if="!topProvinceChips.length" class="panel-empty">暂无省份数据</p>
          </div>
        </div>

        <div v-if="mapReady && topProvinceChips.length" class="region-summary">
          <span v-for="item in topProvinceChips" :key="item.name">
            <i>{{ item.name }}</i>
            <strong>{{ item.percent }}%</strong>
            <small>{{ formatCount(item.count) }}</small>
          </span>
        </div>
      </article>

      <div class="visual-stack">
        <article class="visual-panel os-panel">
          <header class="panel-head">
            <div>
              <h4>操作系统</h4>
              <span>按页面访问占比</span>
            </div>
          </header>
          <div class="share-ribbon" role="img" aria-label="操作系统访问占比">
            <i
              v-for="item in osSegments"
              :key="item.name"
              :style="{ width: `${item.percent}%`, backgroundColor: item.color }"
              :title="`${item.name} ${item.percent}%`"
            ></i>
          </div>
          <div class="share-grid">
            <div v-for="item in osSegments" :key="item.name" class="share-chip">
              <i :style="{ backgroundColor: item.color }"></i>
              <span class="share-name" :title="item.name">{{ item.name }}</span>
              <strong>{{ item.percent }}%</strong>
              <small>{{ formatCount(item.count) }}</small>
            </div>
          </div>
        </article>

        <article class="visual-panel device-panel">
          <header class="panel-head">
            <div>
              <h4>访问设备</h4>
              <span>移动端、桌面端与平板</span>
            </div>
          </header>
          <div class="device-visual">
            <div class="device-ring" :style="{ background: deviceGradient }">
              <div class="device-ring-inner">
                <strong>{{ deviceLead?.percent || '0.0' }}%</strong>
                <span>{{ deviceLead?.name || '暂无设备' }}</span>
              </div>
            </div>
            <div class="device-legend">
              <div
                v-for="item in deviceCards"
                :key="item.name"
                class="device-legend-row"
              >
                <span class="device-legend-icon" :style="{ color: item.color }">
                  <el-icon><component :is="item.icon" /></el-icon>
                </span>
                <div class="device-legend-copy">
                  <span>{{ item.name }}</span>
                  <small>{{ formatCount(item.count) }}</small>
                </div>
                <strong>{{ item.percent }}%</strong>
              </div>
            </div>
          </div>
        </article>
      </div>
    </div>

    <article class="visual-panel performance-panel">
      <header class="panel-head">
        <div>
          <h4>页面性能</h4>
          <span>P75 分位值，越低越好</span>
        </div>
        <span class="panel-note">Web Vitals</span>
      </header>
      <div class="vital-grid">
        <div class="vital-item" :class="vitalTone('lcp', report.performance.lcp)">
          <span class="vital-label">LCP</span>
          <strong>{{ formatMilliseconds(report.performance.lcp) }}</strong>
          <small>最大内容绘制</small>
        </div>
        <div class="vital-item" :class="vitalTone('inp', report.performance.inp)">
          <span class="vital-label">INP</span>
          <strong>{{ formatMilliseconds(report.performance.inp) }}</strong>
          <small>交互到下一次绘制</small>
        </div>
        <div class="vital-item" :class="vitalTone('ttfb', report.performance.ttfb)">
          <span class="vital-label">TTFB</span>
          <strong>{{ formatMilliseconds(report.performance.ttfb) }}</strong>
          <small>首字节时间</small>
        </div>
        <div class="vital-item" :class="vitalTone('cls', report.performance.cls)">
          <span class="vital-label">CLS</span>
          <strong>{{ report.performance.cls.toFixed(3) }}</strong>
          <small>布局偏移</small>
        </div>
      </div>
    </article>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import * as echarts from 'echarts';
import { Cellphone, Connection, Iphone, Monitor } from '@element-plus/icons-vue';
import type { SiteStatsReport } from '../../services/admin';
import { useThemeStore } from '../../stores/theme';
import { cssVar, visitorChartColors } from '../../utils/chart-theme';
import { CHINA_MAP_GEOJSON_URL } from '../../utils/world-map';

defineOptions({ name: 'SiteStatsBreakdown' });

const props = defineProps<{ report: SiteStatsReport }>();
const themeStore = useThemeStore();

const CHINA_MAP_NAME = 'site-stats-china';

const pagesRef = ref<HTMLElement | null>(null);
const referrerRef = ref<HTMLElement | null>(null);
const regionRef = ref<HTMLElement | null>(null);
const mapReady = ref(false);
const mapLoading = ref(false);

let pagesChart: echarts.ECharts | null = null;
let referrerChart: echarts.ECharts | null = null;
let regionChart: echarts.ECharts | null = null;
let resizeObserver: ResizeObserver | null = null;
let mapRegistered = false;
let active = true;

const formatCount = (value: number) => Math.max(0, Number(value) || 0).toLocaleString('zh-CN');
const formatMilliseconds = (value: number) => {
  const ms = Math.max(0, Number(value) || 0);
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)}s`;
  return `${ms.toFixed(ms >= 100 ? 0 : 1)}ms`;
};
const percentOfPv = (count: number) => {
  const pv = props.report.pv || 0;
  return pv ? (count / pv) * 100 : 0;
};
const percentText = (count: number) => {
  const percent = percentOfPv(count);
  return percent >= 10 ? percent.toFixed(1) : percent.toFixed(2);
};
const escapeHtml = (value: unknown) =>
  String(value ?? '').replace(/[&<>"']/g, (char) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[char] || char;
  });
const shorten = (value: string, max = 18) =>
  value.length > max ? `${value.slice(0, max - 1)}…` : value;
const shortPath = (value: string) => {
  const clean = String(value || '/');
  const segments = clean.split('/').filter(Boolean);
  if (segments.length > 1) return shorten(`…/${segments.at(-1)}`, 22);
  return shorten(clean, 22);
};

const visualPalette = computed(() =>
  themeStore.isDark
    ? ['#4f86f7', '#55b685', '#e6a23c', '#d96b7b', '#8b7cf6', '#39a8b8', '#c49a58', '#677488']
    : ['#409eff', '#52a777', '#d99a2b', '#d85c6d', '#7e6de8', '#3197a6', '#b78843', '#86909c']
);

const osSegments = computed(() => {
  const source = props.report.topOs || [];
  const head = source.slice(0, 5);
  const rest = source.slice(5).reduce((sum, item) => sum + item.count, 0);
  const items = rest > 0 ? [...head, { name: '其余系统', count: rest }] : [...head];
  return items.map((item, index) => ({
    ...item,
    color: visualPalette.value[index % visualPalette.value.length],
    percent: Number(percentOfPv(item.count).toFixed(1)),
  }));
});

const roseLegend = computed(() => {
  const pv = props.report.pv || 0;
  return (props.report.topReferrers || []).slice(0, 8).map((item, index) => ({
    ...item,
    color: visualPalette.value[index % visualPalette.value.length],
    percent: pv ? ((item.count / pv) * 100).toFixed(1) : '0.0',
  }));
});

const deviceIcons: Record<string, any> = {
  桌面端: Monitor,
  移动端: Cellphone,
  平板: Iphone,
  未知设备: Connection,
};
const deviceCards = computed(() =>
  (props.report.devices || []).map((item, index) => ({
    ...item,
    icon: deviceIcons[item.name] || Connection,
    color: visualPalette.value[index % visualPalette.value.length],
    rawPercent: percentOfPv(item.count),
    percent: percentText(item.count),
  }))
);
const deviceLead = computed(() => deviceCards.value[0] || null);
const deviceGradient = computed(() => {
  if (!deviceCards.value.length) {
    return 'conic-gradient(var(--el-fill-color) 0 100%)';
  }
  let cursor = 0;
  const stops = deviceCards.value.map((item) => {
    const start = cursor;
    cursor = Math.min(100, cursor + item.rawPercent);
    return `${item.color} ${start}% ${cursor}%`;
  });
  if (cursor < 100) stops.push(`var(--el-fill-color) ${cursor}% 100%`);
  return `conic-gradient(${stops.join(', ')})`;
});

const topProvinceChips = computed(() =>
  (props.report.topProvinces || [])
    .filter((item) => item.name && item.name !== '未知省份')
    .slice(0, 4)
    .map((item) => ({
      ...item,
      percent: percentText(item.count),
    }))
);

const overseasShare = computed(() => {
  const china = props.report.topCountries.find((item) => item.name === '中国')?.count || 0;
  return props.report.pv
    ? (((props.report.pv - china) / props.report.pv) * 100).toFixed(1)
    : '0.0';
});

const vitalTone = (metric: 'lcp' | 'inp' | 'ttfb' | 'cls', value: number) => {
  const good = { lcp: 2500, inp: 200, ttfb: 800, cls: 0.1 }[metric];
  const warn = { lcp: 4000, inp: 500, ttfb: 1800, cls: 0.25 }[metric];
  if (value <= good) return 'is-good';
  if (value <= warn) return 'is-warn';
  return 'is-bad';
};

const chartColors = () => ({
  text: cssVar('--el-text-color-secondary', '#909399'),
  textStrong: cssVar('--el-text-color-primary', '#303133'),
  line: cssVar('--el-border-color-lighter', '#ebeef5'),
  tooltipBg: cssVar('--el-bg-color-overlay', '#ffffff'),
});

const disposeCharts = () => {
  pagesChart?.dispose();
  referrerChart?.dispose();
  regionChart?.dispose();
  pagesChart = null;
  referrerChart = null;
  regionChart = null;
};

const renderPages = () => {
  if (!pagesRef.value) return;
  const colors = chartColors();
  if (!pagesChart) {
    pagesChart = echarts.init(pagesRef.value, themeStore.isDark ? 'dark' : undefined);
  }
  const items = (props.report.topPages || []).slice(0, 12);
  pagesChart.setOption(
    {
      backgroundColor: 'transparent',
      animationDuration: 360,
      tooltip: {
        backgroundColor: colors.tooltipBg,
        borderColor: colors.line,
        textStyle: { color: colors.textStrong, fontSize: 12 },
        formatter: (params: any) =>
          `${escapeHtml(params.name)}<br/>${formatCount(Number(params.value || 0))} 次（${percentText(Number(params.value || 0))}%）`,
      },
      series: [
        {
          type: 'treemap',
          left: 0,
          right: 0,
          top: 0,
          bottom: 0,
          roam: false,
          nodeClick: false,
          breadcrumb: { show: false },
          squareRatio: 1.15,
          visibleMin: 80,
          upperLabel: { show: false },
          itemStyle: { borderColor: 'transparent', borderWidth: 2, gapWidth: 2 },
          label: {
            show: true,
            overflow: 'truncate',
            formatter: (params: any) =>
              `{name|${shortPath(params.name)}}\n{count|${formatCount(params.value)}}`,
            rich: {
              name: {
                color: '#ffffff',
                fontSize: 11,
                fontWeight: 600,
                lineHeight: 17,
              },
              count: {
                color: 'rgba(255,255,255,0.76)',
                fontSize: 10,
                lineHeight: 15,
              },
            },
          },
          data: items.map((item, index) => ({
            name: item.name,
            value: item.count,
            itemStyle: {
              color: visualPalette.value[index % visualPalette.value.length],
            },
          })),
        },
      ],
    },
    true
  );
};

const renderReferrers = () => {
  if (!referrerRef.value) return;
  const colors = chartColors();
  if (!referrerChart) {
    referrerChart = echarts.init(referrerRef.value, themeStore.isDark ? 'dark' : undefined);
  }
  const items = roseLegend.value;
  referrerChart.setOption(
    {
      backgroundColor: 'transparent',
      animationDuration: 360,
      tooltip: {
        trigger: 'item',
        backgroundColor: colors.tooltipBg,
        borderColor: colors.line,
        textStyle: { color: colors.textStrong, fontSize: 12 },
        formatter: (params: any) =>
          `${escapeHtml(params.name)}<br/>${formatCount(Number(params.value || 0))} 次（${params.percent}%）`,
      },
      series: [
        {
          type: 'pie',
          roseType: 'radius',
          radius: ['18%', '72%'],
          center: ['50%', '52%'],
          minAngle: 4,
          avoidLabelOverlap: true,
          itemStyle: { borderColor: 'transparent', borderWidth: 2, borderRadius: 4 },
          label: {
            show: false,
          },
          labelLine: {
            show: false,
          },
          data: items.map((item, index) => ({
            name: item.name,
            value: item.count,
            itemStyle: {
              color: visualPalette.value[index % visualPalette.value.length],
            },
          })),
        },
      ],
    },
    true
  );
};

const ensureChinaMap = async () => {
  if (mapRegistered) return true;
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);
    const response = await fetch(CHINA_MAP_GEOJSON_URL, { signal: controller.signal });
    window.clearTimeout(timer);
    if (!response.ok) return false;
    const geoJson = await response.json();
    echarts.registerMap(CHINA_MAP_NAME, geoJson);
    mapRegistered = true;
    return true;
  } catch {
    return false;
  }
};

const renderRegion = async () => {
  const provinces = (props.report.topProvinces || []).filter(
    (item) => item.name && item.name !== '未知省份'
  );
  if (!provinces.length) {
    mapReady.value = false;
    mapLoading.value = false;
    regionChart?.dispose();
    regionChart = null;
    return;
  }

  mapLoading.value = true;
  const ready = await ensureChinaMap();
  if (!active) return;
  mapLoading.value = false;
  mapReady.value = ready;
  if (!ready) {
    regionChart?.dispose();
    regionChart = null;
    return;
  }

  await nextTick();
  if (!regionRef.value || !active) return;
  const colors = visitorChartColors(themeStore.isDark);
  if (!regionChart) {
    regionChart = echarts.init(regionRef.value, themeStore.isDark ? 'dark' : undefined);
  }
  const max = Math.max(1, ...provinces.map((item) => item.count));
  regionChart.setOption(
    {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'item',
        formatter: (params: any) =>
          params.value
            ? `${escapeHtml(params.name)}<br/>${formatCount(Number(params.value))} 次（${percentText(Number(params.value))}%）`
            : `${escapeHtml(params.name)}<br/>暂无访问`,
      },
      visualMap: {
        min: 0,
        max,
        left: 4,
        bottom: 4,
        itemWidth: 8,
        itemHeight: 62,
        calculable: false,
        textStyle: { color: colors.text, fontSize: 10 },
        inRange: { color: colors.mapRange },
      },
      series: [
        {
          type: 'map',
          map: CHINA_MAP_NAME,
          roam: false,
          zoom: 1.08,
          itemStyle: {
            areaColor: colors.mapArea,
            borderColor: colors.mapBorder,
          },
          emphasis: {
            label: {
              show: true,
              color: themeStore.isDark ? '#ffffff' : '#111827',
              fontSize: 10,
            },
            itemStyle: { areaColor: '#4f86f7' },
          },
          select: { disabled: true },
          label: { show: false },
          data: provinces.map((item) => ({ name: item.name, value: item.count })),
        },
      ],
    },
    true
  );
  observeCharts();
};

const observeCharts = () => {
  if (!resizeObserver) return;
  resizeObserver.disconnect();
  if (pagesRef.value) resizeObserver.observe(pagesRef.value);
  if (referrerRef.value) resizeObserver.observe(referrerRef.value);
  if (regionRef.value) resizeObserver.observe(regionRef.value);
};

const renderAll = async () => {
  if (!active) return;
  await nextTick();
  renderPages();
  renderReferrers();
  await renderRegion();
  observeCharts();
};

const handleResize = () => {
  pagesChart?.resize();
  referrerChart?.resize();
  regionChart?.resize();
};

watch(
  () => props.report,
  () => {
    void renderAll();
  }
);

watch(
  () => themeStore.isDark,
  () => {
    disposeCharts();
    void renderAll();
  }
);

onMounted(() => {
  resizeObserver = new ResizeObserver(handleResize);
  window.addEventListener('resize', handleResize);
  void renderAll();
});

onBeforeUnmount(() => {
  active = false;
  resizeObserver?.disconnect();
  window.removeEventListener('resize', handleResize);
  disposeCharts();
});
</script>

<style scoped>
.stats-breakdown {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 12px;
}

.visual-grid {
  display: grid;
  gap: 12px;
  align-items: stretch;
}

.visual-grid--top {
  grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
}

.visual-grid--region {
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
}

.visual-panel {
  min-width: 0;
  padding: 14px 15px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 11px;
  background: var(--el-fill-color-extra-light);
}

.pages-panel,
.referrer-panel {
  display: flex;
  flex-direction: column;
  height: 390px;
}

.panel-head {
  display: flex;
  flex: 0 0 auto;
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

.visual-chart {
  width: 100%;
  min-height: 0;
}

.pages-chart,
.referrer-chart {
  flex: 1 1 auto;
  min-height: 0;
}

.rose-legend {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px 12px;
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
}

.rose-legend li {
  display: grid;
  grid-template-columns: 8px minmax(0, 1fr) auto;
  gap: 5px;
  align-items: center;
  min-width: 0;
  color: var(--el-text-color-regular);
  font-size: 10.5px;
}

.rose-legend i {
  width: 8px;
  height: 8px;
  border-radius: 2px;
}

.rose-legend span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rose-legend strong {
  color: var(--el-text-color-secondary);
  font-size: 10px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.visual-stack {
  display: grid;
  grid-template-rows: repeat(2, minmax(0, 1fr));
  gap: 12px;
  min-width: 0;
}

.os-panel,
.device-panel {
  min-height: 0;
}

.share-ribbon {
  display: flex;
  gap: 2px;
  height: 18px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--el-fill-color);
}

.share-ribbon i {
  display: block;
  height: 100%;
  min-width: 2px;
  transition: width 0.25s ease;
}

.share-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 12px;
  margin-top: 12px;
}

.share-chip {
  display: grid;
  grid-template-columns: 8px minmax(0, 1fr) auto;
  gap: 2px 6px;
  align-items: center;
  min-width: 0;
}

.share-chip > i {
  width: 8px;
  height: 8px;
  border-radius: 2px;
}

.share-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-regular);
  font-size: 11px;
}

.share-chip strong {
  color: var(--el-text-color-primary);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.share-chip small {
  grid-column: 2 / -1;
  color: var(--el-text-color-placeholder);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
}

.device-visual {
  display: grid;
  grid-template-columns: 108px minmax(0, 1fr);
  gap: 14px;
  align-items: center;
}

.device-ring {
  position: relative;
  width: 108px;
  height: 108px;
  border-radius: 50%;
}

.device-ring-inner {
  position: absolute;
  inset: 16px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--el-bg-color-overlay);
  text-align: center;
}

.device-ring-inner strong {
  color: var(--el-text-color-primary);
  font-size: 18px;
  font-weight: 700;
  line-height: 1.15;
  font-variant-numeric: tabular-nums;
}

.device-ring-inner span {
  max-width: 68px;
  margin-top: 2px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-secondary);
  font-size: 9.5px;
}

.device-legend {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.device-legend-row {
  display: grid;
  grid-template-columns: 22px minmax(0, 1fr) auto;
  gap: 7px;
  align-items: center;
  min-width: 0;
}

.device-legend-icon {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 7px;
  background: var(--el-fill-color);
  font-size: 13px;
}

.device-legend-copy {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.device-legend-copy span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-regular);
  font-size: 11px;
}

.device-legend-copy small {
  white-space: nowrap;
  color: var(--el-text-color-placeholder);
  font-size: 9.5px;
  font-variant-numeric: tabular-nums;
}

.device-legend-row strong {
  color: var(--el-text-color-primary);
  font-size: 11.5px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}

.region-panel {
  display: flex;
  flex-direction: column;
}

.region-chart,
.region-fallback {
  width: 100%;
  height: 278px;
}

.region-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
}

.map-state {
  color: var(--el-text-color-placeholder);
  font-size: 12px;
}

.fallback-tiles {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 9px;
  width: 100%;
}

.fallback-tile {
  display: flex;
  flex-direction: column;
  padding: 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 9px;
  background: var(--el-bg-color-overlay);
}

.fallback-tile span {
  color: var(--el-text-color-regular);
  font-size: 11.5px;
}

.fallback-tile strong {
  margin: 2px 0;
  color: var(--el-text-color-primary);
  font-size: 20px;
  font-variant-numeric: tabular-nums;
}

.fallback-tile small {
  color: var(--el-text-color-placeholder);
  font-size: 10px;
}

.region-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 8px;
  margin-top: 6px;
}

.region-summary span {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
  padding: 4px 8px;
  border-radius: 999px;
  background: var(--el-fill-color);
  color: var(--el-text-color-secondary);
  font-size: 10px;
}

.region-summary i {
  color: var(--el-text-color-regular);
  font-style: normal;
}

.region-summary strong {
  color: var(--el-color-primary);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.region-summary small {
  color: var(--el-text-color-placeholder);
  font-variant-numeric: tabular-nums;
}

.performance-panel {
  background: var(--el-fill-color-extra-light);
}

.vital-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.vital-item {
  --vital-color: var(--el-color-success);
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 11px 12px;
  border: 1px solid color-mix(in srgb, var(--vital-color) 24%, var(--el-border-color-lighter));
  border-radius: 9px;
  background: color-mix(in srgb, var(--vital-color) 7%, var(--el-bg-color-overlay));
}

.vital-item.is-warn { --vital-color: var(--el-color-warning); }
.vital-item.is-bad { --vital-color: var(--el-color-danger); }

.vital-label {
  color: var(--vital-color);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.vital-item strong {
  margin: 3px 0 2px;
  color: var(--el-text-color-primary);
  font-size: 19px;
  font-weight: 700;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
}

.vital-item small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-placeholder);
  font-size: 10px;
}

.panel-empty {
  margin: 28px auto;
  color: var(--el-text-color-placeholder);
  font-size: 12px;
  text-align: center;
}

@media (max-width: 1100px) {
  .visual-grid--top,
  .visual-grid--region {
    grid-template-columns: minmax(0, 1fr);
  }

  .visual-stack {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-template-rows: auto;
  }
}

@media (max-width: 760px) {
  .pages-panel,
  .referrer-panel {
    height: 370px;
  }

  .visual-stack {
    grid-template-columns: minmax(0, 1fr);
  }

  .vital-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 520px) {
  .fallback-tiles {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 360px) {
  .share-grid,
  .vital-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .device-visual {
    grid-template-columns: 96px minmax(0, 1fr);
    gap: 10px;
  }

  .device-ring {
    width: 96px;
    height: 96px;
  }

  .device-ring-inner {
    inset: 14px;
  }

  .device-ring-inner strong {
    font-size: 16px;
  }
}
</style>
