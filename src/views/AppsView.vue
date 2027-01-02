<template>
  <div class="apps-view">
    <!-- Top Search Bar -->
    <div class="search-container">
      <el-input
        v-model="searchQuery"
        placeholder="搜索应用、游戏..."
        class="search-input"
        :prefix-icon="Search"
        size="large"
        @keyup.enter="handleSearch"
      >
        <template #suffix>
          <button
            v-if="searchQuery"
            type="button"
            class="search-clear"
            aria-label="清空搜索内容"
            title="清空"
            @click="searchQuery = ''"
          >
            <el-icon><CircleClose /></el-icon>
          </button>
          <el-button class="search-btn" text @click="handleSearch">
            搜索
          </el-button>
        </template>
      </el-input>
    </div>

    <!-- Device Tabs (Segmented Control) -->
    <div
      v-if="viewMode === 'home' || viewMode === 'category'"
      class="device-tabs-wrapper"
    >
      <div class="device-tabs">
        <div
          v-if="categoriesLoading"
          class="device-tabs-progress-bar"
          :style="{ width: `${skeletonProgress}%` }"
        ></div>
        <div
          class="tab-glider"
          :style="{
            transform: `translateX(${devices.findIndex(d => d.key === activeDevice) * 100}%)`,
            width: `${100 / devices.length}%`
          }"
        ></div>
        <div
          v-for="device in devices"
          :key="device.key"
          class="device-tab"
          :class="{ active: activeDevice === device.key }"
          :title="device.label"
          :aria-label="device.label"
          @click="activeDevice = device.key"
          :style="{ width: `${100 / devices.length}%` }"
        >
          <el-icon><component :is="device.icon" v-bind="device.iconProps" /></el-icon>
          <span class="tab-label">{{ device.label }}</span>
          <span
            v-if="
              deviceStats[device.key] !== undefined &&
              deviceStats[device.key] !== '' &&
              deviceStats[device.key] !== '-'
            "
            class="count-badge"
          >
            {{ deviceStats[device.key] }}
          </span>
        </div>
      </div>
    </div>

    <div v-if="viewMode === 'home'" class="home-content">
      <!-- Categories Grid -->
      <div class="categories-grid-wrapper">
        <div v-if="showHomeSkeleton" class="categories-grid categories-grid-skeleton" aria-hidden="true">
          <div v-for="i in 12" :key="`category-skeleton-${i}`" class="category-card skeleton-category-card">
            <el-skeleton animated>
              <template #template>
                <div class="category-skeleton-content">
                  <el-skeleton-item variant="h3" class="category-skeleton-title" />
                  <div class="category-skeleton-count">
                    <el-skeleton-item variant="text" class="category-skeleton-number" />
                    <el-skeleton-item variant="text" class="category-skeleton-unit" />
                  </div>
                  <el-skeleton-item variant="circle" class="category-skeleton-icon" />
                </div>
              </template>
            </el-skeleton>
          </div>
        </div>

        <transition v-else name="categories-page" mode="out-in">
          <div :key="categoryPageKey" class="categories-grid categories-page-shell">
            <div 
              v-for="(category, index) in categories" 
              :key="index"
              class="category-card"
              :style="{ '--category-color': category.color }"
              @click="handleCategoryClick(category)"
            >
              <div class="category-text">
                <div class="category-name">{{ category.name }}</div>
                <div class="category-count">
                  <span class="category-count-number">{{ formatCategoryCount(category.count) }}</span>
                  <span class="category-count-unit">应用</span>
                </div>
              </div>
              <div class="category-icon-bg">
                <el-icon><component :is="category.icon || Connection" /></el-icon>
              </div>
            </div>
          </div>
        </transition>
      </div>
    </div>

    <!-- Apps Grid (Search/Category) -->
    <div v-else class="apps-container">
      <div class="view-header">
        <h2 class="view-title">{{ pageTitle }}</h2>
        <div class="view-total-badge">
          <span>共</span>
          <strong>{{ formatCategoryCount(totalCount || appList.length) }}</strong>
          <span>个应用</span>
        </div>
      </div>

      <div class="apps-grid-container" v-loading="loading && appList.length > 0">
        <div v-if="loading && appList.length === 0" class="apps-grid">
          <div class="app-card skeleton-card" v-for="i in pageSize" :key="i">
            <el-skeleton animated>
              <template #template>
                <div class="skeleton-content">
                  <el-skeleton-item variant="image" class="skeleton-icon" />
                  <div class="skeleton-info">
                    <el-skeleton-item variant="h3" style="width: 50%; margin-bottom: 8px;" />
                    <el-skeleton-item variant="text" style="width: 80%; margin-bottom: 8px;" />
                    <div class="skeleton-meta">
                      <el-skeleton-item variant="text" style="width: 40px; height: 16px; margin-right: 8px;" />
                      <el-skeleton-item variant="text" style="width: 60px; height: 16px;" />
                    </div>
                  </div>
                  <el-skeleton-item variant="text" style="width: 50px; height: 20px; border-radius: 12px;" />
                </div>
              </template>
            </el-skeleton>
          </div>
        </div>
        <el-empty v-else-if="appList.length === 0" description="暂无应用" />
        <div class="apps-grid" v-else>
          <AppCard 
            v-for="(app, index) in appList" 
            :key="app.app_id || app.id" 
            :app="app"
            :rank="(currentPage - 1) * pageSize + index + 1"
            @click="handleAppClick"
          />
        </div>
      </div>

      <!-- Pagination：翻页加载中也保持可见，避免页码条消失/重现导致位置跳动 -->
      <div class="pagination-container" v-if="appList.length > 0 || currentPage > 1">
        <el-button 
          :disabled="currentPage === 1" 
          @click="changePage(-1)"
          circle
        >
          <el-icon><ArrowLeft /></el-icon>
        </el-button>
        <span class="page-info">{{ currentPage }} / {{ Math.ceil(totalCount / pageSize) || 1 }}</span>
        <el-button 
          :disabled="!hasMore" 
          @click="changePage(1)"
          circle
        >
          <el-icon><ArrowRight /></el-icon>
        </el-button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
defineOptions({
  name: 'AppsView'
});

import { ref, watch, computed, onActivated, onBeforeUnmount, onMounted, nextTick } from 'vue';
import { Search, Menu, Connection, CircleClose, ArrowLeft, ArrowRight } from '@element-plus/icons-vue';
// 分类图标集中在 utils 里，和「分类增长排行」共用同一份
import { CATEGORY_ICON_MAP } from '../utils/category-icons';
import { useRouter, useRoute } from 'vue-router';
import {
  getCategories,
  searchApps,
  getDevices,
  DEVICE_MAP,
  getAppsByCategory,
  getAppsByDeveloper,
} from '../services/next-api';
import AppCard from '../components/AppCard.vue';
import DeviceIcon from '../components/DeviceIcon.vue';
import { usePageActive } from '../utils/page-active';
import { useLayoutStore } from '../stores/layout';

const router = useRouter();
const route = useRoute();
const pageActive = usePageActive();
const layoutStore = useLayoutStore();
const searchQuery = ref('');
const activeDevice = ref('all');
const categories = ref<any[]>([]);
const appList = ref<any[]>([]);
const loading = ref(false);
const categoriesLoading = ref(false);
const currentPage = ref(1);
const APP_LIST_CACHE_TTL = 5 * 60 * 1000;
const APP_LIST_CACHE_LIMIT = 48;

interface AppListSnapshot {
  data: any[];
  total: number;
  hasMore: boolean;
  timestamp: number;
}

const appListSnapshots = new Map<string, AppListSnapshot>();
let appsRequestId = 0;
let activeListFilterKey = '';
let activeListRequestKey = '';
let activeListLoaded = false;

/*
 * 桌面端每页应用数量不再写死：按窗口尺寸动态计算（列数 × 行数），页码随之重算。
 * 移动端仍固定 20 个/页。列数由容器宽度 / 卡片最小宽得出，行数由视口高度估出。
 */
const DESKTOP_CARD_MIN = 240;
const GRID_GAP = 16;
const CARD_ROW_H = 106;
const GRID_TOP_OFFSET = 320;
const MOBILE_PAGE_SIZE = 20;

const isDesktop = () => window.innerWidth > 768;
const gridWidth = () => {
  const el =
    document.querySelector<HTMLElement>('.apps-grid-container') ||
    document.querySelector<HTMLElement>('.apps-container');
  return el?.clientWidth || Math.min(1200, window.innerWidth) - 40;
};
const calcPageSize = () => {
  if (!isDesktop()) return MOBILE_PAGE_SIZE;
  const columns = Math.max(1, Math.floor((gridWidth() + GRID_GAP) / (DESKTOP_CARD_MIN + GRID_GAP)));
  const rows = Math.max(3, Math.min(8, Math.floor((window.innerHeight - GRID_TOP_OFFSET) / CARD_ROW_H)));
  return columns * rows;
};
const pageSize = ref(calcPageSize());

let resizeTimer: number | null = null;
const applyPageSize = () => {
  const next = calcPageSize();
  if (next === pageSize.value) return;
  pageSize.value = next;
  // 首页分类卡片不涉及分页；不在本页时只更新每页数量，切回来发现尺寸变化再重取
  if (viewMode.value === 'home' || !pageActive.value) return;
  currentPage.value = 1;
  reloadCurrentList();
};
const handleResize = () => {
  if (resizeTimer) window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(applyPageSize, 220);
};
const totalCount = ref(0);
const hasMore = ref(false);
let categoriesRequestId = 0;
const categoryPageVersion = ref(0);
const categorySnapshots = new Map<string, any[]>();
const skeletonProgress = ref(12);
let skeletonProgressTimer: number | null = null;
let prewarmStarted = false;
/** 不在本页时被跳过的 route.query 同步：切回来要补一次 */
let routeSyncSkipped = false;

const viewMode = computed(() => {
  if (route.query.q) return 'search';
  if (route.query.category) return 'category';
  if (route.query.developer) return 'developer';
  return 'home';
});

const pageTitle = computed(() => {
  if (viewMode.value === 'search') return `"${route.query.q}" 的搜索结果`;
  if (viewMode.value === 'category') return route.query.category as string;
  if (viewMode.value === 'developer') return route.query.developer as string;
  return '应用分类';
});

const listFilterKey = () => {
  const mode = viewMode.value;
  const parts = [mode, `size=${pageSize.value}`];
  if (mode === 'search') parts.push(`q=${String(route.query.q || '').trim()}`);
  if (mode === 'category') {
    parts.push(`category=${String(route.query.category || '').trim()}`);
    parts.push(`device=${String(route.query.device || 'all')}`);
  }
  if (mode === 'developer') parts.push(`developer=${String(route.query.developer || '').trim()}`);
  return parts.join('|');
};

const appListCacheKey = () => `${listFilterKey()}|page=${currentPage.value}`;

const showHomeSkeleton = computed(() => categoriesLoading.value || categories.value.length === 0);
const categoryPageKey = computed(() => `${activeDevice.value}-${categoryPageVersion.value}`);

const deviceStats = ref<Record<string, number | string>>({
  all: '',
  phone: '-',
  tv: '-',
  tablet: '-',
  // 上游设备码 7 = 手表（不是车机）
  watch: '-',
  pc: '-'
});
let globalDeviceStats: Record<string, number | string> | null = null;
let categoryStatsRequestId = 0;

const devices = [
  { key: 'all', label: '全部', icon: Menu },
  { key: 'phone', label: '手机', icon: DeviceIcon, iconProps: { kind: 'phone' } },
  { key: 'tv', label: '智慧屏', icon: DeviceIcon, iconProps: { kind: 'tv' } },
  { key: 'tablet', label: '平板', icon: DeviceIcon, iconProps: { kind: 'tablet' } },
  { key: 'watch', label: '手表', icon: DeviceIcon, iconProps: { kind: 'watch' } },
  { key: 'pc', label: '电脑', icon: DeviceIcon, iconProps: { kind: 'pc' } }
];

const DEVICE_KEYS = new Set(devices.map((device) => device.key));

// Colors for categories
const colors = [
  '#b91c1c', '#0d9488', '#0891b2', '#15803d', '#d97706', '#7f1d1d', 
  '#7e22ce', '#0284c7', '#22c55e', '#eab308', '#dc2626', '#059669', 
  '#9333ea', '#ea580c'
];


const mapCategoryList = (list: any[]) => {
  return list.map((item: any, index: number) => ({
    ...item,
    color: colors[index % colors.length],
    count: item.count || item.app_count || 0,
    icon: CATEGORY_ICON_MAP[item.name] || item.icon || 'Connection'
  }));
};

const loadCategoriesForDevice = async (deviceKey: string) => {
  const deviceId = DEVICE_MAP[deviceKey];
  const res = await getCategories(deviceId);

  let list: any[] = [];
  if (Array.isArray(res)) {
    list = res;
  } else if (res.data && Array.isArray(res.data)) {
    list = res.data;
  } else if (res.items && Array.isArray(res.items)) {
    list = res.items;
  }

  return mapCategoryList(list);
};

const categorySnapshotRequests = new Map<string, Promise<any[]>>();

const ensureCategorySnapshot = async (deviceKey: string) => {
  const cached = categorySnapshots.get(deviceKey);
  if (cached) return cached;

  const pending = categorySnapshotRequests.get(deviceKey);
  if (pending) return pending;

  const request = loadCategoriesForDevice(deviceKey)
    .then((list) => {
      categorySnapshots.set(deviceKey, list);
      return list;
    })
    .finally(() => {
      categorySnapshotRequests.delete(deviceKey);
    });
  categorySnapshotRequests.set(deviceKey, request);
  return request;
};

/**
 * 找到该分类对应的别名组（后台 overview 里带下来的 aliases）。
 * 直接打开 /apps?category=xxx 时本地还没有快照，就先拉一次分类表再取。
 */
const resolveCategoryAliases = async (name: string, deviceKey: string): Promise<string[]> => {
  const list = await ensureCategorySnapshot(deviceKey).catch(() => []);
  const hit = list.find((item: any) => item.name === name)?.aliases;
  if (Array.isArray(hit) && hit.length) return hit;
  return [name];
};

const startSkeletonProgress = () => {
  if (skeletonProgressTimer) {
    clearInterval(skeletonProgressTimer);
  }

  skeletonProgress.value = 12;
  skeletonProgressTimer = window.setInterval(() => {
    if (skeletonProgress.value < 78) {
      skeletonProgress.value += 7;
    } else if (skeletonProgress.value < 92) {
      skeletonProgress.value += 1;
    }
  }, 180);
};

const stopSkeletonProgress = () => {
  if (skeletonProgressTimer) {
    clearInterval(skeletonProgressTimer);
    skeletonProgressTimer = null;
  }
  skeletonProgress.value = 100;
  window.setTimeout(() => {
    if (!showHomeSkeleton.value) {
      skeletonProgress.value = 12;
    }
  }, 180);
};

const prewarmCategorySnapshots = async () => {
  if (prewarmStarted) return;
  prewarmStarted = true;

  await Promise.all(
    devices.map(async ({ key }) => {
      try {
        await ensureCategorySnapshot(key);
      } catch (error) {
        console.warn(`Failed to prewarm categories for ${key}`, error);
      }
    })
  );
};

const formatDeviceStat = (value: unknown) => {
  const count = Number(value) || 0;
  if (count > 10000) return `${(count / 10000).toFixed(1)}w`;
  if (count > 1000) return `${(count / 1000).toFixed(1)}k`;
  return String(count);
};

const fetchDeviceStats = async () => {
  if (globalDeviceStats) {
    deviceStats.value = { ...globalDeviceStats };
    return;
  }

  try {
    const res = await getDevices();
    let list: any[] = [];
    if (Array.isArray(res)) list = res;
    else if (res.data && Array.isArray(res.data)) list = res.data;
    else if (res.items && Array.isArray(res.items)) list = res.items;

    // Map API response to our local stats
    // Assuming list items have { id, count } or similar
    // We reverse map ID to key
    const idToKey: Record<number, string> = {};
    Object.entries(DEVICE_MAP).forEach(([key, val]) => {
      if (val !== undefined) idToKey[val] = key;
    });

    const next: Record<string, number | string> = {
      all: '',
      phone: '-',
      tv: '-',
      tablet: '-',
      watch: '-',
      pc: '-'
    };
    list.forEach((item: any) => {
      const key = idToKey[item.id || item.device_id || item.code];
      if (key) next[key] = formatDeviceStat(item.count || item.app_count || 0);
     });
    globalDeviceStats = next;
    deviceStats.value = { ...next };
  } catch (e) {
    console.error('Failed to fetch device stats', e);
  }
};

const findCategoryForDevice = (list: any[], categoryName: string) =>
  list.find(
    (item) =>
      item?.name === categoryName ||
      (Array.isArray(item?.aliases) && item.aliases.includes(categoryName))
  );

const fetchCategoryDeviceStats = async (categoryName: string) => {
  const requestId = ++categoryStatsRequestId;
  const immediate: Record<string, number | string> = {};
  devices.forEach(({ key }) => {
    const cached = categorySnapshots.get(key);
    if (!cached) {
      immediate[key] = '-';
      return;
    }
    const item = findCategoryForDevice(cached, categoryName);
    immediate[key] = item ? formatDeviceStat(item.count) : '0';
  });
  deviceStats.value = immediate;

  const entries = await Promise.all(
    devices.map(async ({ key }) => {
      try {
        const list = await ensureCategorySnapshot(key);
        const item = findCategoryForDevice(list, categoryName);
        return [key, item ? formatDeviceStat(item.count) : '0'] as const;
      } catch {
        return [key, ''] as const;
      }
    })
  );
  if (requestId !== categoryStatsRequestId) return;
  deviceStats.value = Object.fromEntries(entries);
};

const fetchCategories = async () => {
  const requestId = ++categoriesRequestId;
  const deviceKey = activeDevice.value;
  const cachedCategories = categorySnapshots.get(deviceKey);

  if (cachedCategories) {
    categories.value = cachedCategories;
  } else {
    categories.value = [];
  }

  categoriesLoading.value = true;
  try {
    const mappedCategories = await loadCategoriesForDevice(deviceKey);

    if (requestId === categoriesRequestId) {
      /*
       * 只有分类内容真的变了才换 key（换 key 会播一次翻页动画）。
       * 之前每次进页面都重新拉一遍、无脑换 key，于是每次进来分类区都自己「翻」一下，
       * 看着很怪；内容一样时就地更新，不播动画。
       */
      const previous = categorySnapshots.get(deviceKey) || [];
      const changed =
        previous.length !== mappedCategories.length ||
        previous.some((item, index) => {
          const next = mappedCategories[index];
          return (
            !next ||
            item?.name !== next.name ||
            item?.count !== next.count ||
            item?.color !== next.color
          );
        });

      categorySnapshots.set(deviceKey, mappedCategories);
      categories.value = mappedCategories;
      if (changed) categoryPageVersion.value += 1;
      void prewarmCategorySnapshots();
    }
  } catch (error) {
    console.error('Failed to fetch categories:', error);
  } finally {
    if (requestId === categoriesRequestId) {
      categoriesLoading.value = false;
    }
  }
};

const formatCategoryCount = (count: unknown) => {
  const n = typeof count === 'number' ? count : Number(count);
  if (!Number.isFinite(n)) return String(count ?? '-');
  try {
    return new Intl.NumberFormat('zh-CN').format(n);
  } catch {
    return String(n);
  }
};

const rememberAppList = (
  key: string,
  data: any[],
  total: number,
  hasMoreValue: boolean
) => {
  if (appListSnapshots.size >= APP_LIST_CACHE_LIMIT) {
    const oldestKey = appListSnapshots.keys().next().value;
    if (oldestKey) appListSnapshots.delete(oldestKey);
  }
  appListSnapshots.set(key, {
    data,
    total,
    hasMore: hasMoreValue,
    timestamp: Date.now()
  });
};

const fetchApps = async (): Promise<boolean> => {
  const requestId = ++appsRequestId;
  const cacheKey = appListCacheKey();
  const cached = appListSnapshots.get(cacheKey);

  if (cached && Date.now() - cached.timestamp < APP_LIST_CACHE_TTL) {
    appList.value = cached.data;
    totalCount.value = cached.total;
    hasMore.value = cached.hasMore;
    loading.value = false;
    return true;
  }

  loading.value = true;
  if (currentPage.value === 1) {
    appList.value = [];
    totalCount.value = 0;
  }
  
  try {
    let res: any;
    if (viewMode.value === 'search') {
      const q = route.query.q as string;
      if (q) {
        searchQuery.value = q; // Sync input
        res = await searchApps(q, currentPage.value, pageSize.value);
      }
    } else if (viewMode.value === 'category') {
      const cat = route.query.category as string;
      const deviceKey = route.query.device as string | undefined;
      const deviceId = deviceKey && DEVICE_KEYS.has(deviceKey) ? DEVICE_MAP[deviceKey] : undefined;
      if (cat) {
        // 分类卡片上的数量是整个别名组的合计，这里要用同一组别名查，数字才对得上
        const aliases = await resolveCategoryAliases(cat, deviceKey && DEVICE_KEYS.has(deviceKey) ? deviceKey : 'all');
        res = await getAppsByCategory(cat, currentPage.value, pageSize.value, deviceId, aliases);
      }
    } else if (viewMode.value === 'developer') {
      const developer = typeof route.query.developer === 'string' ? route.query.developer.trim() : '';
      if (developer) {
        res = await getAppsByDeveloper(developer, currentPage.value, pageSize.value);
      }
    }

    if (requestId !== appsRequestId) return false;

    if (res) {
      let list = [];
      if (Array.isArray(res)) {
        list = res;
      } else if (res.data && Array.isArray(res.data)) {
        list = res.data;
      }
      if (typeof res.total === 'number') {
        totalCount.value = res.total;
      }
      appList.value = list;
      
      if (totalCount.value > 0) {
        hasMore.value = currentPage.value * pageSize.value < totalCount.value;
      } else {
        // Fallback Heuristic
        hasMore.value = list.length >= pageSize.value;
      }
      rememberAppList(cacheKey, list, totalCount.value, hasMore.value);
    } else {
      appList.value = [];
      hasMore.value = false;
    }
    return Boolean(res);
  } catch (error) {
    if (requestId !== appsRequestId) return false;
    console.error('Failed to fetch apps:', error);
    appList.value = [];
    hasMore.value = false;
    return false;
  } finally {
    if (requestId === appsRequestId) loading.value = false;
  }
};

const reloadCurrentList = () => {
  const filterKey = listFilterKey();
  activeListFilterKey = filterKey;
  activeListRequestKey = filterKey;
  activeListLoaded = false;

  void fetchApps().then((ok) => {
    if (activeListFilterKey !== filterKey) return;
    activeListLoaded = ok;
    if (activeListRequestKey === filterKey) activeListRequestKey = '';
  });
};

/* 翻页：先取数，等新列表渲染完再滚到列表顶部，避免滚动位置被骨架高度变化夹住。 */
const changePage = async (delta: number) => {
  const newPage = currentPage.value + delta;
  if (newPage < 1) return;
  currentPage.value = newPage;
  const ok = await fetchApps();
  if (!ok) activeListLoaded = false;
  await nextTick();
  const anchor = document.querySelector('.apps-grid-container') as HTMLElement | null;
  if (anchor) {
    anchor.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
};

const handleSearch = () => {
  if (!searchQuery.value) return;
  router.push({ query: { ...route.query, q: searchQuery.value } });
};

const handleCategoryClick = (category: any) => {
  router.push({
    query: {
      category: category.name,
      ...(activeDevice.value !== 'all' ? { device: activeDevice.value } : {})
    }
  });
};

const handleBack = () => {
  searchQuery.value = '';

  /*
   * 从站内别处点进某个分类（首页「分类榜」的条目、应用详情里的分类等）时，
   * 顶部返回应该回到来的那个页面，而不是一律回分类首页。
   *
   * 只有「来路不是应用页自己」才走 history 后退：应用页里换分类 / 搜索会产生
   * 一串 /apps?... 历史，那种情况下还是按原样一步回到分类首页，
   * 免得返回按钮变成"一步步退回刚才搜过的词"。
   */
  const from = (window.history.state as { back?: string | null } | null)?.back || '';
  if (from && from.split('?')[0] !== '/apps') {
    router.back();
    return;
  }

  // 应用页内部进来的：回到分类首页，保留当前设备（否则会掉回「全部」）
  router.push({ query: activeDevice.value === 'all' ? {} : { device: activeDevice.value } });
};

const handleAppClick = async (app: any) => {
  const appId = app.app_id || app.id;
  if (!appId) return;

  router.push({ 
    name: 'next-app-detail', 
    params: { id: appId },
    query: { title: app.name }
  });
};

/*
 * route.query 是全局的，离开 /apps 时它也会变、watch 跟着跑一遍取数；
 * 页面在 keep-alive 里没卸载，所以要自己判断在不在本页，跳过的那次切回来由 onActivated 补。
 */
const syncFromRoute = () => {
  routeSyncSkipped = false;
  const routeDevice = route.query.device;
  if (typeof routeDevice === 'string' && DEVICE_KEYS.has(routeDevice)) {
    activeDevice.value = routeDevice;
  } else if (viewMode.value !== 'search') {
    activeDevice.value = 'all';
  }

  if (viewMode.value === 'home') {
    layoutStore.setPageInfo('应用', false);
  } else {
    layoutStore.setPageInfo('应用', true, handleBack);
  }

  if (viewMode.value === 'home') {
    activeListFilterKey = '';
    activeListRequestKey = '';
    activeListLoaded = false;
    fetchCategories();
    fetchDeviceStats();
  } else {
    const filterKey = listFilterKey();
    const canReuse =
      filterKey === activeListFilterKey &&
      (activeListLoaded || activeListRequestKey === filterKey);

    if (!canReuse) {
      currentPage.value = 1;
      reloadCurrentList();
      if (viewMode.value === 'category') {
        const categoryName = typeof route.query.category === 'string' ? route.query.category : '';
        if (categoryName) void fetchCategoryDeviceStats(categoryName);
      }
    }
  }
};

watch(
  () => route.query,
  () => {
    if (route.name !== 'apps' || !pageActive.value) {
      routeSyncSkipped = true;
      return;
    }
    syncFromRoute();
  },
  { immediate: true }
);

onActivated(() => {
  if (!routeSyncSkipped) return;
  syncFromRoute();
});

watch(activeDevice, (key) => {
  if (viewMode.value === 'home') {
    fetchCategories();
  }

  /*
   * 把当前设备写进地址栏（?device=xxx）：
   * 之前只在组件内存里记着，点进应用详情再返回 / 刷新页面 / 复制链接时都会掉回「全部」。
   * 这里用 replace 不进历史，避免每切一次设备多一条后退记录。
   */
  if (viewMode.value === 'search') return;
  const nextDevice = key === 'all' ? '' : String(key);
  if (String(route.query.device || '') === nextDevice) return;
  const nextQuery: Record<string, any> = { ...route.query };
  if (nextDevice) nextQuery.device = nextDevice;
  else delete nextQuery.device;
  router.replace({ query: nextQuery });
});

watch(showHomeSkeleton, (visible) => {
  if (visible) {
    startSkeletonProgress();
  } else {
    stopSkeletonProgress();
  }
}, { immediate: true });

onMounted(() => {
  // 挂载后测量一次实际容器宽度，纠正初始估算误差
  applyPageSize();
  window.addEventListener('resize', handleResize);
});

onBeforeUnmount(() => {
  if (skeletonProgressTimer) {
    clearInterval(skeletonProgressTimer);
  }
  if (resizeTimer) {
    window.clearTimeout(resizeTimer);
  }
  window.removeEventListener('resize', handleResize);
});

</script>

<style scoped>
.apps-view {
  padding: 20px;
  max-width: 1200px;
  margin: 0 auto;
}

.search-container {
  width: 100%;
  max-width: 800px;
  margin: 4px auto 24px;
}

.search-input {
  --el-input-border-color: transparent;
  --el-input-hover-border-color: transparent;
  --el-input-focus-border-color: transparent;
}

.search-input :deep(.el-input__wrapper) {
  border-radius: 50px;
  background-color: var(--el-bg-color);
  box-shadow: none;
  border: 1px solid var(--el-border-color);
  padding-left: 20px;
  padding-right: 10px;
  transition: all 0.3s ease;
  z-index: 1;
}

.search-input :deep(.el-input__wrapper.is-focus) {
  box-shadow: none;
  border-color: var(--el-color-primary);
  z-index: 2;
}

.search-clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  margin-right: 8px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--el-text-color-secondary);
  cursor: pointer;
  line-height: 1;
}

.search-clear:hover {
  color: var(--el-color-primary);
}

.search-btn {
  background-color: transparent;
  border-radius: 50px;
  height: 32px;
  padding: 0 16px;
  color: var(--el-text-color-primary);
  font-weight: 600;
  font-size: 14px;
  border: none;
  box-shadow: none;
  transition: all 0.3s;
  margin-left: 5px;
}

.search-btn:hover {
  background-color: var(--el-fill-color);
  color: var(--el-color-primary);
}

.search-btn:active {
  background-color: var(--el-fill-color-darker);
  transform: translateY(0);
}

.device-tabs-wrapper {
  display: flex;
  justify-content: center;
  margin-bottom: 24px;
}

.device-tabs {
  display: flex;
  position: relative;
  background-color: var(--el-fill-color);
  border-radius: 50px;
  border: 4px solid var(--el-fill-color);
  padding: 0;
  width: 100%;
  max-width: 800px;
  box-shadow: inset 0 1px 3px rgba(0,0,0,0.06);
  box-sizing: border-box;
}

.home-content {
  position: relative;
}

.categories-grid-wrapper {
  position: relative;
}

.categories-page-shell {
  width: 100%;
}

.categories-grid-skeleton {
  pointer-events: none;
}

.categories-grid-skeleton .category-card {
  min-height: 72px;
}

.skeleton-category-card {
  position: relative;
  overflow: hidden;
  isolation: isolate;
  cursor: default;
}

.device-tabs-progress-bar {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  z-index: 0;
  border-radius: 999px;
  background:
    linear-gradient(90deg, rgba(64, 158, 255, 0.1) 0%, rgba(64, 158, 255, 0.2) 100%);
  transition: width 0.2s linear;
  pointer-events: none;
}

.category-skeleton-content {
  display: flex;
  flex-direction: column;
  min-height: 72px;
}

.category-skeleton-title {
  width: 44%;
  height: 22px;
  margin-bottom: 14px;
}

.category-skeleton-count {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-top: auto;
}

.category-skeleton-number {
  width: 68px;
  height: 24px;
}

.category-skeleton-unit {
  width: 32px;
  height: 16px;
}

.category-skeleton-icon {
  width: 42px;
  height: 42px;
  margin-top: 18px;
  align-self: flex-end;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.categories-page-enter-active,
.categories-page-leave-active {
  transition: opacity 0.28s ease, transform 0.28s ease, filter 0.28s ease;
}

.categories-page-enter-from {
  opacity: 0;
  transform: translateX(28px) rotateY(-10deg);
  filter: blur(2px);
}

.categories-page-leave-to {
  opacity: 0;
  transform: translateX(-28px) rotateY(10deg);
  filter: blur(2px);
}

.tab-glider {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  background-color: var(--el-bg-color);
  border-radius: 50px;
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  box-shadow: 0 2px 8px rgba(0,0,0,0.12);
  z-index: 1;
}

.device-tab {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px 4px;
  border-radius: 50px;
  cursor: pointer;
  transition: color 0.3s;
  color: var(--el-text-color-regular);
  font-size: 14px;
  position: relative;
  z-index: 2;
  white-space: nowrap;
}

.device-tab:hover {
  color: var(--el-text-color-primary);
}

.device-tab.active {
  color: var(--el-color-primary);
  font-weight: 600;
}

.tab-label {
  display: inline-block;
}

.count-badge {
  font-size: 10px;
  background-color: var(--el-fill-color-darker);
  color: var(--el-text-color-secondary);
  padding: 0 4px;
  border-radius: 10px;
  line-height: 14px;
  height: 14px;
  min-width: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0.9;
  transition: all 0.3s;
}

.device-tab.active .count-badge {
  background-color: var(--el-color-primary);
  color: white;
}

.categories-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 12px;
}

.category-card {
  --category-color: var(--el-color-primary);
  min-height: 72px;
  border-radius: 16px;
  padding: 12px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  border: 1px solid color-mix(in srgb, var(--category-color) 20%, var(--el-border-color-lighter));
  background: color-mix(in srgb, var(--category-color) 8%, var(--el-bg-color));
  color: var(--el-text-color-primary);
  cursor: pointer;
  position: relative;
  overflow: hidden;
  box-shadow: var(--el-box-shadow-light);
  transition: border-color 0.18s ease, background-color 0.18s ease, box-shadow 0.18s ease;
}

.view-header {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 24px;
  position: relative;
  min-height: 32px;
}

.view-title {
  flex: 1 1 auto;
  min-width: 0;
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  line-height: 1.35;
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.view-total-badge {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 30px;
  padding: 0 10px 0 9px;
  box-sizing: border-box;
  border: 1px solid var(--el-border-color-light);
  border-radius: 9px;
  background: color-mix(in srgb, var(--el-fill-color-light) 72%, var(--el-bg-color));
  color: var(--el-text-color-secondary);
  font-size: 11.5px;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
}

.view-total-badge::before {
  width: 6px;
  height: 6px;
  margin-right: 2px;
  border-radius: 50%;
  background: var(--el-color-primary);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--el-color-primary) 12%, transparent);
  content: '';
  flex: 0 0 auto;
}

.view-total-badge strong {
  color: var(--el-text-color-primary);
  font-size: 14.5px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}

.apps-grid {
  display: grid;
  /* 列数完全由容器宽度决定：卡片最小 280px，放不下就自动减列，够宽就自动加列。
     min(100%, 280px) 避免容器比 280px 还窄时溢出。 */
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr));
  column-gap: 16px;
  row-gap: 16px;
  padding-bottom: 24px;
}

/* 网格容器不加 min-height，让页码条贴着内容走，避免翻页时出现大段空白。 */
.apps-grid-container {
  min-height: 0;
}

.category-card:hover {
  border-color: color-mix(in srgb, var(--category-color) 42%, var(--el-border-color));
  background: color-mix(in srgb, var(--category-color) 11%, var(--el-bg-color));
  box-shadow:
    0 8px 18px -12px color-mix(in srgb, var(--category-color) 45%, rgba(15, 23, 42, 0.35));
}

.categories-grid-skeleton .category-card {
  background: var(--el-fill-color-extra-light);
  border-color: var(--el-border-color-lighter);
  box-shadow: none;
  transform: none;
}

.category-text {
  position: relative;
  z-index: 1;
  min-width: 0;
}

.category-name {
  font-size: 15px;
  font-weight: 600;
  line-height: 1.25;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.category-count {
  display: flex;
  align-items: baseline;
  gap: 3px;
  margin-top: 3px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}

.category-count-number {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  font-variant-numeric: tabular-nums;
}

.category-icon-bg {
  /* 水印图标绝对定位在右侧，不占文字宽度，窄卡片上名称才不会被截断 */
  position: absolute;
  right: 8px;
  top: 50%;
  font-size: 46px;
  color: var(--category-color);
  opacity: 0.2;
  transform: translateY(-50%) rotate(-10deg);
  transition: transform 0.18s ease, opacity 0.18s ease;
  pointer-events: none;
  z-index: 0;
}

.category-card:hover .category-icon-bg,
.category-card:active .category-icon-bg {
  opacity: 0.26;
  transform: translateY(-50%) translateX(-2px) scale(1.08) rotate(-6deg);
}

/* Dark mode adjustments */
.dark .search-input :deep(.el-input__wrapper) {
  background-color: var(--el-bg-color-overlay);
}

/* Mobile Responsive */
@media (max-width: 768px) {
  .apps-view {
    padding: 14px;
  }

  .search-container {
    margin: 0 auto 16px;
  }

  .device-tabs-wrapper {
    margin-bottom: 16px;
  }

  .device-tab .tab-label,
  .device-tab .count-badge {
    display: none;
  }
  
  .device-tab {
    padding: 10px 2px;
  }

  .device-tab .el-icon {
    display: inline-flex;
    font-size: 19px;
  }

  .categories-grid {
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
  }

  .category-card {
    padding: 10px 12px;
    min-height: 64px;
    gap: 4px;
  }

  .category-name {
    font-size: 14px;
  }

  .category-count {
    margin-top: 2px;
    font-size: 11px;
  }

  .category-count-number {
    font-size: 12px;
  }

  .category-icon-bg {
    font-size: 36px;
    right: 4px;
  }

  .view-header {
    gap: 10px;
  }

  .view-title {
    font-size: 18px;
  }

  .view-total-badge {
    height: 28px;
    padding: 0 8px;
    font-size: 11px;
  }

  .view-total-badge strong {
    font-size: 13px;
  }
}

.pagination-container {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 16px;
  margin-top: 20px;
  padding-bottom: 40px;
}

.page-info {
  font-size: 14px;
  color: var(--el-text-color-secondary);
}

/* Skeleton Loader */
.skeleton-card {
  background: var(--el-bg-color);
  border-radius: 12px;
  padding: 12px;
  border: 1px solid var(--el-border-color-lighter);
  height: 100%;
  box-sizing: border-box;
}

.skeleton-content {
  display: flex;
  align-items: center;
  width: 100%;
  min-height: 84px;
}

.skeleton-icon {
  width: 56px !important;
  height: 56px !important;
  border-radius: 12px;
  margin-right: 12px;
  flex-shrink: 0;
}

.skeleton-info {
  flex: 1;
  min-width: 0;
  margin-right: 8px;
}

.skeleton-meta {
  display: flex;
}

@media (min-width: 1280px) {
  .categories-grid {
    grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
  }

  .category-card,
  .categories-grid-skeleton .category-card {
    min-height: 80px;
  }

  .category-skeleton-content {
    min-height: 80px;
  }

  .skeleton-card {
    padding: 14px;
  }

  .skeleton-icon {
    width: 60px !important;
    height: 60px !important;
  }
}

@media (max-width: 768px) {
  .categories-grid-skeleton .category-card {
    min-height: 64px;
  }

  .category-skeleton-content {
    min-height: 64px;
  }

  .category-skeleton-title {
    width: 54%;
    height: 18px;
    margin-bottom: 10px;
  }

  .category-skeleton-number {
    width: 54px;
    height: 18px;
  }

  .category-skeleton-unit {
    width: 24px;
    height: 14px;
  }

  .category-skeleton-icon {
    width: 34px;
    height: 34px;
    margin-top: 12px;
  }

  .skeleton-card {
    padding: 10px;
    border-radius: 10px;
  }

  .skeleton-content {
    min-height: 72px;
  }

  .skeleton-icon {
    width: 48px !important;
    height: 48px !important;
    border-radius: 10px;
    margin-right: 10px;
  }

  .skeleton-info {
    margin-right: 6px;
  }
}

@media (max-width: 480px) {
  .view-header {
    min-height: 30px;
  }

  .view-total-badge {
    height: 27px;
    padding: 0 7px;
    font-size: 10.5px;
  }

  .view-total-badge strong {
    font-size: 12.5px;
  }

  .categories-grid-skeleton .category-card {
    min-height: 60px;
  }

  .category-skeleton-content {
    min-height: 60px;
  }

  .category-skeleton-title {
    width: 58%;
    height: 16px;
    margin-bottom: 8px;
  }

  .category-skeleton-number {
    width: 46px;
    height: 16px;
  }

  .category-skeleton-unit {
    width: 20px;
    height: 12px;
  }

  .category-skeleton-icon {
    width: 28px;
    height: 28px;
    margin-top: 10px;
  }

  .skeleton-card {
    padding: 8px;
  }

  .skeleton-content {
    min-height: 64px;
  }

  .skeleton-icon {
    width: 42px !important;
    height: 42px !important;
    margin-right: 8px;
  }

  .skeleton-meta {
    gap: 6px;
  }
}

</style>
