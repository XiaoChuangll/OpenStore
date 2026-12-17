<template>
  <div class="waf-breakdown">
    <div class="breakdown-grid breakdown-grid--top">
      <article class="visual-panel ip-panel">
        <header class="panel-head">
          <div>
            <h4>攻击来源</h4>
            <span>矩形面积越大，拦截次数越高</span>
          </div>
          <span class="panel-note">TOP 10 IP</span>
        </header>
        <div ref="ipRef" class="visual-chart ip-chart"></div>
      </article>

      <article class="visual-panel host-panel">
        <header class="panel-head">
          <div>
            <h4>目标站点</h4>
            <span>按请求 Host 分布</span>
          </div>
          <span class="panel-note">{{ report.topHosts.length }} 个站点</span>
        </header>
        <div class="donut-layout">
          <div ref="hostRef" class="donut-chart"></div>
          <ul class="donut-legend">
            <li v-for="item in hostSegments" :key="item.name" :title="`${item.name}：${item.percent}%`">
              <i :style="{ backgroundColor: item.color }"></i>
              <span>{{ item.name }}</span>
              <strong>{{ item.percent }}%</strong>
            </li>
          </ul>
        </div>
      </article>
    </div>

    <div class="breakdown-grid breakdown-grid--bottom">
      <article class="visual-panel region-panel">
        <header class="panel-head">
          <div>
            <h4>来源地区</h4>
            <span>攻击 IP 的全球归属分布</span>
          </div>
          <span class="panel-note">{{ countryKinds }} 个地区</span>
        </header>

        <div v-if="mapReady" ref="worldRef" class="visual-chart world-chart"></div>
        <div v-else class="region-fallback">
          <span v-if="mapLoading" class="map-state">地图资源加载中…</span>
          <div v-else class="fallback-tiles">
            <div v-for="item in countryChips" :key="item.code || item.name" class="fallback-tile">
              <span>{{ item.name }}</span>
              <strong>{{ item.percent }}%</strong>
              <small>{{ formatCount(item.count) }} 次</small>
            </div>
            <p v-if="!countryChips.length" class="panel-empty">暂无归属地数据</p>
          </div>
        </div>

        <div v-if="mapReady && countryChips.length" class="region-summary">
          <span v-for="item in countryChips" :key="item.code || item.name">
            <i>{{ item.name }}</i>
            <strong>{{ item.percent }}%</strong>
            <small>{{ formatCount(item.count) }}</small>
          </span>
        </div>
      </article>

      <div class="breakdown-stack">
        <article class="visual-panel paths-panel">
          <header class="panel-head">
            <div>
              <h4>被攻击路径</h4>
              <span>颜色越深，命中次数越高</span>
            </div>
            <span class="panel-note">TOP 8</span>
          </header>
          <div v-if="pathCards.length" class="path-grid">
            <div
              v-for="(item, index) in pathCards"
              :key="`${item.name}-${index}`"
              class="path-card"
              :style="pathStyle(item)"
              :title="`${item.name}：${formatCount(item.count)} 次`"
            >
              <span class="path-rank">{{ index + 1 }}</span>
              <div class="path-copy">
                <strong>{{ shortPath(item.name) }}</strong>
                <span>{{ formatCount(item.count) }} · {{ percentText(item.count) }}%</span>
              </div>
            </div>
          </div>
          <p v-else class="panel-empty">暂无路径数据</p>
        </article>

        <article class="visual-panel client-panel">
          <header class="panel-head">
            <div>
              <h4>客户端</h4>
              <span>按 User-Agent 识别占比</span>
            </div>
          </header>
          <div class="share-ribbon" role="img" aria-label="攻击客户端占比">
            <i
              v-for="item in clientSegments"
              :key="item.name"
              :style="{ width: `${item.percent}%`, backgroundColor: item.color }"
              :title="`${item.name} ${item.percent}%`"
            ></i>
          </div>
          <div class="share-grid">
            <div v-for="item in clientSegments" :key="item.name" class="share-chip">
              <i :style="{ backgroundColor: item.color }"></i>
              <span class="share-name" :title="item.name">{{ item.name }}</span>
              <strong>{{ item.percent }}%</strong>
              <small>{{ formatCount(item.count) }}</small>
            </div>
          </div>
        </article>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import * as echarts from 'echarts';
import type { BtwafReport } from '../../services/admin';
import { useThemeStore } from '../../stores/theme';
import { cssVar, visitorChartColors } from '../../utils/chart-theme';
import { WORLD_COUNTRY_NAMES, WORLD_MAP_GEOJSON_URL } from '../../utils/world-map';

defineOptions({ name: 'BtwafBreakdown' });

const props = defineProps<{ report: BtwafReport }>();
const themeStore = useThemeStore();

const WORLD_MAP_NAME = 'btwaf-world';
const ipRef = ref<HTMLElement | null>(null);
const hostRef = ref<HTMLElement | null>(null);
const worldRef = ref<HTMLElement | null>(null);
const mapReady = ref(false);
const mapLoading = ref(false);

let ipChart: echarts.ECharts | null = null;
let hostChart: echarts.ECharts | null = null;
let worldChart: echarts.ECharts | null = null;
let resizeObserver: ResizeObserver | null = null;
let mapRegistered = false;
let active = true;

const formatCount = (value: number) => Math.max(0, Number(value) || 0).toLocaleString('zh-CN');
const percentOf = (count: number) =>
  props.report.totalEntries ? (count / props.report.totalEntries) * 100 : 0;
const percentText = (count: number) => {
  const value = percentOf(count);
  return value >= 10 ? value.toFixed(1) : value.toFixed(2);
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
const shorten = (value: string, max = 20) =>
  value.length > max ? `${value.slice(0, max - 1)}…` : value;
const shortPath = (value: string) => {
  const clean = String(value || '/');
  const segments = clean.split('/').filter(Boolean);
  if (segments.length > 1) return shorten(`…/${segments.at(-1)}`, 24);
  return shorten(clean, 24);
};

const palette = computed(() =>
  themeStore.isDark
    ? ['#4f86f7', '#55b685', '#e6a23c', '#d96b7b', '#8b7cf6', '#39a8b8', '#c49a58', '#677488']
    : ['#409eff', '#52a777', '#d99a2b', '#d85c6d', '#7e6de8', '#3197a6', '#b78843', '#86909c']
);

const hostSegments = computed(() => {
  const source = props.report.topHosts || [];
  const head = source.slice(0, 5);
  const rest = source.slice(5).reduce((sum, item) => sum + item.count, 0);
  const items = rest > 0 ? [...head, { name: '其余站点', count: rest }] : [...head];
  return items.map((item, index) => ({
    ...item,
    color: palette.value[index % palette.value.length],
    percent: percentText(item.count),
  }));
});

const clientSegments = computed(() => {
  const source = props.report.topClients || [];
  const head = source.slice(0, 5);
  const rest = source.slice(5).reduce((sum, item) => sum + item.count, 0);
  const items = rest > 0 ? [...head, { name: '其余客户端', count: rest }] : [...head];
  return items.map((item, index) => ({
    ...item,
    color: palette.value[index % palette.value.length],
    percent: Number(percentOf(item.count).toFixed(1)),
  }));
});

const pathCards = computed(() => {
  const items = (props.report.topPaths || []).slice(0, 8);
  const max = Math.max(1, ...items.map((item) => item.count));
  return items.map((item, index) => ({
    ...item,
    color: palette.value[index % palette.value.length],
    ratio: item.count / max,
  }));
});

const countryChips = computed(() =>
  (props.report.topCountries || [])
    .filter((item) => item.code && item.code !== 'UNKNOWN')
    .slice(0, 4)
    .map((item) => ({
      ...item,
      percent: percentText(item.count),
    }))
);
const countryKinds = computed(() =>
  (props.report.topCountries || []).filter((item) => item.code && item.code !== 'UNKNOWN').length
);

const parseColor = (input: string) => {
  let hex = String(input || '').replace('#', '');
  if (hex.length === 3) hex = hex.split('').map((part) => part + part).join('');
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    return {
      r: parseInt(hex.slice(0, 2), 16),
      g: parseInt(hex.slice(2, 4), 16),
      b: parseInt(hex.slice(4, 6), 16),
    };
  }
  return { r: 79, g: 134, b: 247 };
};
const withAlpha = (color: string, alpha: number) => {
  const { r, g, b } = parseColor(color);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};
const pathStyle = (item: { color: string; ratio: number }) => ({
  backgroundColor: withAlpha(item.color, 0.05 + item.ratio * 0.16),
  borderColor: withAlpha(item.color, 0.16 + item.ratio * 0.28),
});

const chartColors = () => ({
  text: cssVar('--el-text-color-secondary', '#909399'),
  textStrong: cssVar('--el-text-color-primary', '#303133'),
  line: cssVar('--el-border-color-lighter', '#ebeef5'),
  tooltipBg: cssVar('--el-bg-color-overlay', '#ffffff'),
});

const disposeCharts = () => {
  ipChart?.dispose();
  hostChart?.dispose();
  worldChart?.dispose();
  ipChart = null;
  hostChart = null;
  worldChart = null;
};

const renderIps = () => {
  if (!ipRef.value) return;
  const colors = chartColors();
  if (!ipChart) ipChart = echarts.init(ipRef.value, themeStore.isDark ? 'dark' : undefined);
  const items = (props.report.topIps || []).slice(0, 10);
  ipChart.setOption(
    {
      backgroundColor: 'transparent',
      animationDuration: 360,
      tooltip: {
        backgroundColor: colors.tooltipBg,
        borderColor: colors.line,
        textStyle: { color: colors.textStrong, fontSize: 12 },
        formatter: (params: any) => {
          const item = params.data || {};
          return `${escapeHtml(item.name)}<br/>${escapeHtml(item.countryName || '未知地区')}${item.countryCode ? `（${escapeHtml(item.countryCode)}）` : ''}<br/>${formatCount(Number(item.value || 0))} 次（${percentText(Number(item.value || 0))}%）`;
        },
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
          upperLabel: { show: false },
          itemStyle: { borderColor: 'transparent', borderWidth: 2, gapWidth: 2 },
          label: {
            show: true,
            overflow: 'truncate',
            formatter: (params: any) =>
              `{ip|${shorten(params.name, 20)}}\n{meta|${params.data.countryCode || '未知'} · ${formatCount(params.value)}}`,
            rich: {
              ip: {
                color: '#ffffff',
                fontSize: 11,
                fontWeight: 600,
                lineHeight: 17,
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
              },
              meta: {
                color: 'rgba(255,255,255,0.76)',
                fontSize: 10,
                lineHeight: 15,
              },
            },
          },
          data: items.map((item, index) => ({
            name: item.ip,
            value: item.count,
            countryCode: item.countryCode,
            countryName: item.countryName,
            itemStyle: { color: palette.value[index % palette.value.length] },
          })),
        },
      ],
    },
    true
  );
};

const renderHosts = () => {
  if (!hostRef.value) return;
  const colors = chartColors();
  if (!hostChart) hostChart = echarts.init(hostRef.value, themeStore.isDark ? 'dark' : undefined);
  const segments = hostSegments.value;
  const top = segments[0];
  const topPercent = top ? percentText(top.count) : '0.0';
  hostChart.setOption(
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
      title: {
        text: `${topPercent}%`,
        subtext: top?.name || '',
        left: 'center',
        top: 'middle',
        itemGap: 3,
        textStyle: { color: colors.textStrong, fontSize: 17, fontWeight: 650 },
        subtextStyle: { color: colors.text, fontSize: 10 },
      },
      series: [
        {
          type: 'pie',
          radius: ['56%', '79%'],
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

const ensureWorldMap = async () => {
  if (mapRegistered) return true;
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);
    const response = await fetch(WORLD_MAP_GEOJSON_URL, { signal: controller.signal });
    window.clearTimeout(timer);
    if (!response.ok) return false;
    const geoJson = await response.json();
    echarts.registerMap(WORLD_MAP_NAME, geoJson);
    mapRegistered = true;
    return true;
  } catch {
    return false;
  }
};

const renderWorld = async () => {
  const countries = props.report.topCountries || [];
  if (!countries.length) {
    mapReady.value = false;
    mapLoading.value = false;
    worldChart?.dispose();
    worldChart = null;
    return;
  }

  mapLoading.value = true;
  const ready = await ensureWorldMap();
  if (!active) return;
  mapLoading.value = false;
  mapReady.value = ready;
  if (!ready) {
    worldChart?.dispose();
    worldChart = null;
    return;
  }

  await nextTick();
  if (!worldRef.value || !active) return;
  const colors = visitorChartColors(themeStore.isDark);
  if (!worldChart) {
    worldChart = echarts.init(worldRef.value, themeStore.isDark ? 'dark' : undefined);
  }
  const mapData = new Map<string, number>();
  countries.forEach((item) => {
    const name = WORLD_COUNTRY_NAMES[item.code];
    if (!name) return;
    mapData.set(name, (mapData.get(name) || 0) + item.count);
  });
  const max = Math.max(1, ...mapData.values());
  worldChart.setOption(
    {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'item',
        formatter: (params: any) =>
          params.value
            ? `${escapeHtml(params.name)}<br/>${formatCount(Number(params.value))} 次（${percentText(Number(params.value))}%）`
            : `${escapeHtml(params.name)}<br/>暂无攻击`,
      },
      visualMap: {
        min: 0,
        max,
        left: 4,
        bottom: 4,
        itemWidth: 8,
        itemHeight: 58,
        calculable: false,
        textStyle: { color: colors.text, fontSize: 10 },
        inRange: { color: colors.mapRange },
      },
      series: [
        {
          type: 'map',
          map: WORLD_MAP_NAME,
          roam: false,
          zoom: 1.02,
          itemStyle: { areaColor: colors.mapArea, borderColor: colors.mapBorder },
          emphasis: {
            label: {
              show: true,
              color: themeStore.isDark ? '#ffffff' : '#111827',
              fontSize: 9,
            },
            itemStyle: { areaColor: '#4f86f7' },
          },
          select: { disabled: true },
          label: { show: false },
          data: [...mapData.entries()].map(([name, value]) => ({ name, value })),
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
  if (ipRef.value) resizeObserver.observe(ipRef.value);
  if (hostRef.value) resizeObserver.observe(hostRef.value);
  if (worldRef.value) resizeObserver.observe(worldRef.value);
};

const renderAll = async () => {
  if (!active) return;
  await nextTick();
  renderIps();
  renderHosts();
  await renderWorld();
  observeCharts();
};

const handleResize = () => {
  ipChart?.resize();
  hostChart?.resize();
  worldChart?.resize();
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
.waf-breakdown {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 12px;
}

.breakdown-grid {
  display: grid;
  gap: 12px;
  align-items: stretch;
}

.breakdown-grid--top {
  grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
}

.breakdown-grid--bottom {
  grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
}

.visual-panel {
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

.ip-panel,
.host-panel {
  display: flex;
  flex-direction: column;
  height: 370px;
}

.visual-chart {
  width: 100%;
  min-height: 0;
}

.ip-chart {
  flex: 1 1 auto;
}

.donut-layout {
  display: grid;
  flex: 1 1 auto;
  grid-template-columns: minmax(145px, 0.9fr) minmax(120px, 1fr);
  gap: 8px;
  align-items: center;
  min-height: 0;
}

.donut-chart {
  width: 100%;
  height: 230px;
}

.donut-legend {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  margin: 0;
  padding: 0;
  list-style: none;
}

.donut-legend li {
  display: grid;
  grid-template-columns: 8px minmax(0, 1fr) auto;
  gap: 6px;
  align-items: center;
  min-width: 0;
  color: var(--el-text-color-regular);
  font-size: 11px;
}

.donut-legend i {
  width: 8px;
  height: 8px;
  border-radius: 2px;
}

.donut-legend span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.donut-legend strong {
  color: var(--el-text-color-secondary);
  font-size: 10px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.region-panel {
  display: flex;
  flex-direction: column;
}

.world-chart,
.region-fallback {
  width: 100%;
  height: 310px;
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
  margin-top: 8px;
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

.breakdown-stack {
  display: grid;
  grid-template-rows: auto auto;
  gap: 12px;
  min-width: 0;
}

.path-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.path-card {
  display: grid;
  grid-template-columns: 22px minmax(0, 1fr);
  gap: 7px;
  align-items: center;
  min-width: 0;
  padding: 9px;
  border: 1px solid;
  border-radius: 9px;
  transition: border-color 0.16s ease, background-color 0.16s ease;
}

.path-rank {
  display: grid;
  place-items: center;
  width: 21px;
  height: 21px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--el-bg-color-overlay) 70%, transparent);
  color: var(--el-text-color-secondary);
  font-size: 10px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}

.path-copy {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.path-copy strong {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-primary);
  font-size: 11px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

.path-copy span {
  margin-top: 2px;
  color: var(--el-text-color-secondary);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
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

.panel-empty {
  margin: 28px auto;
  color: var(--el-text-color-placeholder);
  font-size: 12px;
  text-align: center;
}

@media (max-width: 1100px) {
  .breakdown-grid--top,
  .breakdown-grid--bottom {
    grid-template-columns: minmax(0, 1fr);
  }

  .breakdown-stack {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-template-rows: auto;
  }
}

@media (max-width: 760px) {
  .ip-panel,
  .host-panel {
    height: 350px;
  }

  .breakdown-stack {
    grid-template-columns: minmax(0, 1fr);
  }

  .world-chart,
  .region-fallback {
    height: 280px;
  }
}

@media (max-width: 520px) {
  .donut-layout {
    grid-template-columns: minmax(0, 1fr);
    justify-items: center;
  }

  .donut-chart {
    height: 190px;
  }

  .donut-legend {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    width: 100%;
    gap: 7px 12px;
  }

  .path-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 360px) {
  .fallback-tiles,
  .share-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
