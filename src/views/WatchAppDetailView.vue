<template>
  <div class="watch-detail-view">
    <div v-if="loading && !appDetail" class="detail-skeleton">
      <el-skeleton animated>
        <template #template>
          <div class="skeleton-head">
            <el-skeleton-item variant="image" class="skeleton-icon" />
            <div class="skeleton-title">
              <el-skeleton-item variant="h1" style="width: 34%" />
              <el-skeleton-item variant="text" style="width: 52%" />
            </div>
          </div>
          <div class="skeleton-stats">
            <el-skeleton-item v-for="i in 4" :key="`ds-${i}`" variant="rect" />
          </div>
          <el-skeleton-item variant="rect" class="skeleton-block" />
          <div class="skeleton-columns">
            <el-skeleton-item variant="rect" />
            <el-skeleton-item variant="rect" />
          </div>
        </template>
      </el-skeleton>
    </div>

    <template v-else-if="appDetail">
      <header class="hero-card">
        <el-image :src="appDetail.icon_url" class="hero-icon" fit="cover">
          <template #error>
            <div class="image-fallback">
              <el-icon :size="28"><Picture /></el-icon>
            </div>
          </template>
        </el-image>

        <div class="hero-main">
          <div class="hero-title-row">
            <h1>{{ appDetail.name || '手表应用' }}</h1>
            <span class="watch-badge">
              <DeviceIcon kind="watch" />
              {{ appDetail.watch_only ? '手表专属' : '兼容手表' }}
            </span>
          </div>
          <p class="hero-sub">
            {{ appDetail.developer_name || '未知开发者' }}
            <span aria-hidden="true">·</span>
            {{ appDetail.kind_name || '应用' }}
          </p>

          <div class="hero-stats">
            <div class="stat">
              <strong :title="versionText">{{ versionText }}</strong>
              <span>当前版本</span>
            </div>
            <div class="stat">
              <strong :title="rawDownloadTitle">{{ downloadText }}</strong>
              <span>下载量</span>
            </div>
            <div class="stat">
              <strong>{{ ratingText }}</strong>
              <span>评分</span>
            </div>
            <div class="stat">
              <strong>{{ sizeText }}</strong>
              <span>安装包</span>
            </div>
          </div>
        </div>

        <div class="hero-actions">
          <el-button type="primary" round @click="openAppGallery">获取</el-button>
          <el-tooltip content="分享本页" placement="bottom" :show-after="200">
            <el-button round aria-label="分享" @click="sharePage">
              <el-icon><HarmonyShareIcon /></el-icon>
            </el-button>
          </el-tooltip>
        </div>
      </header>

      <section v-if="screenshots.length" class="panel shots-panel">
        <div class="section-heading">
          <div>
            <h2>手表截图</h2>
            <p>共 {{ screenshots.length }} 张，点击可放大查看</p>
          </div>
        </div>
        <div class="shot-strip">
          <button
            v-for="(url, index) in screenshots"
            :key="url"
            type="button"
            class="watch-shot"
            :aria-label="`查看第 ${index + 1} 张手表截图`"
            @click="openViewer(index)"
          >
            <img
              :src="shotSrc(url)"
              :alt="`${appDetail.name || '手表应用'} 截图 ${index + 1}`"
              loading="lazy"
              decoding="async"
              referrerpolicy="no-referrer"
              @error="dropShot(url)"
            />
          </button>
        </div>
      </section>

      <div class="detail-grid">
        <div class="detail-main">
          <section class="panel">
            <div class="section-heading">
              <div>
                <h2>版本与更新日志</h2>
                <p>{{ updatedDateText }}</p>
              </div>
              <span class="version-pill">v{{ versionText }}</span>
            </div>
            <p v-if="changelogText" class="changelog">{{ changelogText }}</p>
            <p v-else class="empty-note">当前版本未提供更新说明</p>
          </section>

          <section class="panel">
            <button
              type="button"
              class="section-heading section-toggle"
              :aria-expanded="introExpanded"
              @click="introExpanded = !introExpanded"
            >
              <span class="heading-copy">
                <span class="section-title">应用介绍</span>
                <span v-if="appDetail.brief_desc" class="section-subtitle">
                  {{ appDetail.brief_desc }}
                </span>
              </span>
              <span class="toggle-copy">
                {{ introExpanded ? '收起' : '展开' }}
                <el-icon class="toggle-icon" :class="{ 'is-open': introExpanded }">
                  <ArrowDown />
                </el-icon>
              </span>
            </button>
            <el-collapse-transition>
              <div v-show="introExpanded" class="collapsible-body">
                <p v-if="descriptionText" class="description">{{ descriptionText }}</p>
                <p v-else class="empty-note">暂无应用介绍</p>
              </div>
            </el-collapse-transition>
          </section>
        </div>

        <aside class="detail-side">
          <section class="panel permission-panel">
            <button
              type="button"
              class="section-heading section-toggle"
              :aria-expanded="permissionsExpanded"
              :disabled="!permissions.length"
              @click="permissionsExpanded = !permissionsExpanded"
            >
              <span class="heading-copy">
                <span class="section-title">权限声明</span>
                <span class="section-subtitle">
                  {{ permissions.length ? permissionSummary : '该版本未声明额外权限' }}
                </span>
              </span>
              <span class="toggle-right">
                <span class="count-pill">{{ permissions.length }}</span>
                <span v-if="permissions.length" class="toggle-copy">
                  {{ permissionsExpanded ? '收起' : '展开' }}
                  <el-icon class="toggle-icon" :class="{ 'is-open': permissionsExpanded }">
                    <ArrowDown />
                  </el-icon>
                </span>
              </span>
            </button>

            <el-collapse-transition>
              <div v-show="permissionsExpanded && permissions.length" class="collapsible-body">
                <div class="permission-groups">
                  <div
                    v-for="group in permissionGroups"
                    :key="group.name"
                    class="permission-group"
                  >
                    <h3>{{ group.name }}</h3>
                    <ul>
                      <li v-for="permission in group.items" :key="`${permission.permission_str}-${permission.label}`">
                        <div class="permission-title">
                          <strong>{{ permission.label }}</strong>
                          <span
                            v-if="permission.permission_str"
                            class="permission-code"
                            :title="permission.permission_str"
                          >
                            {{ permission.permission_str }}
                          </span>
                        </div>
                        <p v-if="permission.description">{{ permission.description }}</p>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            </el-collapse-transition>
          </section>

          <section class="panel">
            <div class="section-heading">
              <div>
                <h2>应用信息</h2>
              </div>
            </div>
            <dl class="info-list">
              <div class="info-row">
                <dt>包名</dt>
                <dd class="is-mono" :title="appDetail.pkg_name">{{ appDetail.pkg_name || '—' }}</dd>
              </div>
              <div class="info-row">
                <dt>应用 ID</dt>
                <dd class="is-mono" :title="appDetail.app_id">{{ appDetail.app_id || '—' }}</dd>
              </div>
              <div class="info-row">
                <dt>分类</dt>
                <dd>{{ appDetail.kind_name || '—' }}</dd>
              </div>
              <div class="info-row">
                <dt>支持设备</dt>
                <dd>{{ deviceText }}</dd>
              </div>
              <div class="info-row">
                <dt>更新时间</dt>
                <dd>{{ updatedDateText }}</dd>
              </div>
            </dl>
            <a
              v-if="appDetail.privacy_url"
              class="privacy-link"
              :href="appDetail.privacy_url"
              target="_blank"
              rel="noopener noreferrer"
            >
              查看隐私政策
              <el-icon :size="13"><TopRight /></el-icon>
            </a>
          </section>
        </aside>
      </div>
    </template>

    <div v-else class="not-found">
      <el-empty description="未找到手表应用信息">
        <el-button @click="goBack">返回手表应用专区</el-button>
      </el-empty>
    </div>

    <Teleport to="body">
      <div v-if="viewerOpen && viewerUrl" class="shot-viewer" @click.self="closeViewer">
        <img
          class="shot-viewer-img"
          :src="shotSrc(viewerUrl)"
          :alt="`${appDetail?.name || ''} 截图`"
          referrerpolicy="no-referrer"
        />

        <button
          v-if="screenshots.length > 1"
          type="button"
          class="shot-nav shot-nav-prev"
          aria-label="上一张"
          @click.stop="stepViewer(-1)"
        >
          <el-icon><ArrowLeft /></el-icon>
        </button>
        <button
          v-if="screenshots.length > 1"
          type="button"
          class="shot-nav shot-nav-next"
          aria-label="下一张"
          @click.stop="stepViewer(1)"
        >
          <el-icon><ArrowRight /></el-icon>
        </button>
        <button type="button" class="shot-close" aria-label="关闭" @click.stop="closeViewer">
          <el-icon><Close /></el-icon>
        </button>

        <div class="shot-counter">{{ viewerIndex + 1 }} / {{ screenshots.length }}</div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import {
  computed,
  onActivated,
  onDeactivated,
  onMounted,
  onUnmounted,
  ref,
  watch,
} from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ArrowDown, ArrowLeft, ArrowRight, Close, Picture, TopRight } from '@element-plus/icons-vue';
import DeviceIcon from '../components/DeviceIcon.vue';
import HarmonyShareIcon from '../components/HarmonyShareIcon.vue';
import {
  getWatchAppDetail,
  type WatchAppDetail,
  type WatchAppPermission,
} from '../services/next-api';
import { useLayoutStore } from '../stores/layout';
import { goBackOrHome } from '../utils/route-scroll';
import {
  buildAppShareMeta,
  clearPageShareMeta,
  setPageShareMeta,
  shareCurrentPage,
} from '../utils/page-share';

defineOptions({ name: 'WatchAppDetailView' });

const DEVICE_LABELS: Record<string, string> = {
  '0': '手机',
  '3': '智慧屏',
  '4': '平板',
  '7': '手表',
  '15': '电脑',
};

const route = useRoute();
const router = useRouter();
const layoutStore = useLayoutStore();

const loading = ref(true);
const appDetail = ref<WatchAppDetail | null>(null);
const screenshots = ref<string[]>([]);
const viewerOpen = ref(false);
const viewerIndex = ref(0);
const introExpanded = ref(false);
const permissionsExpanded = ref(false);

const appId = computed(() => String(route.params.id || ''));
const viewerUrl = computed(() => screenshots.value[viewerIndex.value] || '');

const versionText = computed(
  () => String(appDetail.value?.version || appDetail.value?.app_version || '—')
);

const formatCount = (value: unknown) => {
  const num = Number(String(value ?? '').replace(/,/g, ''));
  if (!Number.isFinite(num) || num <= 0) return '—';
  if (num >= 1e8) return `${(num / 1e8).toFixed(1).replace(/\.0$/, '')}亿`;
  if (num >= 1e4) return `${(num / 1e4).toFixed(1).replace(/\.0$/, '')}万`;
  return num.toLocaleString('zh-CN');
};

const downloadText = computed(() => {
  const detail = appDetail.value;
  if (!detail) return '—';
  const rawStr = detail.download_count_str || detail.down_count_desc;
  if (rawStr && !/^\d+$/.test(String(rawStr).trim())) return String(rawStr);
  return formatCount(detail.download_count);
});

const rawDownloadTitle = computed(() =>
  appDetail.value?.download_count !== null && appDetail.value?.download_count !== undefined
    ? String(appDetail.value.download_count)
    : ''
);

const ratingText = computed(() => {
  const value = Number(appDetail.value?.average_rating ?? appDetail.value?.full_average_rating);
  return Number.isFinite(value) && value > 0 ? value.toFixed(1) : '—';
});

const sizeText = computed(() => {
  const raw = appDetail.value?.size ?? appDetail.value?.size_bytes;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return '—';
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  if (value < 1024 * 1024 * 1024) return `${(value / 1024 / 1024).toFixed(1)} MB`;
  return `${(value / 1024 / 1024 / 1024).toFixed(2)} GB`;
});

const formatDate = (raw: unknown) => {
  if (raw === null || raw === undefined || raw === '') return '暂无时间';
  const numeric = typeof raw === 'number' || /^\d+$/.test(String(raw).trim()) ? Number(raw) : NaN;
  const parsed = Number.isFinite(numeric)
    ? new Date(numeric < 1e12 ? numeric * 1000 : numeric)
    : new Date(String(raw));
  if (Number.isNaN(parsed.getTime())) return String(raw);
  return parsed.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
};

const updatedDateText = computed(() => {
  const detail = appDetail.value;
  if (!detail) return '暂无更新时间';
  const date = formatDate(detail.release_date ?? detail.update_time ?? detail.updated_at);
  return `更新于 ${date}`;
});

const changelogText = computed(() =>
  String(
    appDetail.value?.new_features ||
      appDetail.value?.upgrade_msg ||
      appDetail.value?.update_notes ||
      appDetail.value?.changelog ||
      ''
  ).trim()
);

const descriptionText = computed(() =>
  String(appDetail.value?.description || appDetail.value?.brief_desc || '').trim()
);

const permissions = computed<WatchAppPermission[]>(() =>
  Array.isArray(appDetail.value?.permissions) ? appDetail.value!.permissions : []
);

const permissionGroups = computed(() => {
  const groups = new Map<string, WatchAppPermission[]>();
  for (const permission of permissions.value) {
    const name = permission.group_desc || '应用权限';
    const list = groups.get(name);
    if (list) list.push(permission);
    else groups.set(name, [permission]);
  }
  return [...groups.entries()].map(([name, items]) => ({ name, items }));
});

const permissionSummary = computed(() => {
  const groups = permissionGroups.value.map((group) => group.name);
  if (!groups.length) return '该版本未声明额外权限';
  const names = groups.slice(0, 2).join('、');
  const suffix = groups.length > 2 ? ` 等 ${groups.length} 组` : '';
  return `${permissions.value.length} 项权限 · ${names}${suffix}`;
});

const deviceText = computed(() => {
  const raw = appDetail.value?.main_device_codes;
  const codes = Array.isArray(raw)
    ? raw.map((item: unknown) => String(item))
    : [];
  const labels = [...new Set(codes.map((code) => DEVICE_LABELS[code] || code).filter(Boolean))];
  return labels.length ? labels.join(' / ') : '手表';
});

const shotSrc = (url: string) => (url ? `/api/screenshot?url=${encodeURIComponent(url)}` : '');

const dropShot = (url: string) => {
  const next = screenshots.value.filter((item) => item !== url);
  screenshots.value = next;
  if (viewerIndex.value >= next.length) viewerIndex.value = 0;
  if (!next.length) viewerOpen.value = false;
};

const openViewer = (index: number) => {
  viewerIndex.value = index;
  viewerOpen.value = true;
};

const closeViewer = () => {
  viewerOpen.value = false;
};

const stepViewer = (delta: number) => {
  const total = screenshots.value.length;
  if (total < 2) return;
  viewerIndex.value = (viewerIndex.value + delta + total) % total;
};

const handleViewerKey = (event: KeyboardEvent) => {
  if (event.key === 'Escape') closeViewer();
  else if (event.key === 'ArrowRight') stepViewer(1);
  else if (event.key === 'ArrowLeft') stepViewer(-1);
};

watch(viewerOpen, (open) => {
  if (open) {
    window.addEventListener('keydown', handleViewerKey);
    document.documentElement.style.overflow = 'hidden';
  } else {
    window.removeEventListener('keydown', handleViewerKey);
    document.documentElement.style.overflow = '';
  }
});

const goBack = () => goBackOrHome(router, '/watch-apps');

const applyPageInfo = () => {
  layoutStore.setPageInfo(appDetail.value?.name || '手表应用', true, goBack);
};

const applyShareMeta = () => {
  if (appDetail.value) setPageShareMeta(buildAppShareMeta(appDetail.value));
};

let requestId = 0;
const fetchDetail = async () => {
  const id = appId.value;
  const request = ++requestId;
  loading.value = true;
  appDetail.value = null;
  screenshots.value = [];
  viewerIndex.value = 0;
  viewerOpen.value = false;
  introExpanded.value = false;
  permissionsExpanded.value = false;

  if (!id) {
    loading.value = false;
    return;
  }

  try {
    const detail = await getWatchAppDetail(id);
    if (request !== requestId) return;
    appDetail.value = detail;
    screenshots.value = Array.isArray(detail?.watch_screen_shots)
      ? [...detail.watch_screen_shots]
      : [];
    if (detail) {
      applyPageInfo();
      applyShareMeta();
    }
  } catch (error) {
    if (request !== requestId) return;
    console.error('Failed to fetch watch app detail:', error);
    appDetail.value = null;
  } finally {
    if (request === requestId) loading.value = false;
  }
};

const openAppGallery = () => {
  const id = appDetail.value?.app_id || appId.value;
  if (!id) return;
  window.open(`https://appgallery.huawei.com/app/detail?id=${encodeURIComponent(id)}`, '_blank');
};

const sharePage = () => shareCurrentPage('已复制手表应用分享信息');

watch(appId, () => {
  void fetchDetail();
}, { immediate: true });

onMounted(() => {
  applyPageInfo();
});

onActivated(() => {
  if (appDetail.value) {
    applyPageInfo();
    applyShareMeta();
  }
});

onDeactivated(() => {
  closeViewer();
  clearPageShareMeta();
});

onUnmounted(() => {
  requestId += 1;
  window.removeEventListener('keydown', handleViewerKey);
  document.documentElement.style.overflow = '';
  clearPageShareMeta();
});
</script>

<style scoped>
.watch-detail-view {
  max-width: 1120px;
  min-height: 80vh;
  margin: 0 auto;
  padding: 16px 20px 32px;
}

.detail-skeleton {
  padding: 24px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 16px;
  background: var(--el-bg-color);
}

.skeleton-head {
  display: flex;
  align-items: center;
  gap: 16px;
}

.skeleton-icon {
  width: 80px;
  height: 80px;
  flex: 0 0 auto;
  border-radius: 19px;
}

.skeleton-title {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 10px;
}

.skeleton-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin-top: 20px;
}

.skeleton-stats :deep(.el-skeleton__item) {
  height: 58px;
  border-radius: 11px;
}

.skeleton-block {
  height: 180px !important;
  margin-top: 16px;
  border-radius: 16px !important;
}

.skeleton-columns {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
  gap: 16px;
  margin-top: 16px;
}

.skeleton-columns :deep(.el-skeleton__item) {
  height: 190px;
  border-radius: 16px;
}

.hero-card {
  display: flex;
  align-items: flex-start;
  gap: 20px;
  padding: 22px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 16px;
  background: var(--el-bg-color);
  box-shadow: var(--el-box-shadow-light);
}

.hero-icon {
  width: 88px;
  height: 88px;
  flex: 0 0 auto;
  overflow: hidden;
  border: 1px solid var(--el-border-color-extra-light);
  border-radius: 21px;
  background: var(--el-fill-color-light);
}

.image-fallback {
  display: grid;
  width: 100%;
  height: 100%;
  place-items: center;
  color: var(--el-text-color-placeholder);
}

.hero-main {
  flex: 1 1 auto;
  min-width: 0;
}

.hero-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.hero-title-row h1 {
  margin: 0;
  color: var(--el-text-color-primary);
  font-size: 25px;
  line-height: 1.25;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.watch-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border: 1px solid color-mix(in srgb, var(--el-color-primary) 24%, var(--el-border-color));
  border-radius: 999px;
  background: color-mix(in srgb, var(--el-color-primary) 8%, transparent);
  color: var(--el-color-primary);
  font-size: 11.5px;
  font-weight: 600;
}

.watch-badge :deep(.device-icon-svg) {
  font-size: 14px;
}

.hero-sub {
  margin: 8px 0 0;
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 6px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.hero-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin-top: 16px;
}

.stat {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  padding: 9px 11px;
  border: 1px solid var(--el-border-color-extra-light);
  border-radius: 10px;
  background: var(--el-fill-color-extra-light);
}

.stat strong,
.stat span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.stat strong {
  color: var(--el-text-color-primary);
  font-size: 14.5px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}

.stat span {
  color: var(--el-text-color-secondary);
  font-size: 11px;
}

.hero-actions {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 8px;
}

.hero-actions :deep(.el-button) {
  width: 88px;
  height: 32px;
  padding: 0;
}

.panel {
  padding: 18px 20px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 16px;
  background: var(--el-bg-color);
  box-shadow: var(--el-box-shadow-light);
}

.shots-panel {
  margin-top: 16px;
}

.section-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 13px;
}

.section-heading h2,
.section-title {
  margin: 0;
  color: var(--el-text-color-primary);
  font-size: 15.5px;
  font-weight: 650;
  line-height: 1.35;
}

.section-heading p {
  margin: 4px 0 0;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.5;
}

.section-toggle {
  width: 100%;
  margin-bottom: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.section-toggle:disabled {
  cursor: default;
}

.section-toggle:focus-visible {
  outline: 2px solid var(--el-color-primary-light-5);
  outline-offset: 4px;
  border-radius: 6px;
}

.heading-copy {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.section-subtitle {
  display: -webkit-box;
  overflow: hidden;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.5;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.toggle-right,
.toggle-copy {
  display: inline-flex;
  align-items: center;
}

.toggle-right {
  flex: 0 0 auto;
  gap: 10px;
}

.toggle-copy {
  gap: 4px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  white-space: nowrap;
  transition: color 0.16s ease;
}

.section-toggle:not(:disabled):hover .toggle-copy {
  color: var(--el-color-primary);
}

.toggle-icon {
  transition: transform 0.2s ease;
}

.toggle-icon.is-open {
  transform: rotate(180deg);
}

.collapsible-body {
  margin-top: 13px;
}

.version-pill,
.count-pill {
  flex: 0 0 auto;
  padding: 3px 9px;
  border-radius: 999px;
  background: var(--el-fill-color-light);
  color: var(--el-text-color-regular);
  font-size: 11.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.shot-strip {
  display: flex;
  align-items: center;
  gap: 12px;
  overflow-x: auto;
  padding: 2px 2px 8px;
  scroll-snap-type: x proximity;
  -webkit-overflow-scrolling: touch;
}

.watch-shot {
  display: grid;
  height: 286px;
  min-width: 168px;
  max-width: 360px;
  flex: 0 0 auto;
  place-items: center;
  padding: 6px;
  overflow: hidden;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 24px;
  background: var(--el-fill-color-lighter);
  cursor: zoom-in;
  scroll-snap-align: start;
  transition: border-color 0.18s ease, transform 0.18s ease;
}

.watch-shot:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 2px;
}

.watch-shot img {
  display: block;
  width: auto;
  max-width: 100%;
  height: 100%;
  border-radius: 18px;
  background: var(--el-bg-color);
  object-fit: contain;
}

.detail-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(300px, 0.85fr);
  gap: 16px;
  align-items: start;
  margin-top: 16px;
}

.detail-main,
.detail-side {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.changelog,
.description {
  margin: 0;
  color: var(--el-text-color-regular);
  font-size: 13.5px;
  line-height: 1.75;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.permission-groups {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.permission-group h3 {
  margin: 0 0 8px;
  color: var(--el-text-color-primary);
  font-size: 12.5px;
  font-weight: 650;
}

.permission-group ul {
  display: flex;
  flex-direction: column;
  gap: 9px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.permission-group li {
  padding: 10px 11px;
  border: 1px solid var(--el-border-color-extra-light);
  border-radius: 10px;
  background: var(--el-fill-color-extra-light);
}

.permission-title {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.permission-title strong {
  min-width: 0;
  color: var(--el-text-color-primary);
  font-size: 12.5px;
  font-weight: 600;
}

.permission-code {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-placeholder);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 9.5px;
}

.permission-group li p {
  margin: 5px 0 0;
  color: var(--el-text-color-secondary);
  font-size: 11.5px;
  line-height: 1.55;
}

.empty-note {
  margin: 0;
  padding: 12px;
  border: 1px dashed var(--el-border-color);
  border-radius: 10px;
  color: var(--el-text-color-secondary);
  font-size: 12.5px;
  line-height: 1.6;
  background: var(--el-fill-color-extra-light);
}

.info-list {
  display: flex;
  flex-direction: column;
  margin: 0;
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
  color: var(--el-text-color-secondary);
  font-size: 12.5px;
}

.info-row dd {
  min-width: 0;
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-primary);
  font-size: 12.5px;
  font-weight: 500;
  text-align: right;
}

.info-row dd.is-mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  font-weight: 400;
}

.privacy-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-top: 12px;
  color: var(--el-color-primary);
  font-size: 12.5px;
  font-weight: 500;
  text-decoration: none;
}

.privacy-link:hover {
  text-decoration: underline;
}

.not-found {
  padding: 48px 0;
}

.shot-viewer {
  position: fixed;
  inset: 0;
  z-index: 3000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 40px 72px;
  background: rgba(0, 0, 0, 0.88);
  animation: shot-fade 0.18s ease-out;
}

.shot-viewer-img {
  max-width: 100%;
  max-height: 100%;
  border-radius: 18px;
  background: #000;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
}

.shot-nav,
.shot-close {
  position: absolute;
  display: inline-flex;
  width: 44px;
  height: 44px;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.14);
  color: #fff;
  font-size: 18px;
  cursor: pointer;
  transition: background-color 0.2s;
}

.shot-nav:hover,
.shot-close:hover {
  background: rgba(255, 255, 255, 0.28);
}

.shot-nav-prev {
  top: 50%;
  left: 16px;
  transform: translateY(-50%);
}

.shot-nav-next {
  top: 50%;
  right: 16px;
  transform: translateY(-50%);
}

.shot-close {
  top: 16px;
  right: 16px;
}

.shot-counter {
  position: absolute;
  bottom: 16px;
  left: 50%;
  padding: 4px 12px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.14);
  color: #fff;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  transform: translateX(-50%);
}

@keyframes shot-fade {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@media (max-width: 980px) {
  .detail-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (hover: hover) and (pointer: fine) {
  .watch-shot:hover {
    border-color: var(--el-color-primary-light-5);
    transform: translateY(-1px);
  }
}

@media (max-width: 768px) {
  .watch-detail-view {
    padding: 12px 12px 24px;
  }

  .hero-card {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    gap: 10px 14px;
    padding: 16px;
  }

  .hero-icon {
    width: 64px;
    height: 64px;
    border-radius: 16px;
  }

  .hero-main {
    display: contents;
  }

  .hero-title-row {
    min-width: 0;
    gap: 6px;
  }

  .hero-title-row h1 {
    font-size: 19px;
  }

  .hero-sub {
    grid-column: 1 / -1;
    margin-top: 0;
  }

  .hero-stats {
    grid-column: 1 / -1;
    gap: 6px;
    margin-top: 2px;
  }

  .stat {
    padding: 8px;
  }

  .stat strong {
    font-size: 12.5px;
  }

  .stat span {
    font-size: 10px;
  }

  .hero-actions {
    grid-column: 1 / -1;
    width: 100%;
  }

  .hero-actions :deep(.el-button) {
    flex: 1 1 0;
    width: auto;
  }

  .panel {
    padding: 14px 15px;
    border-radius: 14px;
  }

  .shots-panel,
  .detail-grid {
    margin-top: 12px;
  }

  .detail-grid,
  .detail-main,
  .detail-side {
    gap: 12px;
  }

  .watch-shot {
    height: 230px;
    min-width: 136px;
    border-radius: 20px;
  }

  .watch-shot img {
    border-radius: 15px;
  }

  .shot-viewer {
    padding: 18px 54px;
  }
}

@media (max-width: 430px) {
  .hero-card {
    padding: 14px 12px;
  }

  .hero-title-row h1 {
    font-size: 18px;
  }

  .watch-badge {
    padding: 2px 7px;
    font-size: 10.5px;
  }

  .hero-stats {
    gap: 5px;
  }

  .stat strong {
    font-size: 12px;
  }

  .info-row {
    align-items: flex-start;
  }

  .info-row dd {
    white-space: normal;
    overflow-wrap: anywhere;
  }
}
</style>
