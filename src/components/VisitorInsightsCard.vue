<template>
  <el-card class="insights-card" shadow="hover" v-loading="loading">
    <template #header>
      <div class="insights-header">
        <div class="insights-title">
          <span>访客分布</span>
          <span class="insights-sub">近 {{ days }} 天 · {{ total.toLocaleString() }} 次访问</span>
        </div>
        <div class="insights-controls">
          <el-radio-group v-model="scope" size="small" @change="handleScopeChange">
            <el-radio-button label="world">世界</el-radio-button>
            <el-radio-button label="china">中国</el-radio-button>
          </el-radio-group>
          <span class="insights-hint">{{ mapReady ? '' : '地图数据不可用，已降级为排行视图' }}</span>
        </div>
      </div>
    </template>

    <div :class="['insights-body', { 'is-single': !mapReady }]">
      <div
        v-show="mapReady"
        ref="mapRef"
        class="insights-map"
        :class="{ 'is-switching': mapSwitching }"
      ></div>

      <div class="insights-rank">
        <div class="rank-title">
          <template v-if="scope === 'world'">国家 / 地区</template>
          <template v-else>省份</template>
        </div>
        <div ref="donutRef" class="insights-donut"></div>
        <div class="donut-legend">
          <span v-for="item in donutLegend" :key="item.key" class="legend-item">
            <i class="legend-dot" :style="{ backgroundColor: item.color }"></i>
            <span class="legend-name">{{ item.label }}</span>
            <span class="legend-count">{{ item.count.toLocaleString() }}</span>
          </span>
        </div>
        <p class="rank-note" :class="{ 'is-empty': !(scope === 'china' && unlocatedCn) }">
          <template v-if="scope === 'china' && unlocatedCn">
            另有 {{ unlocatedCn.toLocaleString() }} 次访问只能定位到国家、无法归属到省份
          </template>
        </p>
      </div>
    </div>

    <div class="insights-heat">
      <div class="heat-title">访问时段热力图（北京时间，横轴 0–23 时，纵轴周日→周六）</div>
      <div ref="heatRef" class="heat-chart"></div>
    </div>
  </el-card>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import * as echarts from 'echarts';
import { getVisitorInsights, type VisitorInsights } from '../services/admin';
import { useThemeStore } from '../stores/theme';
import { visitorChartColors } from '../utils/chart-theme';

/** ISO 代码 → echarts 世界地图里的国家名（未收录的国家仍会出现在右侧排行里） */
const COUNTRY_NAMES: Record<string, string> = {
  CN: 'China', HK: 'China', MO: 'China', TW: 'China',
  US: 'United States', CA: 'Canada', MX: 'Mexico', BR: 'Brazil', AR: 'Argentina', CL: 'Chile', CO: 'Colombia',
  JP: 'Japan', KR: 'Korea', SG: 'Singapore', MY: 'Malaysia', TH: 'Thailand', VN: 'Vietnam', ID: 'Indonesia',
  PH: 'Philippines', IN: 'India', PK: 'Pakistan', BD: 'Bangladesh', LK: 'Sri Lanka', NP: 'Nepal',
  KH: 'Cambodia', MM: 'Myanmar', LA: 'Lao PDR', BN: 'Brunei', MN: 'Mongolia', KZ: 'Kazakhstan',
  RU: 'Russia', UA: 'Ukraine', BY: 'Belarus', PL: 'Poland', CZ: 'Czech Rep.', HU: 'Hungary', RO: 'Romania',
  DE: 'Germany', FR: 'France', NL: 'Netherlands', BE: 'Belgium', CH: 'Switzerland', AT: 'Austria',
  IT: 'Italy', ES: 'Spain', PT: 'Portugal', GR: 'Greece', SE: 'Sweden', NO: 'Norway', DK: 'Denmark',
  FI: 'Finland', IE: 'Ireland', GB: 'United Kingdom', TR: 'Turkey', IL: 'Israel', SA: 'Saudi Arabia',
  AE: 'United Arab Emirates', EG: 'Egypt', ZA: 'South Africa', NG: 'Nigeria', KE: 'Kenya',
  AU: 'Australia', NZ: 'New Zealand', IR: 'Iran', IQ: 'Iraq'
};

const MAP_GEOJSON_URL = 'https://fastly.jsdelivr.net/npm/echarts@4.9.0/map/json/world.json';
const CHINA_GEOJSON_URL = 'https://fastly.jsdelivr.net/npm/echarts@4.9.0/map/json/china.json';
const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

const mapRef = ref<HTMLElement | null>(null);
const heatRef = ref<HTMLElement | null>(null);
const donutRef = ref<HTMLElement | null>(null);
const loading = ref(false);
const data = ref<VisitorInsights | null>(null);
const mapReady = ref(false);
const scope = ref<'world' | 'china'>('world');
const themeStore = useThemeStore();

let mapChart: echarts.ECharts | null = null;
let heatChart: echarts.ECharts | null = null;
let donutChart: echarts.ECharts | null = null;
let resizeObserver: ResizeObserver | null = null;

/** 当前主题下这套图该用的颜色（深浅两套，见 utils/chart-theme） */
const chartColors = () => visitorChartColors(themeStore.isDark);

const days = computed(() => data.value?.days || 180);
const total = computed(() => data.value?.total || 0);
const unlocatedCn = computed(() => data.value?.china?.unlocated || 0);

interface DonutItem {
  key: string;
  label: string;
  count: number;
}

/** 当前口径下所有地区（世界：国家/地区；中国：省份 + 无法定位） */
const donutSource = computed<DonutItem[]>(() => {
  if (scope.value === 'world') {
    return (data.value?.countries || []).map((item) => ({
      key: item.code,
      label: item.code === 'UNKNOWN' ? '未知' : item.code,
      count: item.count
    }));
  }
  const items: DonutItem[] = (data.value?.china?.provinces || []).map((item) => ({
    key: item.name,
    label: item.name,
    count: item.count
  }));
  if (unlocatedCn.value > 0) items.push({ key: '__unlocated__', label: '无法定位', count: unlocatedCn.value });
  return items;
});

/** 外环最多展示「其余」的前 N 名，再往后合并成「其他」 */
const DONUT_REST_TOP = 8;

/**
 * 双环：
 * - 内环：第一名 vs 其余合计（真实占比，CN 太高时也不会被挤成一条缝）
 * - 外环：其余部分的明细，按「其余合计」单独归一，小份额才看得清
 */
const donutRings = computed(() => {
  const source = donutSource.value;
  if (!source.length) return { inner: [] as DonutItem[], outer: [] as DonutItem[] };
  const [first, ...rest] = source;
  const restTotal = rest.reduce((sum, item) => sum + item.count, 0);

  const inner: DonutItem[] = [{ ...first }];
  if (restTotal > 0) inner.push({ key: '__rest__', label: '其他', count: restTotal });

  let outer: DonutItem[] = [];
  if (rest.length) {
    if (rest.length <= DONUT_REST_TOP + 1) {
      outer = rest;
    } else {
      const head = rest.slice(0, DONUT_REST_TOP);
      const tail = rest.slice(DONUT_REST_TOP).reduce((sum, item) => sum + item.count, 0);
      outer = [...head, { key: '__other__', label: '其他', count: tail }];
    }
  }

  return { inner, outer };
});

const donutPalette = computed(() =>
  themeStore.isDark
    ? ['#4f86f7', '#7ba4fb', '#a9c4e8', '#3b6ea5', '#6e8fd6', '#9dbde6', '#5b7fc7', '#c3d5f2']
    : ['#4f86f7', '#7ea6fb', '#a9c4e8', '#3b6ea5', '#5b8def', '#9dbde6', '#8fb5fb', '#c8d8f0']
);

/** 取色：第一名用主蓝，尾巴（其他 / 无法定位）用中性灰，其余按索引走蓝色系 */
const donutColorFor = (item: DonutItem, idx: number) => {
  if (item.key === '__other__' || item.key === '__rest__' || item.key === '__unlocated__') {
    return themeStore.isDark ? '#5a6068' : '#c0c4cc';
  }
  const palette = donutPalette.value;
  return palette[idx % palette.length];
};

/** 图例：第一名 + 外环明细，颜色与图上扇区一一对应 */
const donutLegend = computed(() => {
  const { inner, outer } = donutRings.value;
  if (!inner.length) return [] as Array<DonutItem & { color: string }>;
  return [
    { ...inner[0], color: donutColorFor(inner[0], 0) },
    ...outer.map((item, idx) => ({ ...item, color: donutColorFor(item, idx + 1) }))
  ];
});

const fetchGeoJson = async (url: string) => {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);
    const response = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timer);
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
};

const registeredMaps = new Set<string>();
const ensureMap = async (name: 'world' | 'china') => {
  if (registeredMaps.has(name)) return true;
  const geoJson = await fetchGeoJson(name === 'world' ? MAP_GEOJSON_URL : CHINA_GEOJSON_URL);
  if (!geoJson) return false;
  echarts.registerMap(name, geoJson);
  registeredMaps.add(name);
  return true;
};

const renderMap = async () => {
  if (!mapRef.value || !data.value) return;

  const mapName = scope.value === 'world' ? 'world' : 'china';
  const ready = await ensureMap(mapName as 'world' | 'china');
  if (!ready) {
    mapReady.value = false;
    return;
  }

  const mapData = new Map<string, number>();
  if (scope.value === 'world') {
    data.value.countries.forEach((item) => {
      const name = COUNTRY_NAMES[item.code];
      if (!name) return;
      mapData.set(name, (mapData.get(name) || 0) + item.count);
    });
  } else {
    data.value.china.provinces.forEach((item) => mapData.set(item.name, item.count));
  }
  if (mapData.size === 0) {
    mapReady.value = false;
    return;
  }

  mapReady.value = true;
  await nextTick();
  const colors = chartColors();
  if (!mapChart) mapChart = echarts.init(mapRef.value, colors.isDark ? 'dark' : undefined);

  mapChart.setOption({
    // dark 主题自带 '#100C2A' 底色，会把卡片底色盖住
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'item',
      formatter: (params: any) =>
        `${params.name}：${Number(params.value || 0).toLocaleString()} 次`
    },
    visualMap: {
      min: 0,
      max: Math.max(...mapData.values()),
      left: 8,
      bottom: 8,
      itemWidth: 10,
      itemHeight: 70,
      textStyle: { color: colors.text, fontSize: 10 },
      inRange: { color: colors.mapRange }
    },
    series: [
      {
        type: 'map',
        map: mapName,
        roam: false,
        zoom: scope.value === 'china' ? 1.15 : 1,
        itemStyle: { areaColor: colors.mapArea, borderColor: colors.mapBorder },
        emphasis: { itemStyle: { areaColor: '#4f86f7' }, label: { show: false } },
        data: [...mapData.entries()].map(([name, value]) => ({ name, value }))
      }
    ]
  }, true);
};

const mapSwitching = ref(false);

/**
 * 切换世界/中国：先把旧地图淡出，渲染完新地图再淡入，
 * 避免两张不同地图直接替换时「啪」地一下跳变。
 */
const handleScopeChange = async () => {
  mapSwitching.value = true;
  await new Promise<void>((resolve) => window.setTimeout(resolve, 180));
  await renderMap();
  await renderDonut();
  // 等一帧，让浏览器先完成新地图的绘制再恢复透明度（这样才有淡入）
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  mapSwitching.value = false;
};

const renderHeat = async () => {
  if (!heatRef.value || !data.value) return;
  await nextTick();
  const colors = chartColors();
  if (!heatChart) heatChart = echarts.init(heatRef.value, colors.isDark ? 'dark' : undefined);

  const heatData: Array<[number, number, number]> = [];
  data.value.matrix.forEach((row, weekday) => {
    row.forEach((count, hour) => heatData.push([hour, weekday, count]));
  });
  const max = Math.max(1, ...heatData.map((item) => item[2]));

  heatChart.setOption({
    // dark 主题自带底色，会把卡片底色盖住
    backgroundColor: 'transparent',
    tooltip: {
      position: 'top',
      formatter: (params: any) =>
        `${WEEKDAYS[params.value[1]]} ${String(params.value[0]).padStart(2, '0')}:00 — ${params.value[2].toLocaleString()} 次`
    },
    grid: { left: 46, right: 16, top: 12, bottom: 34 },
    xAxis: {
      type: 'category',
      data: Array.from({ length: 24 }, (_, i) => `${i}`),
      splitArea: { show: false },
      axisTick: { show: false },
      axisLine: { lineStyle: { color: colors.axisLine } },
      axisLabel: { fontSize: 10, color: colors.text }
    },
    yAxis: {
      type: 'category',
      data: WEEKDAYS,
      axisTick: { show: false },
      axisLine: { lineStyle: { color: colors.axisLine } },
      axisLabel: { fontSize: 10, color: colors.text }
    },
    visualMap: {
      min: 0,
      max,
      calculable: false,
      orient: 'horizontal',
      left: 'center',
      bottom: 0,
      itemWidth: 10,
      itemHeight: 70,
      textStyle: { color: colors.text, fontSize: 10 },
      inRange: { color: colors.heatRange }
    },
    series: [
      {
        type: 'heatmap',
        data: heatData,
        itemStyle: { borderRadius: 3, borderColor: colors.heatCellBorder, borderWidth: 1 },
        emphasis: { itemStyle: { borderColor: colors.heatEmphasisBorder } }
      }
    ]
  });
};

const renderDonut = async () => {
  if (!donutRef.value || !data.value) return;
  const { inner, outer } = donutRings.value;
  if (!inner.length) return;
  await nextTick();
  const colors = chartColors();
  if (!donutChart) donutChart = echarts.init(donutRef.value, colors.isDark ? 'dark' : undefined);

  const first = inner[0];
  const total = inner.reduce((sum, item) => sum + item.count, 0) || 1;
  const neutral = donutColorFor({ key: '__rest__', label: '', count: 0 }, 0);

  const series: any[] = [
    {
      name: '总览',
      type: 'pie',
      radius: ['36%', '56%'],
      center: ['50%', '50%'],
      avoidLabelOverlap: false,
      label: { show: false },
      labelLine: { show: false },
      itemStyle: { borderColor: 'transparent', borderWidth: 0 },
      emphasis: { scale: true, scaleSize: 4 },
      data: inner.map((item, idx) => ({
        name: item.label,
        value: item.count,
        itemStyle: { color: idx === 0 ? donutColorFor(item, 0) : neutral }
      }))
    }
  ];

  // 其余部分的明细：单独归一，小份额才看得清
  if (outer.length > 1) {
    series.push({
      name: '其余明细',
      type: 'pie',
      radius: ['60%', '82%'],
      center: ['50%', '50%'],
      avoidLabelOverlap: false,
      label: { show: false },
      labelLine: { show: false },
      itemStyle: { borderColor: 'transparent', borderWidth: 0 },
      emphasis: { scale: true, scaleSize: 4 },
      data: outer.map((item, idx) => ({
        name: item.label,
        value: item.count,
        itemStyle: { color: donutColorFor(item, idx + 1) }
      }))
    });
  }

  donutChart.setOption(
    {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'item',
        formatter: (params: any) =>
          `${params.name}：${Number(params.value || 0).toLocaleString()} 次（${params.percent}%）`
      },
      // 环中心放第一名占比，一眼看出集中度
      title: {
        text: `${Math.round((first.count / total) * 100)}%`,
        subtext: first.label,
        left: 'center',
        top: 'middle',
        itemGap: 2,
        textStyle: { color: colors.text, fontSize: 16, fontWeight: 600 },
        subtextStyle: { color: colors.text, fontSize: 11 }
      },
      series
    },
    true
  );
};

const render = async () => {
  loading.value = true;
  try {
    data.value = await getVisitorInsights(180);
  } catch {
    data.value = null;
  } finally {
    loading.value = false;
  }
  if (!data.value) return;

  await renderMap();
  await renderDonut();
  await renderHeat();
};

/* 主题在 echarts.init 时定死，切换深浅色只能重建图，否则底色 / 渐变 / 文字还是旧主题 */watch(
  () => themeStore.isDark,
  async () => {
    mapChart?.dispose();
    mapChart = null;
    heatChart?.dispose();
    heatChart = null;
    donutChart?.dispose();
    donutChart = null;
    if (!data.value) return;
    await renderMap();
    await renderDonut();
    await renderHeat();
  }
);

const handleWindowResize = () => {
  mapChart?.resize();
  heatChart?.resize();
  donutChart?.resize();
};

onMounted(() => {
  render();
  const observe = () => {
    if (!mapRef.value && !heatRef.value && !donutRef.value) return;
    resizeObserver?.disconnect();
    resizeObserver = new ResizeObserver(() => {
      mapChart?.resize();
      heatChart?.resize();
      donutChart?.resize();
    });
    if (mapRef.value) resizeObserver.observe(mapRef.value);
    if (heatRef.value) resizeObserver.observe(heatRef.value);
    if (donutRef.value) resizeObserver.observe(donutRef.value);
  };
  window.setTimeout(observe, 600);
  window.addEventListener('resize', handleWindowResize);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleWindowResize);
  resizeObserver?.disconnect();
  mapChart?.dispose();
  heatChart?.dispose();
  donutChart?.dispose();
});
</script>

<style scoped>
.insights-card {
  margin-top: 20px;
  /* 图表 canvas 在某些尺寸下会比容器宽，裁掉避免整页出现横向滚动 */
  overflow: hidden;
}

.insights-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.insights-title {
  display: flex;
  align-items: baseline;
  gap: 10px;
  font-size: 15px;
}

.insights-sub,
.insights-hint {
  font-size: 12px;
  font-weight: 400;
  color: var(--el-text-color-secondary);
}

.insights-controls {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.insights-body {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) minmax(240px, 1fr);
  gap: 20px;
  align-items: start;
}

.insights-body.is-single {
  grid-template-columns: minmax(0, 1fr);
}

.insights-map {
  width: 100%;
  height: 340px;
  /* 世界 / 中国切换时的淡出淡入 */
  transition: opacity 0.18s ease;
}

.insights-map.is-switching {
  opacity: 0;
}

.rank-title,
.heat-title {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin-bottom: 10px;
}

.insights-donut {
  width: 100%;
  height: 220px;
}

.donut-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
  /* 预留 3 行：切换世界/中国时图例换行数不同，也不会把卡片顶高 */
  min-height: 76px;
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-regular);
}

.legend-dot {
  width: 8px;
  height: 8px;
  flex: 0 0 auto;
  border-radius: 50%;
}

.legend-count {
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;
}

.rank-note {
  margin: 10px 0 0;
  /* 预留两行高度：只有「中国」口径才有这段说明，切换时卡片高度不跳 */
  min-height: 2.6em;
  font-size: 11.5px;
  line-height: 1.6;
  color: var(--el-text-color-placeholder);
}

.insights-heat {
  margin-top: 18px;
}

.heat-chart {
  width: 100%;
  height: 210px;
}

@media (max-width: 768px) {
  .insights-body {
    grid-template-columns: minmax(0, 1fr);
  }

  .insights-map {
    height: 240px;
  }

  .heat-chart {
    height: 190px;
  }

  .insights-donut {
    height: 200px;
  }
}
</style>
