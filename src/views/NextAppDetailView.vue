<template>
  <div class="app-detail-view">
    <!-- 首次加载：按详情页形状给骨架，避免整页空白 -->
    <div v-if="loading && !appDetail" class="detail-shell detail-skeleton">
      <el-skeleton animated>
        <template #template>
          <div class="skel-header">
            <el-skeleton-item variant="image" class="skel-icon" />
            <div class="skel-title">
              <el-skeleton-item variant="h1" style="width: 36%" />
              <el-skeleton-item variant="text" style="width: 52%" />
            </div>
          </div>
          <div class="skel-row">
            <el-skeleton-item v-for="i in 4" :key="`s-${i}`" variant="rect" class="skel-stat" />
          </div>
          <div class="skel-row">
            <el-skeleton-item variant="rect" class="skel-block" />
            <el-skeleton-item variant="rect" class="skel-block" />
          </div>
        </template>
      </el-skeleton>
    </div>
    <div class="detail-shell" v-if="appDetail">
      <!-- 头部：图标 + 名称 + 关键指标 + 操作 -->
      <header class="hero-card">
        <el-image :src="appDetail.icon_url" class="hero-icon" fit="cover">
          <template #error>
            <div class="image-slot">
              <el-icon><Picture /></el-icon>
            </div>
          </template>
        </el-image>

        <div class="hero-main">
          <div class="hero-head">
            <h1 class="hero-name">{{ appDetail.name }}</h1>
            <span v-if="appDetail.kind_name" class="hero-tag">{{ appDetail.kind_name }}</span>
          </div>
          <p class="hero-sub" :title="appDetail.pkg_name">
            {{ appDetail.developer_name || '未知开发者' }}
            <span class="hero-dot">·</span>
            <span class="hero-pkg">{{ appDetail.pkg_name || '—' }}</span>
          </p>

          <!-- 关键指标：评分 / 下载量 / 大小 / 版本 -->
          <div class="hero-stats">
            <div class="stat">
              <span class="stat-value">{{ appDetail.average_rating || appDetail.rating_score || '—' }}</span>
              <span class="stat-label">评分</span>
            </div>
            <div class="stat">
              <span class="stat-value" :title="rawDownloadCount">{{ downloadText }}</span>
              <span class="stat-label">下载量</span>
            </div>
            <div class="stat">
              <span class="stat-value">{{ appDetail.size_str || formatSize(appDetail.size) }}</span>
              <span class="stat-label">大小</span>
            </div>
            <div class="stat">
              <span class="stat-value">{{ appDetail.version || appDetail.app_version || '—' }}</span>
              <span class="stat-label">版本</span>
            </div>
          </div>
        </div>

        <div class="hero-actions">
          <el-button type="primary" round @click="handleInstall">获取</el-button>
          <el-tooltip content="分享本页" placement="bottom" :show-after="200">
            <el-button round @click="copyLink" aria-label="分享">
              <el-icon><HarmonyShareIcon /></el-icon>
            </el-button>
          </el-tooltip>
        </div>
      </header>

      <AppScreenshotGallery
        class="detail-screenshots"
        :source="appDetail"
        :app-name="appDetail.name"
      />

      <!-- 正文：左侧介绍，右侧详细信息 -->
      <div class="detail-body">
        <!-- 左栏：应用介绍 + 更新记录竖排（同一容器，介绍不长时不留空隙） -->
        <div class="detail-main">
          <section
            class="panel intro-panel"
            :style="introPanelStyle"
          >
            <h2 class="panel-title">应用介绍</h2>
            <div class="intro-body">
              <p class="panel-text">{{ appDetail.description || appDetail.intro || '暂无介绍' }}</p>

              <template v-if="newFeatures">
                <h2 class="panel-title is-spaced">新版本特性</h2>
                <p class="panel-text">{{ newFeatures }}</p>
              </template>
            </div>
          </section>

          <section
            v-if="updateRecords.length"
            class="panel update-panel"
            :style="updatePanelStyle"
          >
            <div class="update-header">
              <h2 class="update-title">
                <el-icon><Clock /></el-icon>
                更新记录
                <span class="update-count">({{ updateRecords.length }})</span>
              </h2>
            </div>

            <div class="update-body">
              <ol class="update-list">
                <li v-for="item in updateRecords" :key="item.key" class="update-item">
                  <div class="update-item-head">
                    <span class="update-version">{{ item.version }}</span>
                    <span class="update-date">{{ item.dateText }}</span>
                  </div>
                  <p v-if="item.description" class="update-desc">{{ item.description }}</p>
                </li>
              </ol>
            </div>
          </section>
        </div>

        <aside ref="sideRef" class="side">
          <!-- 区域一：应用信息 -->
          <section class="panel">
            <h2 class="panel-title">应用信息</h2>
            <dl class="info-list">
              <div class="info-row">
                <dt>分类</dt>
                <dd>{{ appDetail.kind_name || '—' }}</dd>
              </div>
              <div class="info-row">
                <dt>开发者</dt>
                <dd :title="appDetail.developer_name">{{ appDetail.developer_name || '—' }}</dd>
              </div>
              <div v-if="appDetail.listed_at" class="info-row">
                <dt>上架时间</dt>
                <dd>{{ formatDate(appDetail.listed_at) }}</dd>
              </div>
              <div class="info-row">
                <dt>更新时间</dt>
                <dd>{{ updatedAtText }}</dd>
              </div>
              <div v-if="ratingCount" class="info-row">
                <dt>评分人数</dt>
                <dd>{{ ratingCount.toLocaleString('zh-CN') }} 人</dd>
              </div>
            </dl>

            <div v-if="appDetail.privacy_url" class="privacy-row">
              <span class="privacy-label">隐私政策</span>
              <el-button size="small" round tag="a" :href="appDetail.privacy_url" target="_blank" rel="noopener">
                查看
              </el-button>
            </div>
          </section>

          <!-- 区域二：技术信息 -->
          <section class="panel">
            <h2 class="panel-title">技术信息</h2>
            <dl class="info-list">
              <div v-if="deviceItems.length" class="info-row is-stacked">
                <dt>支持设备</dt>
                <dd class="device-chips">
                  <span
                    v-for="item in deviceItems"
                    :key="item.key"
                    class="chip is-icon-only"
                    :title="item.label"
                    :aria-label="item.label"
                  >
                    <el-icon><DeviceIcon :kind="item.kind" /></el-icon>
                  </span>
                </dd>
              </div>
              <div v-if="sdkPills.length" class="info-row is-stacked">
                <dt>API 级别</dt>
                <dd class="device-chips">
                  <span v-for="pill in sdkPills" :key="pill" class="chip">{{ pill }}</span>
                </dd>
              </div>
              <div class="info-row">
                <dt>应用 ID</dt>
                <dd class="is-mono" :title="appDetail.app_id">{{ appDetail.app_id || '—' }}</dd>
              </div>
              <div class="info-row">
                <dt>包名</dt>
                <dd class="is-mono" :title="appDetail.pkg_name">{{ appDetail.pkg_name || '—' }}</dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>

      <section v-if="sameDeveloperApps.length" class="recommend-block">
        <header class="recommend-head">
          <div class="recommend-title-wrap">
            <h2>同开发者应用</h2>
            <span :title="appDetail.developer_name">{{ appDetail.developer_name }}</span>
          </div>
          <button type="button" class="recommend-more" @click="viewDeveloperApps">
            查看全部
            <el-icon><ArrowRight /></el-icon>
          </button>
        </header>
        <div class="recommend-grid">
          <AppCard
            v-for="app in sameDeveloperApps"
            :key="`developer-${app.app_id || app.id || app.pkg_name}`"
            :app="app"
            @click="openRecommendedApp(app)"
          />
        </div>
      </section>

      <section v-if="similarCategoryApps.length" class="recommend-block">
        <header class="recommend-head">
          <div class="recommend-title-wrap">
            <h2>同类应用</h2>
            <span :title="appDetail.kind_name">{{ appDetail.kind_name }}</span>
          </div>
          <button type="button" class="recommend-more" @click="viewCategoryApps">
            查看全部
            <el-icon><ArrowRight /></el-icon>
          </button>
        </header>
        <div class="recommend-grid">
          <AppCard
            v-for="app in similarCategoryApps"
            :key="`category-${app.app_id || app.id || app.pkg_name}`"
            :app="app"
            @click="openRecommendedApp(app)"
          />
        </div>
      </section>
    </div>

    <el-empty v-else-if="!loading" description="未找到应用信息" />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onActivated, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ArrowRight, Clock, Picture } from '@element-plus/icons-vue';
import HarmonyShareIcon from '../components/HarmonyShareIcon.vue';
import AppScreenshotGallery from '../components/AppScreenshotGallery.vue';
import AppCard from '../components/AppCard.vue';
import DeviceIcon, { type DeviceKind } from '../components/DeviceIcon.vue';
import { ElMessage } from 'element-plus';
import { getAppDetail, getAppsByCategory, getAppsByDeveloper } from '../services/next-api';
import { hmApi } from '../services/hm-api';
import { useLayoutStore } from '../stores/layout';
import { goBackOrHome } from '../utils/route-scroll';
import { buildAppShareMeta, clearPageShareMeta, setPageShareMeta, shareCurrentPage } from '../utils/page-share';
import { selectRecommendedApps } from '../utils/app-recommendations';

const route = useRoute();
const router = useRouter();
const layoutStore = useLayoutStore();
const loading = ref(false);
const appDetail = ref<any>(null);
/** 版本快照（apps/metrics/{pkg}）：更新记录取自这里 */
const metrics = ref<any[]>([]);
const RECOMMEND_LIMIT = 8;
const DESKTOP_LAYOUT_MIN_WIDTH = 1001;
const isDesktopLayout = ref(
  typeof window !== 'undefined' && window.innerWidth >= DESKTOP_LAYOUT_MIN_WIDTH
);
const sameDeveloperApps = ref<any[]>([]);
const similarCategoryApps = ref<any[]>([]);
let recommendRequestId = 0;

/** 新版本说明：上游字段名不固定，兜一下 */
const newFeatures = computed(() => appDetail.value?.new_features || appDetail.value?.upgrade_msg || '');

/*
 * 更新记录：上游 apps/metrics/{pkg} 每个版本一条快照（可能重复），
 * 按版本去重后用 release_date 从新到旧排；created_at 是抓取时刻，不能当发布日期。
 */
const metricReleaseMs = (metric: any) => {
  const raw = metric?.release_date ?? metric?.releaseDate ?? metric?.created_at;
  const numeric = typeof raw === 'number' || (typeof raw === 'string' && /^\d+$/.test(raw.trim())) ? Number(raw) : NaN;
  if (Number.isFinite(numeric) && numeric > 0) return numeric < 1e12 ? numeric * 1000 : numeric;
  const parsed = new Date(String(raw ?? ''));
  return Number.isFinite(parsed.getTime()) ? parsed.getTime() : 0;
};

/** 列表里日期只到天 */
const formatUpdateDay = (ms: number) => {
  if (!ms) return '—';
  const date = new Date(ms);
  return `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()}`;
};

const updateRecords = computed(() => {
  const bestByVersion = new Map<string, any>();
  for (const metric of metrics.value) {
    const version = String(metric?.version ?? metric?.version_name ?? '').trim();
    if (!version) continue;
    const previous = bestByVersion.get(version);
    if (!previous || metricReleaseMs(previous) < metricReleaseMs(metric)) bestByVersion.set(version, metric);
  }
  return Array.from(bestByVersion.entries())
    .map(([version, metric]) => {
      const time = metricReleaseMs(metric);
      return {
        key: version,
        version,
        time,
        dateText: formatUpdateDay(time),
        description: String(metric?.new_features ?? metric?.upgrade_msg ?? '').trim()
      };
    })
    .sort((a, b) => b.time - a.time);
});

/** 更新记录是次要信息：详情渲染后再补请求，失败按无记录处理 */
const loadUpdateRecords = async () => {
  const pkg = appDetail.value?.pkg_name;
  if (!pkg) return;
  try {
    const res: any = await hmApi.get<any>(`apps/metrics/${encodeURIComponent(pkg)}`);
    const data = res?.data ?? res;
    metrics.value = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : [];
  } catch (error) {
    console.warn('[app-detail] 更新记录加载失败', error);
    metrics.value = [];
  }
};

const loadRecommendedApps = async (detail: any) => {
  const requestId = ++recommendRequestId;
  sameDeveloperApps.value = [];
  similarCategoryApps.value = [];

  const developerName = String(detail?.developer_name || '').trim();
  const kindName = String(detail?.kind_name || '').trim();
  if (!developerName && !kindName) return;

  const [developerResult, categoryResult] = await Promise.allSettled([
    developerName
      ? getAppsByDeveloper(developerName, 1, RECOMMEND_LIMIT + 1)
      : Promise.resolve({ data: [], total: 0 }),
    kindName
      ? getAppsByCategory(kindName, 1, RECOMMEND_LIMIT + 1, undefined, undefined, {
          sort: 'download_count',
          desc: true,
        })
      : Promise.resolve({ data: [], total: 0 }),
  ]);

  if (requestId !== recommendRequestId) return;
  sameDeveloperApps.value =
    developerResult.status === 'fulfilled'
      ? selectRecommendedApps(developerResult.value.data, detail, RECOMMEND_LIMIT)
      : [];
  similarCategoryApps.value =
    categoryResult.status === 'fulfilled'
      ? selectRecommendedApps(categoryResult.value.data, detail, RECOMMEND_LIMIT)
      : [];
};

const openRecommendedApp = (app: any) => {
  const appId = app?.app_id || app?.id;
  if (!appId) return;
  router.push({
    name: 'next-app-detail',
    params: { id: String(appId) },
    query: { title: app?.name || '' },
  });
};

const viewDeveloperApps = () => {
  const developer = String(appDetail.value?.developer_name || '').trim();
  if (!developer) return;
  router.push({ path: '/apps', query: { developer } });
};

const viewCategoryApps = () => {
  const category = String(appDetail.value?.kind_name || '').trim();
  if (!category) return;
  router.push({ path: '/apps', query: { category } });
};

/** 设备码 → 名称 + 图标（与应用页设备页签同一套图标；7 = 手表） */
const DEVICE_CODE_META: Record<string, { key: string; label: string; kind: DeviceKind }> = {
  '0': { key: 'phone', label: '手机', kind: 'phone' },
  '3': { key: 'tv', label: '智慧屏', kind: 'tv' },
  '4': { key: 'tablet', label: '平板', kind: 'tablet' },
  '7': { key: 'watch', label: '手表', kind: 'watch' },
  '15': { key: 'pc', label: '电脑', kind: 'pc' }
};

/** 支持的设备：main_device_codes -> 手机 / 平板 / 手表 … */
const deviceItems = computed(() => {
  const raw = appDetail.value?.main_device_codes ?? appDetail.value?.device_codes ?? appDetail.value?.device_code_list;
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' && raw ? raw.split(',') : [];
  const items = list.map((code: any) => DEVICE_CODE_META[String(Number(code))]).filter(Boolean);
  return items.filter((item, index) => items.findIndex((x) => x.key === item!.key) === index);
});

/** 评分人数 */
const ratingCount = computed(() => {
  const raw = appDetail.value?.total_star_rating_count ?? appDetail.value?.info_rate_count;
  const num = Number(raw);
  return Number.isFinite(num) && num > 0 ? num : 0;
});

/** 桌面端左右卡片等高，移动端在 CSS 中按屏高固定卡片高度 */
const sideRef = ref<HTMLElement | null>(null);
const matchedPanelHeights = ref<{ intro: number | null; update: number | null }>({
  intro: null,
  update: null
});

const introPanelStyle = computed(() => {
  const height = matchedPanelHeights.value.intro;
  return isDesktopLayout.value && height ? { height: `${height}px` } : {};
});

const updatePanelStyle = computed(() => {
  const height = matchedPanelHeights.value.update;
  return isDesktopLayout.value && height ? { height: `${height}px` } : {};
});

let introObserver: ResizeObserver | null = null;
let introMeasureRaf = 0;

const measureIntro = () => {
  introMeasureRaf = 0;
  const side = sideRef.value;
  if (!side) return;

  const desktop = window.innerWidth >= DESKTOP_LAYOUT_MIN_WIDTH;
  if (isDesktopLayout.value !== desktop) isDesktopLayout.value = desktop;

  if (desktop) {
    const sidePanels = side.querySelectorAll<HTMLElement>(':scope > .panel');
    const infoHeight = sidePanels[0]?.getBoundingClientRect().height ?? 0;
    const techHeight = sidePanels[1]?.getBoundingClientRect().height ?? 0;
    const nextHeights = {
      intro: infoHeight > 0 ? Math.ceil(infoHeight) : null,
      update: techHeight > 0 ? Math.ceil(techHeight) : null
    };
    if (
      nextHeights.intro !== matchedPanelHeights.value.intro ||
      nextHeights.update !== matchedPanelHeights.value.update
    ) {
      matchedPanelHeights.value = nextHeights;
    }
    return;
  }

  if (matchedPanelHeights.value.intro !== null || matchedPanelHeights.value.update !== null) {
    matchedPanelHeights.value = { intro: null, update: null };
  }
};

/** 多次触发合并到一帧，避免 ResizeObserver 里改高度又触发自己 */
const scheduleIntroMeasure = () => {
  if (introMeasureRaf) return;
  introMeasureRaf = window.requestAnimationFrame(measureIntro);
};

/*
 * 应用更新时间：上游的 updated_at / rating_created_at 都是「我们这边同步数据的时刻」，
 * 真正代表版本发布/更新的是 release_date（毫秒时间戳），拿它换算才对得上应用市场里的更新时间。
 */
const updatedAtText = computed(() => {
  const detail = appDetail.value || {};
  const release = detail.release_date ?? detail.releaseDate;
  if (release) return formatDate(release);
  return formatDate(detail.update_time || detail.updated_at);
});

/** API 级别：拆成两枚胶囊「最小 21」「目标 24」 */
const sdkPills = computed(() => {
  const detail = appDetail.value || {};
  const min = detail.minsdk ?? detail.min_sdk ?? detail.min_hmos_api_level;
  const target = detail.target_sdk ?? detail.targetSdk;
  const parts: string[] = [];
  if (min !== undefined && min !== null && min !== '') parts.push(`最小 ${min}`);
  if (target !== undefined && target !== null && target !== '') parts.push(`目标 ${target}`);
  return parts;
});

/** 下载量原始值（用于 hover 提示） */
const rawDownloadCount = computed(() => {
  const raw = appDetail.value?.download_count ?? appDetail.value?.down_count;
  return raw === undefined || raw === null ? '' : String(raw);
});

/** 下载量按 亿 / 万 压缩显示：73033350 -> 7,303万 */
const downloadText = computed(() => {
  const detail = appDetail.value;
  if (!detail) return '—';
  const str = detail.download_count_str || detail.down_count_desc;
  // 上游有时把纯数字塞进 *_str 字段，那种情况统一走下面的压缩格式化
  if (str && !/^\d+$/.test(String(str).trim())) return String(str);
  const raw = detail.download_count ?? detail.down_count;
  if (raw === undefined || raw === null || raw === '') return '—';
  const num = Number(raw);
  if (!Number.isFinite(num)) return String(raw);
  if (num > 100000000) return (num / 100000000).toFixed(1) + '亿';
  if (num > 10000) return (num / 10000).toFixed(1) + '万';
  return num.toLocaleString('zh-CN');
});

const formatSize = (bytes: number | string) => {
  if (!bytes) return '—';
  const num = typeof bytes === 'string' ? parseInt(bytes) : bytes;
  if (isNaN(num)) return '—';
  if (num < 1024) return num + ' B';
  if (num < 1024 * 1024) return (num / 1024).toFixed(2) + ' KB';
  if (num < 1024 * 1024 * 1024) return (num / 1024 / 1024).toFixed(2) + ' MB';
  return (num / 1024 / 1024 / 1024).toFixed(2) + ' GB';
};

const formatDate = (date: string | number) => {
  if (!date) return '—';
  // 上游的 release_date 是毫秒时间戳（偶尔是秒），也有的字段是 "2025/6/24 21:05:07" 这种字符串
  let value: string | number = date;
  if (typeof date === 'string' && /^\d+$/.test(date.trim())) value = Number(date);
  if (typeof value === 'number') {
    const ms = value < 1e12 ? value * 1000 : value;
    const parsed = new Date(ms);
    return Number.isNaN(parsed.getTime()) ? String(date) : parsed.toLocaleString('zh-CN', { hour12: false });
  }
  // 可能是 ISO（2025-09-01T17:56:43+08:00），也可能是 "2025/6/24 21:05:07"
  const raw = String(value);
  const iso = new Date(raw);
  if (Number.isFinite(iso.getTime())) return iso.toLocaleString('zh-CN', { hour12: false });
  const fallback = new Date(raw.replace(/-/g, '/'));
  return Number.isFinite(fallback.getTime()) ? fallback.toLocaleString('zh-CN', { hour12: false }) : raw;
};

/** 分享本页：带应用图标 + 名称 / 开发者 / 简介，系统分享面板不支持时退回复制 */
const copyLink = () => shareCurrentPage('已复制应用分享信息');

const handleInstall = () => {
  if (!appDetail.value) return;
  
  const appId = appDetail.value.app_id || appDetail.value.id;
  if (!appId) {
    ElMessage.warning('无法获取应用ID');
    return;
  }
  
  const url = `https://appgallery.huawei.com/app/detail?id=${appId}`;
  window.open(url, '_blank');
};

const fetchDetail = async () => {
  const id = route.params.id as string;
  if (!id) return;

  matchedPanelHeights.value = { intro: null, update: null };
  recommendRequestId += 1;
  sameDeveloperApps.value = [];
  similarCategoryApps.value = [];
  loading.value = true;
  try {
    const res = await getAppDetail(id);
    if (res && res.data) {
      appDetail.value = res.data;
    } else if (res) {
      appDetail.value = res;
    }

    if (appDetail.value) {
      const title = appDetail.value.name || '应用详情';
      // 深链接直接进来时没有上一页，兜底回应用列表
      layoutStore.setPageInfo(title, true, () => goBackOrHome(router, '/apps'));
      document.title = `OpenStore | ${title}`;
      // 分享卡片带上这个应用自己的图标和文字
      setPageShareMeta(buildAppShareMeta(appDetail.value));
      // 不 await：不拖住首屏
      void loadUpdateRecords();
      void loadRecommendedApps(appDetail.value);
    }
  } catch (error) {
    console.error('Failed to fetch app detail:', error);
    ElMessage.error('获取应用详情失败');
  } finally {
    loading.value = false;
    nextTick(scheduleIntroMeasure);
  }
};

onMounted(() => {
  fetchDetail();
  window.addEventListener('resize', scheduleIntroMeasure);
  if (typeof ResizeObserver !== 'undefined') {
    introObserver = new ResizeObserver(scheduleIntroMeasure);
  }
  nextTick(() => {
    if (introObserver && sideRef.value) introObserver.observe(sideRef.value);
    scheduleIntroMeasure();
  });
});

watch(appDetail, () => nextTick(scheduleIntroMeasure));
onActivated(() => nextTick(scheduleIntroMeasure));

onUnmounted(() => {
  recommendRequestId += 1;
  window.removeEventListener('resize', scheduleIntroMeasure);
  if (introMeasureRaf) window.cancelAnimationFrame(introMeasureRaf);
  introObserver?.disconnect();
  introObserver = null;
  clearPageShareMeta();
});
</script>

<style scoped>
/* 首次加载骨架：形状与详情页一致 */
.detail-skeleton {
  padding: 24px;
}

.skel-header {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 18px;
}

.skel-icon {
  width: 72px;
  height: 72px;
  border-radius: 16px;
  flex: 0 0 auto;
}

.skel-title {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.skel-row {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 14px;
}

.skel-stat {
  flex: 1 1 110px;
  height: 56px;
  border-radius: 12px;
}

.skel-block {
  flex: 1 1 260px;
  height: 140px;
  border-radius: 12px;
}

.app-detail-view {
  padding: 16px 20px 32px;
  max-width: 1120px;
  margin: 0 auto;
  min-height: 80vh;
}

/* ---------- 头部：图标 + 名称 + 指标 + 操作 ---------- */
.hero-card {
  display: flex;
  align-items: flex-start;
  gap: 20px;
  padding: 24px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 16px;
  box-shadow: var(--el-box-shadow-light);
}

.detail-screenshots {
  margin-top: 16px;
}

.hero-icon {
  flex: 0 0 auto;
  width: 96px;
  height: 96px;
  border-radius: 22px;
  border: 1px solid var(--el-border-color-extra-light);
}

.hero-main {
  flex: 1 1 auto;
  min-width: 0;
}

.hero-head {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.hero-name {
  margin: 0;
  font-size: 26px;
  line-height: 1.25;
  font-weight: 700;
  color: var(--el-text-color-primary);
}

.hero-tag {
  padding: 2px 10px;
  border-radius: 999px;
  background-color: var(--el-fill-color-light);
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.hero-sub {
  margin: 8px 0 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}

.hero-dot {
  flex: 0 0 auto;
}

.hero-pkg {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: 'SFMono-Regular', Consolas, monospace;
}

/* 四个关键指标：分隔线用边框，窄屏自动折行 */
.hero-stats {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 26px;
  margin-top: 16px;
}

.stat {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.stat-value {
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  font-variant-numeric: tabular-nums;
  max-width: 190px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.stat-label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.hero-actions {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 8px;
}

/* ---------- 正文：左介绍 + 右信息 ---------- */
.detail-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 300px;
  gap: 16px;
  margin-top: 16px;
  align-items: start;
}

/* 左栏：应用介绍 + 更新记录竖排 */
.detail-main {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

/* 右侧两栏区块：应用信息 / 技术信息 */
.side {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.panel {
  padding: 20px 24px;
  box-sizing: border-box;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 16px;
  box-shadow: var(--el-box-shadow-light);
}

.panel-title {
  margin: 0 0 10px;
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.panel-title.is-spaced {
  margin-top: 24px;
}

.panel-text {
  margin: 0;
  font-size: 14px;
  line-height: 1.75;
  color: var(--el-text-color-regular);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

/* 「应用介绍」固定卡片高度，正文内部滚动 */
.intro-panel {
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.intro-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
}

.intro-body::-webkit-scrollbar {
  display: none;
}

/* ---------- 更新记录 ---------- */
/* 造型同「更新」页的更新历史：卡片不内缩，头部与内容各自带内边距 */
.panel.update-panel {
  padding: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.update-header {
  display: flex;
  flex: 0 0 auto;
  justify-content: space-between;
  align-items: center;
  padding: 14px 16px;
}

.update-title {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--el-text-color-primary);
}

.update-count {
  font-weight: 600;
  color: var(--el-text-color-secondary);
}

.update-body {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-height: 0;
  border-top: 1px solid var(--el-border-color-lighter);
  padding: 14px 16px 16px;
  overflow: hidden;
}

.update-list {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
  margin: 0;
  padding: 0;
  list-style: none;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
}

.update-list::-webkit-scrollbar {
  display: none;
}

.update-item {
  flex: 0 0 auto;
  padding: 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  background: var(--el-fill-color-blank);
}

.update-item-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 12px;
  margin-bottom: 6px;
}

.update-version {
  font-size: 14px;
  font-weight: 700;
  color: var(--el-text-color-primary);
  /* 等宽数字，版本号更整齐 */
  font-variant-numeric: tabular-nums;
}

.update-date {
  flex: 0 0 auto;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.update-desc {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-text-color-regular);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

/* 右侧信息表：标签左、值右，长包名省略号不换行 */
.info-list {
  margin: 0;
  display: flex;
  flex-direction: column;
}

.info-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 0;
  border-bottom: 1px solid var(--el-border-color-extra-light);
}

.info-row:last-child {
  border-bottom: none;
}

.info-row dt {
  flex: 0 0 auto;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.info-row dd {
  margin: 0;
  min-width: 0;
  font-size: 13.5px;
  font-weight: 500;
  color: var(--el-text-color-primary);
  text-align: right;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.info-row dd.is-mono {
  font-family: 'SFMono-Regular', Consolas, monospace;
  font-weight: 400;
}

/* 支持设备：标签竖排更省宽度，值在右侧一列排开 */
.info-row.is-stacked {
  align-items: flex-start;
}

.device-chips {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  align-items: center;
  gap: 6px;
}

/* 只有图标的设备组之间留宽一点 */
.device-chips:has(.is-icon-only) {
  gap: 10px;
}

/* 支持设备 / API 级别用的胶囊 */
.chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 9px;
  border-radius: 999px;
  background-color: var(--el-fill-color-light);
  color: var(--el-text-color-regular);
  font-size: 12px;
  line-height: 18px;
}

.chip :deep(svg) {
  width: 1em;
  height: 1em;
}

/* 支持设备：不要胶囊底，只留图标本身（名称走 title/aria-label） */
.chip.is-icon-only {
  width: auto;
  height: auto;
  padding: 0;
  background: transparent;
  /* 公共 .chip 带 1px 描边：盒子只有图标那么大，配上 999px 圆角就成了一个圆圈套着图标 */
  border: none;
  justify-content: center;
}

/* el-icon 的 svg 尺寸跟着 font-size 走 */
.chip.is-icon-only :deep(.el-icon) {
  font-size: 19px;
}

/* 「获取」与「分享」两个胶囊保持同样大小 */
.hero-actions :deep(.el-button) {
  width: 88px;
  height: 32px;
  padding: 0;
}

.privacy-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 12px;
  padding-top: 14px;
  border-top: 1px solid var(--el-border-color-extra-light);
}

.privacy-label {
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.image-slot {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  color: var(--el-text-color-placeholder);
  background-color: var(--el-fill-color-light);
  font-size: 22px;
}

/* ---------- 同开发者 / 同类应用 ---------- */
.recommend-block {
  margin-top: 16px;
}

.recommend-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}

.recommend-title-wrap {
  display: flex;
  align-items: baseline;
  gap: 10px;
  min-width: 0;
}

.recommend-title-wrap h2 {
  flex: 0 0 auto;
  margin: 0;
  color: var(--el-text-color-primary);
  font-size: 16px;
  font-weight: 600;
  white-space: nowrap;
}

.recommend-title-wrap span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.recommend-more {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--el-text-color-secondary);
  font: inherit;
  font-size: 12.5px;
  cursor: pointer;
  transition: color 0.16s ease, background-color 0.16s ease;
}

.recommend-more:hover {
  background: var(--el-fill-color);
  color: var(--el-color-primary);
}

.recommend-more:focus-visible {
  outline: 2px solid var(--el-color-primary-light-5);
  outline-offset: 2px;
}

.recommend-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr));
  gap: 12px;
}

/* ---------- 自适应 ---------- */
@media (max-width: 1000px) {
  .detail-body {
    grid-template-columns: minmax(0, 1fr);
  }

  /* 单列时更新记录排到最后：拆开左栏容器（display: contents）后用 order 排序 */
  .detail-main {
    display: contents;
  }

  .intro-panel {
    order: 0;
    height: clamp(240px, 45vh, 360px);
  }

  .side {
    order: 1;
  }

  .update-panel {
    order: 2;
    height: clamp(250px, 42vh, 330px);
  }
}

@media (max-width: 768px) {
  .app-detail-view {
    padding: 12px 12px 24px;
  }

  .hero-card {
    /* 手机上：图标与名称并排，副标题 / 四个指标 / 操作按钮各占整行 */
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    gap: 10px 14px;
    padding: 16px;
  }

  .hero-icon {
    grid-area: 1 / 1 / 2 / 2;
    width: 64px;
    height: 64px;
    border-radius: 16px;
  }

  .hero-main {
    display: contents;
  }

  .hero-head {
    grid-area: 1 / 2 / 2 / 3;
  }

  .hero-sub {
    grid-area: 2 / 1 / 3 / -1;
  }

  .hero-name {
    font-size: 19px;
  }

  .hero-tag {
    font-size: 11px;
    padding: 1px 8px;
  }

  .hero-sub {
    flex-wrap: wrap;
    gap: 2px 8px;
    margin-top: 0;
    font-size: 12px;
  }

  /* 手机上包名不再强行省略，折行完整显示 */
  .hero-pkg {
    white-space: normal;
    overflow-wrap: anywhere;
  }

  .hero-stats {
    /* 手机上也要一行四个：等宽四列，值过长就省略（hover/长按有完整值） */
    grid-area: 3 / 1 / 4 / -1;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    margin-top: 2px;
    gap: 8px;
  }

  .stat-value {
    font-size: 14px;
    max-width: 100%;
  }

  .stat-label {
    font-size: 11px;
  }

  .hero-actions {
    grid-area: 4 / 1 / 5 / -1;
    width: 100%;
    justify-content: flex-start;
    gap: 10px;
  }

  /* 「获取」占满剩余宽度，两个图标按钮跟在后面 */
  .hero-actions :deep(.el-button) {
    flex: 1 1 0;
    width: auto;
  }

  .detail-body {
    margin-top: 12px;
    gap: 12px;
  }

  .detail-screenshots {
    margin-top: 12px;
  }

  .panel {
    padding: 14px 16px;
    border-radius: 14px;
  }

  .panel-title {
    font-size: 15px;
  }

  .panel-text {
    font-size: 13.5px;
    line-height: 1.7;
  }

  .info-row {
    padding: 8px 0;
  }

  .info-row dd {
    font-size: 13px;
  }

  .recommend-block {
    margin-top: 12px;
  }

  .recommend-head {
    margin-bottom: 12px;
  }

  .recommend-title-wrap h2 {
    font-size: 15px;
  }

  .recommend-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }

  .recommend-grid :deep(.app-card) {
    flex-direction: row;
    align-items: center;
    padding: 12px;
    border-radius: 14px;
  }

  .recommend-grid :deep(.app-icon-wrapper) {
    width: 48px;
    height: 48px;
    margin: 0 10px 0 0;
  }

  .recommend-grid :deep(.app-info) {
    flex: 1 1 auto;
    width: auto;
    min-width: 0;
    padding-right: 0;
  }

  .recommend-grid :deep(.app-name) {
    width: 100%;
    margin-bottom: 4px;
    font-size: 13.5px;
  }

  .recommend-grid :deep(.app-category) {
    display: block;
    margin: 0;
    overflow: hidden;
    color: var(--el-text-color-secondary);
    font-size: 11.5px;
    line-height: 1.4;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .recommend-grid :deep(.app-meta) {
    display: none;
  }
}

/* 更窄的手机：四个指标还是排一行，只把字号和内边距收紧，避免数值被省略 */
@media (max-width: 420px) {
  .hero-card {
    padding: 14px 12px;
  }

  .hero-stats {
    gap: 6px;
  }

  .stat-value {
    font-size: 13px;
  }

  .stat-label {
    font-size: 10.5px;
  }

  .recommend-grid {
    gap: 8px;
  }

  .recommend-grid :deep(.app-card) {
    padding: 10px 9px;
  }

  .recommend-grid :deep(.app-icon-wrapper) {
    width: 42px;
    height: 42px;
    margin-right: 8px;
  }

  .recommend-grid :deep(.app-name) {
    font-size: 13px;
  }
}

/* 极窄（≤340px）：四个指标仍在一行，数值允许折成两行，保证完整显示 */
@media (max-width: 340px) {
  /* 数值折成两行时，四个标签仍对齐在同一基线上 */
  .hero-stats {
    align-items: end;
  }

  .stat-value {
    white-space: normal;
    overflow-wrap: anywhere;
    line-height: 1.25;
  }
}

</style>
