<template>
  <div class="invite-view">
    <header class="invite-head">
      <h1>邀测</h1>
      <p>浏览可参与的鸿蒙应用邀测任务，一键前往测试</p>
    </header>

    <!-- 解析邀测链接 -->
    <el-card class="panel" shadow="never">
      <div class="panel-head">
        <span class="panel-title">解析邀测链接</span>
        <span class="panel-hint">粘贴邀测分享链接或 32 位任务 ID</span>
      </div>
      <div class="parse-row">
        <el-input v-model="parseInput" placeholder="邀测分享链接 / 任务 ID" clearable @keyup.enter="parseLink" />
        <el-button type="primary" :loading="parseLoading" @click="parseLink">解析</el-button>
      </div>

      <div v-if="parseError" class="parse-error">{{ parseError }}</div>

      <div v-else-if="parseResult" class="parse-ok">
        <img v-if="parseResult.app_info?.app_icon" :src="parseResult.app_info.app_icon" class="parse-icon" alt="" />
        <div class="parse-info">
          <div class="parse-name">{{ parseResult.app_info?.app_name || '未知应用' }}</div>
          <div class="parse-sub">
            <span v-if="parseResult.app_info?.version_name">v{{ parseResult.app_info.version_name }}</span>
            <span v-if="parseResult.task_id" class="parse-taskid">{{ parseResult.task_id }}</span>
          </div>
        </div>
        <a v-if="parseResult.links?.apptest_join" :href="parseResult.links.apptest_join" target="_blank" rel="noopener" class="go-btn">去测试</a>
      </div>
    </el-card>

    <!-- 邀测列表 -->
    <el-card class="panel" shadow="never">
      <div class="panel-head">
        <div class="panel-head-left">
          <span class="panel-title">邀测任务</span>
          <span class="panel-hint">共 {{ total }} 个应用 · {{ totalTasks }} 个任务</span>
        </div>
      </div>

      <div class="toolbar">
        <el-input v-model="keyword" placeholder="搜索应用名称 / App ID / 任务 ID" clearable class="search-input" @keyup.enter="search" />
        <el-select v-model="statusFilter" placeholder="全部状态" class="status-select" @change="search">
          <el-option v-for="opt in STATUS_OPTIONS" :key="opt.value" :label="opt.label" :value="opt.value" />
        </el-select>
        <el-button :loading="loading" @click="search">查询</el-button>
      </div>

      <div v-loading="loading" class="rec-list">
        <div v-for="r in records" :key="r.app_id" class="rec-item">
          <article
            class="rec"
            :class="{ 'is-open': expanded === r.app_id }"
            @click="toggle(r.app_id)"
          >
            <img v-if="r.app_icon" :src="r.app_icon" class="rec-icon" alt="" loading="lazy" />
            <div class="rec-main">
              <div class="rec-name" :title="r.app_name">{{ r.app_name }}</div>
              <div class="rec-meta">
                <span class="meta-ver">{{ r.version_name ? 'v' + r.version_name : '—' }}</span>
                <span class="meta-tasks">{{ r.task_count }} 个任务</span>
              </div>
            </div>
            <div class="rec-status">
              <el-tag :type="statusInfo(r.status).type" size="small" effect="light">{{ statusInfo(r.status).label }}</el-tag>
            </div>
            <div class="rec-actions">
              <el-button size="small" type="primary" :disabled="r.status !== 0" @click.stop="openTest(r)">去测试</el-button>
              <el-icon class="rec-caret" :class="{ 'is-open': expanded === r.app_id }"><ArrowDown /></el-icon>
            </div>
          </article>

          <el-collapse-transition>
            <div v-if="expanded === r.app_id" class="rec-expand">
              <div class="expand-title">尝鲜测试</div>
              <div class="expand-links">
                <a :href="joinUrl(r.task_id)" target="_blank" rel="noopener" class="expand-link" @click.stop>
                  <span class="expand-name">AppTest 加入页</span>
                  <span class="expand-url">{{ joinUrl(r.task_id) }}</span>
                </a>
                <a :href="wapUrl(r)" target="_blank" rel="noopener" class="expand-link" @click.stop>
                  <span class="expand-name">邀测网页</span>
                  <span class="expand-url">{{ wapUrl(r) }}</span>
                </a>
              </div>
              <div class="expand-foot">
                <el-button link type="primary" @click.stop="goDetail(r)">查看全部信息 →</el-button>
              </div>
            </div>
          </el-collapse-transition>
        </div>

        <el-empty v-if="!loading && !records.length" description="没有找到邀测任务" />
      </div>

      <div v-if="totalPages > 1" class="pager">
        <el-button size="small" :disabled="page <= 1" @click="goPage(-1)">上一页</el-button>
        <span class="pager-info">{{ page }} / {{ totalPages }}</span>
        <el-button size="small" :disabled="page >= totalPages" @click="goPage(1)">下一页</el-button>
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowDown } from '@element-plus/icons-vue';
import { hmApi } from '../services/hm-api';

defineOptions({ name: 'InviteTestView' });

const PAGE_SIZE = 20;

const STATUS_OPTIONS = [
  { value: '', label: '全部状态' },
  { value: '0', label: '可测' },
  { value: '-1', label: '未开始 / 已过期' },
  { value: '-2', label: '已失效' },
  { value: '-3', label: '设备不支持' },
];

interface InviteTask {
  task_id: string;
  version_name?: string;
  start_time?: string;
  end_time?: string;
  status: number;
}

interface InviteRecord {
  app_id: string;
  app_name: string;
  app_icon?: string;
  app_oid?: string;
  test_desc?: string;
  version_name?: string;
  status: number;
  task_id: string;
  task_count: number;
  start_time?: string;
  end_time?: string;
  tasks: InviteTask[];
}

const keyword = ref('');
const statusFilter = ref('');
const page = ref(1);
const records = ref<InviteRecord[]>([]);
const total = ref(0);
const totalTasks = ref(0);
const loading = ref(false);

const router = useRouter();
const expanded = ref('');

const parseInput = ref('');
const parseLoading = ref(false);
const parseError = ref('');
const parseResult = ref<any>(null);

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)));

const statusInfo = (status: number) => {
  switch (status) {
    case 0: return { label: '可测', type: 'success' as const };
    case -1: return { label: '未开始 / 已过期', type: 'info' as const };
    case -2: return { label: '已失效', type: 'danger' as const };
    case -3: return { label: '设备不支持', type: 'warning' as const };
    default: return { label: '未知', type: 'info' as const };
  }
};

const joinUrl = (taskId: string) => `https://appgallery.huawei.com/apptest/join/${taskId}`;

const fetchRecords = async () => {
  loading.value = true;
  try {
    const params: Record<string, any> = {
      limit: PAGE_SIZE,
      offset: (page.value - 1) * PAGE_SIZE,
    };
    if (keyword.value.trim()) params.q = keyword.value.trim();
    if (statusFilter.value !== '') params.status = Number(statusFilter.value);

    const res = await hmApi.get<any>('/miaomiao/invite-records', params);
    const data = res?.data || {};
    records.value = Array.isArray(data.items) ? data.items : [];
    total.value = Number(data.total) || 0;
    totalTasks.value = Number(data.total_tasks) || 0;
  } catch {
    records.value = [];
    total.value = 0;
    totalTasks.value = 0;
  } finally {
    loading.value = false;
  }
};

const search = () => {
  page.value = 1;
  fetchRecords();
};

const goPage = (delta: number) => {
  const next = page.value + delta;
  if (next < 1 || next > totalPages.value) return;
  page.value = next;
  fetchRecords();
};

const toggle = (appId: string) => {
  expanded.value = expanded.value === appId ? '' : appId;
};

const goDetail = (r: InviteRecord) => {
  router.push({ name: 'invite-test-detail', params: { taskId: r.task_id } });
};

/** 邀测网页（带 appoid 才能正确打开） */
const wapUrl = (r: InviteRecord) => {
  const base = `https://appgallery.huawei.com/link/invite-test-wap?taskId=${r.task_id}`;
  return r.app_oid ? `${base}&appoid=${r.app_oid}` : base;
};

const openTest = (r: InviteRecord) => {
  if (r.status !== 0 || !r.task_id) return;
  // 优先打开邀测网页；AppTest 加入页作为备选保留在展开区
  window.open(wapUrl(r), '_blank', 'noopener');
};

const parseLink = async () => {
  const input = parseInput.value.trim();
  if (!input || parseLoading.value) return;
  parseLoading.value = true;
  parseError.value = '';
  parseResult.value = null;
  try {
    const res = await hmApi.get<any>('/miaomiao/invite-test', { input });
    if (res?.success && res.data) {
      parseResult.value = res.data;
      if (!res.data.links?.apptest_join) {
        parseError.value = '已解析，但未取到测试入口链接';
      }
    } else {
      parseError.value = res?.data?.error || '解析失败';
    }
  } catch (e: any) {
    parseError.value = e?.message || '解析失败';
  } finally {
    parseLoading.value = false;
  }
};

onMounted(fetchRecords);
</script>

<style scoped>
.invite-view {
  padding: 24px 20px 40px;
  max-width: 940px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.invite-head h1 {
  margin: 0;
  font-size: 24px;
  font-weight: 700;
  letter-spacing: -0.5px;
  color: var(--el-text-color-primary);
}

.invite-head p {
  margin: 6px 0 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.panel {
  border-radius: 16px;
}

.panel :deep(.el-card__body) {
  padding: 16px 18px;
}

.panel-head {
  display: flex;
  align-items: baseline;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}

.panel-head-left {
  display: flex;
  align-items: baseline;
  gap: 10px;
  flex-wrap: wrap;
}

.panel-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.panel-hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

/* ---------- 解析 ---------- */
.parse-row {
  display: flex;
  gap: 10px;
}

.parse-row :deep(.el-input) {
  flex: 1;
}

.parse-error {
  margin-top: 12px;
  padding: 9px 12px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--el-color-danger) 8%, transparent);
  border: 1px solid color-mix(in srgb, var(--el-color-danger) 22%, transparent);
  color: var(--el-color-danger);
  font-size: 12.5px;
}

.parse-ok {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 12px;
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  background: var(--el-fill-color-lighter);
}

.parse-icon {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  object-fit: cover;
  flex: none;
}

.parse-info {
  flex: 1;
  min-width: 0;
}

.parse-name {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.parse-sub {
  margin-top: 2px;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11.5px;
  color: var(--el-text-color-secondary);
  min-width: 0;
}

.parse-taskid {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: Consolas, monospace;
  color: var(--el-text-color-placeholder);
}

.go-btn {
  flex: none;
  height: 28px;
  padding: 0 13px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  background: var(--el-color-primary);
  color: #fff;
  font-size: 12px;
  font-weight: 500;
  text-decoration: none;
}

.go-btn:hover {
  opacity: 0.9;
}

/* ---------- 列表 ---------- */
.toolbar {
  display: flex;
  gap: 10px;
  margin-bottom: 14px;
  flex-wrap: wrap;
}

.search-input {
  flex: 1;
  min-width: 200px;
}

.status-select {
  width: 160px;
}

.rec-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 80px;
}

.rec {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr) 120px auto;
  grid-template-areas: 'icon main status actions';
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  background: var(--el-bg-color);
  cursor: pointer;
  transition: border-color 0.16s ease, background 0.16s ease;
}

.rec.is-open {
  border-bottom-left-radius: 0;
  border-bottom-right-radius: 0;
  border-color: var(--el-border-color);
  background: var(--el-fill-color-lighter);
}

.rec:hover {
  border-color: var(--el-border-color);
  background: var(--el-fill-color-lighter);
}

.rec-icon {
  grid-area: icon;
  width: 44px;
  height: 44px;
  border-radius: 11px;
  object-fit: cover;
}

.rec-main {
  grid-area: main;
  min-width: 0;
}

.rec-name {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.rec-meta {
  margin-top: 4px;
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;
}

.rec-meta > span {
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rec-status {
  grid-area: status;
  display: flex;
  align-items: center;
  justify-self: start;
}

.rec-actions {
  grid-area: actions;
  display: flex;
  align-items: center;
  gap: 6px;
  justify-self: end;
}

.pager {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  margin-top: 16px;
}

.pager-info {
  font-size: 12.5px;
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;
}

/* ---------- 展开 · 尝鲜测试 ---------- */
.rec-item {
  display: flex;
  flex-direction: column;
}

.rec-caret {
  margin-left: 2px;
  color: var(--el-text-color-placeholder);
  transition: transform 0.2s ease;
}

.rec-caret.is-open {
  transform: rotate(180deg);
}

.rec-expand {
  padding: 14px;
  border: 1px solid var(--el-border-color-lighter);
  border-top: 0;
  border-radius: 0 0 12px 12px;
  background: var(--el-fill-color-lighter);
}

.expand-title {
  margin-bottom: 10px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--el-text-color-secondary);
}

.expand-links {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 8px;
}

.expand-link {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  background: var(--el-bg-color);
  text-decoration: none;
  transition: border-color 0.16s ease;
}

.expand-link:hover {
  border-color: var(--el-color-primary);
}

.expand-name {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--el-color-primary);
}

.expand-url {
  font-size: 11.5px;
  color: var(--el-text-color-placeholder);
  word-break: break-all;
  font-family: Consolas, monospace;
}

.expand-foot {
  margin-top: 10px;
  display: flex;
  justify-content: flex-end;
}

@media (max-width: 640px) {
  .invite-view {
    padding: 16px 14px 28px;
  }
  .parse-row {
    flex-direction: column;
  }
  .rec {
    grid-template-columns: 44px minmax(0, 1fr);
    grid-template-areas:
      'icon main'
      'status actions';
    row-gap: 8px;
  }
  .rec-status {
    justify-self: start;
    grid-area: status;
  }
  .rec-actions {
    justify-self: end;
  }
}
</style>
