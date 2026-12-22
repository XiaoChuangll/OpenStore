<template>
  <div class="invite-detail">
    <div v-if="loading" class="detail-loading">
      <el-skeleton :rows="8" animated />
    </div>

    <el-empty
      v-else-if="!summary"
      :description="isMaintenance ? '服务维护中，暂无法获取邀测详情' : '未找到该邀测任务'"
    />

    <template v-else>
      <!-- 应用头部 -->
      <el-card class="panel hero-panel" shadow="never">
        <div class="hero">
          <img v-if="summary.app_icon" :src="summary.app_icon" class="hero-icon" alt="" />
          <div class="hero-main">
            <h1 class="hero-name">
              {{ summary.app_name }}
              <span class="hero-ver-inline">v{{ summary.version_name }}<template v-if="buildText"> ({{ buildText }})</template></span>
            </h1>
            <div class="hero-tags">
              <MaintenanceTag v-if="isMaintenance" />
              <el-tag v-if="summary.status === 0" type="success" effect="light" size="small">可加入测试</el-tag>
              <el-tag v-else :type="statusInfo(summary.status).type" effect="light" size="small">{{ statusInfo(summary.status).label }}</el-tag>
              <el-tag v-if="summary.is_listed_on_market" class="hero-listed" type="success" effect="light" size="small">已上架 · {{ summary.listed_pkg_name || '—' }}</el-tag>
              <span v-if="remainingDays && remainingDays > 0" class="hero-days">剩余 {{ remainingDays }} 天</span>
            </div>
          </div>
          <div class="hero-actions">
            <el-button type="primary" round @click="openTest">测试</el-button>
            <el-tooltip content="分享本页" placement="bottom" :show-after="200">
              <el-button round @click="sharePage" aria-label="分享">
                <el-icon><HarmonyShareIcon /></el-icon>
              </el-button>
            </el-tooltip>
          </div>
        </div>

        <div class="info-grid">
          <div v-for="item in infoItems" :key="item.label" class="info-item">
            <span class="info-label">{{ item.label }}</span>
            <span v-if="item.devices" class="info-value device-chips">
              <span
                v-for="d in item.devices"
                :key="d.code"
                class="device-chip"
                :title="d.label"
                :aria-label="d.label"
              >
                <el-icon :size="19"><DeviceIcon :kind="d.kind" /></el-icon>
              </span>
              <span v-if="!item.devices.length" class="device-none">—</span>
            </span>
            <el-tag v-else-if="item.tag" size="small" effect="light" type="success">{{ item.value }}</el-tag>
            <span v-else class="info-value" :title="item.value">{{ item.value }}</span>
          </div>
        </div>
      </el-card>

      <AppScreenshotGallery
        :source="appScreenshotSource"
        :app-name="summary.app_name"
      />

      <!-- 尝鲜测试入口 -->
      <el-card class="panel" shadow="never">
        <div class="panel-title">尝鲜测试 <span class="panel-count">{{ links.length }} 条</span></div>
        <div class="link-list">
          <div
            v-for="l in links"
            :key="l.type"
            class="link-row"
            role="button"
            tabindex="0"
            :title="`打开：${l.url}`"
            @click="handleLink(l.url)"
            @keydown.enter.prevent="handleLink(l.url)"
          >
            <div class="link-head">
              <span class="link-name">{{ l.label }}</span>
              <button
                type="button"
                class="link-copy-btn"
                :aria-label="`复制${l.label}`"
                @click.stop="copyText(l.url, l.label)"
              >
                <el-icon><CopyDocument /></el-icon>
              </button>
            </div>
            <span class="link-url">{{ l.url }}</span>
          </div>
        </div>
      </el-card>

      <!-- 已收录入口明细 -->
      <el-card class="panel" shadow="never">
        <div class="panel-title">已收录入口明细 <span class="panel-count">{{ rawLinks.length }} 条</span></div>
        <div v-if="rawLinks.length" class="entry-list">
          <div v-for="l in rawLinks" :key="l.id" class="entry-row">
            <div class="entry-head">
              <span class="entry-type">{{ linkTypeLabel(l.link_type) }}</span>
              <button
                type="button"
                class="link-copy-btn"
                :aria-label="`复制${linkTypeLabel(l.link_type)}链接`"
                @click.stop="copyText(l.normalized_url, linkTypeLabel(l.link_type))"
              >
                <el-icon><CopyDocument /></el-icon>
              </button>
            </div>
            <div class="entry-url" :title="l.normalized_url">{{ l.normalized_url }}</div>
            <div class="entry-meta">
              <span>首次收录：{{ fmtDateTime(l.first_seen_at) }}</span>
              <span>最近检查：{{ fmtDateTime(l.last_checked_at) }}</span>
              <span v-if="l.invite_code || l.invitation_code">邀请码：{{ l.invite_code || l.invitation_code }}</span>
            </div>
          </div>
        </div>
        <p v-else class="detail-empty">暂无收录入口</p>
      </el-card>

      <!-- 应用介绍 -->
      <el-card v-if="summary.app_desc" class="panel" shadow="never">
        <div class="panel-title">应用介绍</div>
        <pre class="desc-box">{{ summary.app_desc }}</pre>
      </el-card>

      <!-- 测试说明 -->
      <el-card class="panel" shadow="never">
        <div class="panel-title">测试说明</div>
        <pre class="desc-box">{{ summary.test_desc || '暂无测试说明' }}</pre>
      </el-card>

      <!-- 版本历史 -->
      <el-card class="panel" shadow="never">
        <div class="panel-title">版本历史 <span class="panel-count">{{ history.length }} 个版本</span></div>
        <div v-if="history.length" class="history">
          <div v-for="h in history" :key="h.id ?? h.version_code" class="hist-item">
            <div class="hist-head">
              <span class="hist-ver">v{{ h.version_name || '—' }}<em v-if="h.version_code">（{{ h.version_code }}）</em></span>
              <el-tag :type="statusInfo(h.status).type" size="small" effect="light">{{ statusInfo(h.status).label }}</el-tag>
              <span class="hist-date">{{ fmtDate(h.start_time) }} ~ {{ fmtDate(h.end_time) }}</span>
            </div>
            <pre v-if="h.test_desc" class="desc-box hist-desc">{{ h.test_desc }}</pre>
          </div>
        </div>
        <p v-else class="detail-empty">暂无版本历史</p>
      </el-card>

      <!-- 同应用其他测试任务 -->
      <el-card v-if="siblingTasks.length" class="panel" shadow="never">
        <div class="panel-title">同应用其他测试任务 <span class="panel-count">{{ siblingTasks.length }} 个</span></div>
        <div class="sibling-list">
          <div
            v-for="t in siblingTasks"
            :key="t.task_id"
            class="sibling-row"
            role="button"
            tabindex="0"
            @click="goSibling(t)"
            @keydown.enter.prevent="goSibling(t)"
          >
            <span class="sibling-ver">v{{ t.version_name || '—' }}<em v-if="t.version_code">（{{ t.version_code }}）</em></span>
            <span class="sibling-period">{{ fmtDateTime(t.start_time) }} ~ {{ fmtDateTime(t.end_time) }}</span>
            <el-tag :type="statusInfo(t.status).type" size="small" effect="light">{{ statusInfo(t.status).label }}</el-tag>
          </div>
        </div>
      </el-card>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { CopyDocument } from '@element-plus/icons-vue';
import { useLayoutStore } from '../stores/layout';
import { clearPageShareMeta, setPageShareMeta, shareCurrentPage } from '../utils/page-share';
import { goBackOrHome } from '../utils/route-scroll';
import AppScreenshotGallery from '../components/AppScreenshotGallery.vue';
import DeviceIcon, { type DeviceKind } from '../components/DeviceIcon.vue';
import HarmonyShareIcon from '../components/HarmonyShareIcon.vue';
import MaintenanceTag from '../components/MaintenanceTag.vue';
import { hmApi } from '../services/hm-api';
import { getAppDetail } from '../services/next-api';
import { isMaintenance } from '../services/upstream-status';

defineOptions({ name: 'InviteTestDetailView' });

const route = useRoute();
const router = useRouter();
const layoutStore = useLayoutStore();

const loading = ref(false);
const summary = ref<any>(null);
const history = ref<any[]>([]);
const rawLinks = ref<any[]>([]);
const siblingTasks = ref<any[]>([]);
/** 应用类型 / 分类（邀测摘要里没有，取应用信息接口） */
const categoryText = ref('');
/** 邀测接口不带截图，按 app_id 补取应用详情后交给截图画廊筛选 */
const appScreenshotSource = ref<any>(null);
let appExtrasRequestId = 0;

const taskId = computed(() => String(route.params.taskId || ''));

/** 设备码 → 名称 + 站点设备图标（与应用详情页同一套） */
const DEVICE_CODE_META: Record<string, { label: string; kind: DeviceKind }> = {
  '0': { label: '手机', kind: 'phone' },
  '3': { label: '智慧屏', kind: 'tv' },
  '4': { label: '平板', kind: 'tablet' },
  '7': { label: '手表', kind: 'watch' },
  '14': { label: '折叠屏', kind: 'phone' },
  '15': { label: '电脑', kind: 'pc' },
};

interface DeviceChip {
  code: string;
  label: string;
  kind: DeviceKind;
}

const deviceItems = computed<DeviceChip[]>(() => {
  const codes = summary.value?.device_types;
  if (!Array.isArray(codes)) return [];
  const out: DeviceChip[] = [];
  for (const raw of codes) {
    const meta = DEVICE_CODE_META[String(Number(raw))];
    if (meta && !out.some((d) => d.label === meta.label)) out.push({ code: String(raw), ...meta });
  }
  return out;
});

const statusInfo = (status: number) => {
  switch (status) {
    case 0: return { label: '可测', type: 'success' as const };
    case -1: return { label: '未开始 / 已过期', type: 'info' as const };
    case -2: return { label: '已失效', type: 'danger' as const };
    case -3: return { label: '设备不支持', type: 'warning' as const };
    default: return { label: '未知', type: 'info' as const };
  }
};

const fmtDate = (iso?: string) => {
  if (!iso) return '--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** 完整日期时间：YYYY-MM-DD HH:mm */
const fmtDateTime = (iso?: string) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

/** 应用类型：ctype 17 = 纯血鸿蒙应用 */
const ctypeLabel = (ctype?: number) => {
  if (ctype === undefined || ctype === null) return '—';
  return ctype === 17 ? '纯血鸿蒙应用' : '应用';
};

/** 补取应用分类与截图；应用详情不可用时回退到 appinfo 分类 */
const fetchAppExtras = async (appId?: string) => {
  if (!appId) {
    categoryText.value = '';
    appScreenshotSource.value = null;
    return;
  }
  const requestId = ++appExtrasRequestId;

  try {
    const detail = await getAppDetail(appId);
    if (requestId !== appExtrasRequestId) return;
    if (detail) {
      categoryText.value = [detail.kind_type_name, detail.kind_name].filter(Boolean).join(' · ');
      appScreenshotSource.value = detail;
      return;
    }

    const res = await hmApi.get<any>('/miaomiao/appinfo', { app_id: appId });
    if (requestId !== appExtrasRequestId) return;
    const info = res?.data || null;
    categoryText.value = [info?.kind_type_name, info?.kind_name].filter(Boolean).join(' · ');
    appScreenshotSource.value = null;
  } catch {
    if (requestId !== appExtrasRequestId) return;
    categoryText.value = '';
    appScreenshotSource.value = null;
  }
};

/** AppTest 加入页（应用市场测试加入入口） */
const joinLink = computed(() => (taskId.value ? `https://appgallery.huawei.com/apptest/join/${taskId.value}` : ''));

/** 邀测网页（带 appoid 才能正确打开） */
const wapLink = computed(() => {
  if (!taskId.value) return '';
  const oid = summary.value?.app_oid;
  return `https://appgallery.huawei.com/link/invite-test-wap?taskId=${taskId.value}${oid ? `&appoid=${oid}` : ''}`;
});

/** AppTest 客户端直达：有邀请码时用 apptest:// 协议 */
const apptestDeeplink = computed(() => {
  const code =
    summary.value?.latest_invite_code ||
    rawLinks.value.find((l) => l?.invite_code)?.invite_code ||
    rawLinks.value.find((l) => l?.invitation_code)?.invitation_code ||
    '';
  return code ? `apptest://appgallery.huawei.com/apptest?inviteCode=${code}` : '';
});

/** 应用市场客户端直达：优先用接口给的链接，否则按任务编号拼一个 */
const storeDeeplink = computed(() => {
  const fromLink = rawLinks.value.find((l) => l?.link_type === 'store_deeplink')?.normalized_url;
  if (fromLink) return fromLink;
  return taskId.value ? `store://appgallery.huawei.com/app/test?taskId=${taskId.value}` : '';
});

const linkTypeLabel = (type?: string) => {
  switch (type) {
    case 'invite_test_wap': return '邀测网页';
    case 'apptest_join': return 'AppTest 加入页';
    case 'apptest_public': return 'AppTest 公开短链';
    case 'store_deeplink': return '应用市场直达';
    default: return type || '邀测链接';
  }
};

const LINK_ORDER = ['invite_test_wap', 'apptest_join', 'apptest_public', 'store_deeplink'];

const links = computed(() => {
  const byType = new Map<string, { type: string; label: string; url: string }>();
  const add = (type: string, url: string) => {
    if (!url) return;
    byType.set(type, { type, label: linkTypeLabel(type), url });
  };
  for (const l of rawLinks.value) {
    if (l?.normalized_url) add(l.link_type || 'other', l.normalized_url);
  }
  // 构造的入口覆盖后端同名链接（邀测网页带 appoid 才能正确打开）
  add('apptest_join', joinLink.value);
  add('invite_test_wap', wapLink.value);
  const rank = (t: string) => {
    const i = LINK_ORDER.indexOf(t);
    return i < 0 ? 99 : i;
  };
  return [...byType.values()].sort((a, b) => rank(a.type) - rank(b.type));
});

/** 版本构建号：version_code_build，如 2000006_1 */
const buildText = computed(() => {
  const s = summary.value;
  if (!s) return '';
  return [s.version_code, s.build].filter((v) => v !== undefined && v !== null && v !== '').join('_');
});

const remainingDays = computed(() => {
  const end = summary.value?.end_time;
  if (!end) return null;
  const t = new Date(end).getTime();
  if (Number.isNaN(t)) return null;
  return Math.ceil((t - Date.now()) / 86400000);
});

interface InfoItem {
  label: string;
  value?: string;
  /** 用标签样式展示（应用类型） */
  tag?: boolean;
  /** 用站点设备图标展示（支持设备） */
  devices?: DeviceChip[];
}

const infoItems = computed<InfoItem[]>(() => {
  const s = summary.value;
  if (!s) return [];
  return [
    { label: '应用编号', value: s.app_id || '—' },
    { label: '任务编号', value: s.task_id || '—' },
    { label: '应用 OID', value: s.app_oid || '—' },
    { label: '应用类型', value: categoryText.value || ctypeLabel(s.ctype), tag: true },
    { label: '发布站点', value: s.site || '—' },
    { label: '支持设备', devices: deviceItems.value },
    { label: '测试周期', value: `${fmtDateTime(s.start_time)} ~ ${fmtDateTime(s.end_time)}` },
    { label: '已收录入口数', value: `${s.link_count ?? 0} 条` },
  ];
});

const copyText = async (text?: string, label?: string) => {
  if (!text) {
    ElMessage.warning('没有可复制的内容');
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
    ElMessage.success(`已复制 ${label || ''}`.trim());
  } catch {
    ElMessage.error('复制失败，请手动复制');
  }
};

/** 点击链接卡片：打开链接 */
const handleLink = (url: string) => {
  if (!url) return;
  window.open(url, '_blank', 'noopener');
};

/** 跳到同应用的其他测试任务 */
const goSibling = (t: any) => {
  if (t?.task_id) router.push({ name: 'invite-test-detail', params: { taskId: t.task_id } });
};

/** 分享按钮：走全站统一的分享（支持系统分享，降级为复制链接） */
const sharePage = () => shareCurrentPage('已复制邀测分享信息');

/** 测试：优先呼起 AppTest 客户端，没有邀请码就呼起应用市场客户端 */
const openTest = () => {
  const url = apptestDeeplink.value || storeDeeplink.value;
  if (!url) return;
  const link = document.createElement('a');
  link.href = url;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
};

const fetchDetail = async () => {
  if (!taskId.value) return;
  loading.value = true;
  appExtrasRequestId += 1;
  categoryText.value = '';
  appScreenshotSource.value = null;
  try {
    const res = await hmApi.get<any>(`/miaomiao/invite-records/${taskId.value}`);
    const data = res?.data || null;
    summary.value = data?.summary || null;
    history.value = Array.isArray(data?.history) ? data.history : [];
    rawLinks.value = Array.isArray(data?.links) ? data.links : [];
    siblingTasks.value = Array.isArray(data?.sibling_tasks) ? data.sibling_tasks : [];

    // 应用类型 / 分类与截图（不阻塞首屏）
    void fetchAppExtras(summary.value?.app_id);

    // 顶栏只展示应用名称；分享卡片带上应用名称与说明
    const appName = summary.value?.app_name;
    if (appName) {
      layoutStore.setPageInfo(appName, true, () => goBackOrHome(router, '/invite-test'));
      setPageShareMeta({
        title: `尝鲜应用 | ${appName}`,
        // 标签页标题不带「尝鲜应用」，简洁一点
        documentTitle: appName,
        description: summary.value?.app_desc || summary.value?.test_desc || '',
        image: summary.value?.app_icon || '',
      });
    }
  } catch {
    summary.value = null;
    history.value = [];
    rawLinks.value = [];
    siblingTasks.value = [];
  } finally {
    loading.value = false;
  }
};

onBeforeUnmount(clearPageShareMeta);

watch(taskId, fetchDetail, { immediate: true });
</script>

<style scoped>
.invite-detail {
  padding: 20px 20px 40px;
  max-width: 940px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.panel {
  border-radius: 16px;
}

.panel :deep(.el-card__body) {
  padding: 18px;
}

.panel-title {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 12px;
  font-size: 15px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.panel-count {
  font-size: 12px;
  font-weight: 400;
  color: var(--el-text-color-secondary);
}

/* ---------- 头部 ---------- */
.hero {
  display: flex;
  align-items: center;
  gap: 14px;
}

.hero-icon {
  width: 64px;
  height: 64px;
  border-radius: 15px;
  object-fit: cover;
  flex: none;
}

.hero-main {
  flex: 1;
  min-width: 0;
}

.hero-name {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  letter-spacing: -0.3px;
  color: var(--el-text-color-primary);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.hero-tags {
  margin-top: 6px;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 12.5px;
  color: var(--el-text-color-secondary);
}

/* 操作按钮：两个等宽胶囊，和应用详情页一致 */
.hero-actions {
  flex: none;
  display: flex;
  align-items: center;
  gap: 10px;
}

.hero-ver-inline {
  margin-left: 8px;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;
}

.hero-days {
  padding: 1px 8px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--el-color-primary) 12%, transparent);
  color: var(--el-color-primary);
  font-size: 11.5px;
}

.hero-actions :deep(.el-button) {
  width: 88px;
  height: 32px;
  padding: 0;
}

.hero-actions :deep(.el-icon) {
  font-size: 17px;
}

/* 应用信息网格：两列，label 固定宽度保证 value 对齐 */
.info-grid {
  margin-top: 16px;
  border-top: 1px solid var(--el-border-color-lighter);
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.info-item {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px 0;
  border-bottom: 1px solid var(--el-border-color-lighter);
  min-width: 0;
}

.info-label {
  flex: 0 0 112px;
  font-size: 12.5px;
  color: var(--el-text-color-secondary);
}

.info-value {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

/* 支持设备：只展示站点设备图标（名称走 title / aria-label） */
.device-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  overflow: visible;
  white-space: normal;
}

.device-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--el-text-color-regular);
}

.device-none {
  font-size: 13px;
  color: var(--el-text-color-placeholder);
}

/* ---------- 链接 ---------- */
.link-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.link-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  background: var(--el-fill-color-lighter);
  cursor: pointer;
  transition: border-color 0.16s ease, background 0.16s ease;
}

.link-row:hover,
.link-row:focus-visible {
  border-color: var(--el-color-primary);
  background: color-mix(in srgb, var(--el-color-primary) 6%, transparent);
}

.link-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.link-copy-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--el-text-color-secondary);
  cursor: pointer;
  transition: background-color 0.16s ease, color 0.16s ease;
}

.link-copy-btn:hover {
  background: var(--el-fill-color);
  color: var(--el-color-primary);
}

.link-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-color-primary);
}

.link-url {
  font-size: 11.5px;
  color: var(--el-text-color-placeholder);
  font-family: Consolas, monospace;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ---------- 已收录入口明细 ---------- */
.entry-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.entry-row {
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  background: var(--el-fill-color-lighter);
}

.entry-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 4px;
}

.entry-type {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-color-primary);
}

.entry-url {
  font-size: 11.5px;
  color: var(--el-text-color-placeholder);
  font-family: Consolas, monospace;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.entry-meta {
  margin-top: 6px;
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  font-size: 11.5px;
  color: var(--el-text-color-secondary);
}

/* ---------- 同应用其他测试任务 ---------- */
.sibling-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sibling-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  background: var(--el-fill-color-lighter);
  cursor: pointer;
  transition: border-color 0.16s ease, background 0.16s ease;
}

.sibling-row:hover,
.sibling-row:focus-visible {
  border-color: var(--el-color-primary);
  background: color-mix(in srgb, var(--el-color-primary) 6%, transparent);
}

.sibling-ver {
  flex: none;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.sibling-ver em {
  font-style: normal;
  font-weight: 400;
  color: var(--el-text-color-placeholder);
}

.sibling-period {
  flex: 1;
  min-width: 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ---------- 文本（测试说明 / 应用介绍 / 版本说明 统一为可滚动文本框） ---------- */
.desc-box {
  margin: 0;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--el-fill-color-lighter);
  font-family: inherit;
  font-size: 12.5px;
  line-height: 1.65;
  color: var(--el-text-color-secondary);
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 160px;
  overflow-y: auto;
}

/* ---------- 版本历史 ---------- */
.history {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.hist-item {
  padding: 12px 14px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
}

.hist-head {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  font-size: 12.5px;
  color: var(--el-text-color-secondary);
}

.hist-ver {
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.hist-ver em {
  font-style: normal;
  font-weight: 400;
  color: var(--el-text-color-placeholder);
}

.hist-date {
  font-variant-numeric: tabular-nums;
}

.hist-desc {
  margin-top: 8px;
}

.detail-empty {
  margin: 0;
  padding: 16px;
  text-align: center;
  font-size: 12.5px;
  color: var(--el-text-color-placeholder);
}

@media (max-width: 640px) {
  .invite-detail {
    padding: 12px 10px 24px;
    gap: 12px;
  }
  .panel :deep(.el-card__body) {
    padding: 14px;
  }
  .hero {
    flex-wrap: wrap;
    gap: 12px;
  }
  .hero-icon {
    width: 52px;
    height: 52px;
    border-radius: 13px;
  }
  .hero-name {
    font-size: 17px;
    /* 窄屏允许换行：长应用名不再被单行省略号截断 */
    white-space: normal;
    overflow: visible;
    overflow-wrap: anywhere;
    text-overflow: clip;
  }
  .hero-ver-inline {
    margin-left: 6px;
    font-size: 12.5px;
  }
  .hero-tags {
    margin-top: 5px;
    gap: 6px;
  }
  /* 操作按钮：占满一行，两个等宽胶囊（与应用详情页一致） */
  .hero-actions {
    width: 100%;
    gap: 10px;
  }
  .hero-actions :deep(.el-button) {
    flex: 1 1 0;
    width: auto;
  }
  /* 移动端不展示「已上架 · 包名」 */
  :deep(.hero-listed) {
    display: none;
  }
  .info-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  /* 窄屏：标签左、值右，长 ID 换行，行高收紧，避免整页拖太长 */
  .info-item {
    gap: 10px;
    padding: 7px 0;
  }
  .info-label {
    flex: 0 0 88px;
    font-size: 11.5px;
  }
  .info-value {
    font-size: 12.5px;
    white-space: normal;
    overflow: visible;
    text-overflow: clip;
    overflow-wrap: anywhere;
  }
}
</style>
