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
        <span class="panel-hint">粘贴邀测分享链接、测试短链或 32 位任务 ID</span>
      </div>
      <div class="parse-row">
        <el-input v-model="parseInput" placeholder="邀测分享链接 / 测试短链 / 任务 ID" clearable @keyup.enter="parseLink" />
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
        <button v-if="parseResult.task_id" type="button" class="go-btn" @click="goParseDetail">详情</button>
      </div>
    </el-card>

    <!-- 邀测列表 -->
    <el-card class="panel" shadow="never">
      <div class="panel-head">
        <div class="panel-head-left">
          <span class="panel-title">邀测任务</span>
          <span class="panel-hint">共 {{ total }} 个应用 · {{ totalTasks }} 个任务</span>
          <el-tag v-if="isMaintenance" type="warning" size="small" effect="light">维护中</el-tag>
        </div>
      </div>

      <div class="toolbar">
        <el-input v-model="keyword" placeholder="搜索应用名称 / App ID / 任务 ID" clearable class="search-input" @keyup.enter="search" />
        <el-select v-model="statusFilter" placeholder="全部状态" class="status-select" @change="search">
          <el-option v-for="opt in STATUS_OPTIONS" :key="opt.value" :label="opt.label" :value="opt.value" />
        </el-select>
        <el-button :loading="loading" @click="search">查询</el-button>
      </div>

      <div class="rec-list">
        <!-- 加载中：列表骨架（不再出现转圈） -->
        <div v-if="loading && !records.length" class="rec-skeleton-list">
          <div v-for="i in 8" :key="`sk-${i}`" class="rec-skeleton-row" aria-hidden="true">
            <span class="rec-skeleton-icon"></span>
            <span class="rec-skeleton-lines">
              <span class="rec-skeleton-name"></span>
              <span class="rec-skeleton-chip"></span>
            </span>
            <span class="rec-skeleton-tag"></span>
          </div>
        </div>
        <template v-else>
          <article v-for="r in records" :key="r.app_id" class="rec" @click="goDetail(r)">
            <img v-if="r.app_icon" :src="r.app_icon" class="rec-icon" alt="" loading="lazy" />
            <div class="rec-main">
              <!-- 第一行：应用名；版本胶囊统一放到第二行 -->
              <div class="rec-name" :title="r.app_name">{{ r.app_name }}</div>
              <div v-if="visibleTasks(r).length" class="rec-task-chips">
                <button
                  v-for="t in visibleTasks(r)"
                  :key="t.task_id"
                  type="button"
                  class="task-chip"
                  :title="`查看 v${t.version_name || ''} 的测试详情`"
                  @click.stop="goTask(t.task_id)"
                >
                  <span class="task-chip-ver">v{{ t.version_name || '—' }}</span>
                  <span v-if="t.end_time" class="task-chip-end">{{ fmtTaskEnd(t.end_time) }}</span>
                </button>
              </div>
            </div>
            <div class="rec-status">
              <el-tag :type="statusInfo(r.status).type" size="small" effect="light">{{ statusInfo(r.status).label }}</el-tag>
            </div>
          </article>
        </template>

        <el-empty
          v-if="!loading && !records.length"
          :description="isMaintenance ? '服务维护中，暂无法获取邀测任务' : '没有找到邀测任务'"
        />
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
import { hmApi } from '../services/hm-api';
import { isMaintenance } from '../services/upstream-status';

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
  version_code?: string;
  status: number;
  start_time?: string;
  end_time?: string;
}

interface InviteRecord {
  app_id: string;
  app_name: string;
  app_icon?: string;
  version_name?: string;
  version_code?: string;
  end_time?: string;
  status: number;
  task_id: string;
  task_count: number;
  tasks?: InviteTask[];
}

const keyword = ref('');
const statusFilter = ref('');
const page = ref(1);
const records = ref<InviteRecord[]>([]);
const total = ref(0);
const totalTasks = ref(0);
const loading = ref(false);

const router = useRouter();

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

/** 卡片第二行的版本胶囊：优先用 tasks，缺失时退回记录自身的版本 */
const visibleTasks = (r: InviteRecord): InviteTask[] => {
  const list = r.tasks || [];
  if (list.length) return list;
  if (!r.version_name) return [];
  return [{ task_id: r.task_id, version_name: r.version_name, end_time: r.end_time, status: r.status }];
};

/** 点击某个版本的胶囊：直接进该任务的详情页 */
const goTask = (taskId: string) => {
  if (taskId) router.push({ name: 'invite-test-detail', params: { taskId } });
};

/** 任务剩余时间：剩余 20 天 / 已截止 */
const fmtTaskEnd = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const days = Math.ceil((d.getTime() - Date.now()) / 86400000);
  return days > 0 ? `剩余 ${days} 天` : '已截止';
};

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

const goDetail = (r: InviteRecord) => {
  router.push({ name: 'invite-test-detail', params: { taskId: r.task_id } });
};

/** 解析结果直接进邀测详情页 */
const goParseDetail = () => {
  const id = parseResult.value?.task_id;
  if (id) router.push({ name: 'invite-test-detail', params: { taskId: id } });
};

const parseLink = async () => {
  const input = parseInput.value.trim();
  if (!input || parseLoading.value) return;
  parseLoading.value = true;
  parseError.value = '';
  parseResult.value = null;
  try {
    // 先按「邀测」解析；公开短链（apptest/<短码>）只有 apptest 接口认，失败时自动回退
    let res = await hmApi.get<any>('/miaomiao/invite-test', { input });
    if (!res?.success || !res.data) {
      const alt = await hmApi.get<any>('/miaomiao/apptest', { input }).catch(() => null);
      if (alt?.success && alt.data) res = alt;
    }
    if (res?.success && res.data) {
      parseResult.value = {
        ...res.data,
        task_id: res.data.task_id || res.data.task_info?.task_id || ''
      };
      if (!res.data.links?.apptest_join) {
        parseError.value = '已解析，但未取到测试入口链接';
      }
    } else {
      parseError.value = res?.data?.rtn_desc || res?.data?.error || '解析失败';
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
  border: 0;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  background: var(--el-color-primary);
  color: #fff;
  font-size: 12px;
  font-weight: 500;
  text-decoration: none;
  cursor: pointer;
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

/* 列表骨架：一行一条，结构跟真实行一致 */
.rec-skeleton-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.rec-skeleton-row {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 76px;
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  background: var(--el-bg-color);
}

.rec-skeleton-icon {
  width: 44px;
  height: 44px;
  border-radius: 11px;
  flex: none;
  background: var(--el-fill-color);
  animation: rec-skeleton-pulse 1.4s ease-in-out infinite;
}

.rec-skeleton-lines {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.rec-skeleton-name {
  width: 40%;
  height: 14px;
  border-radius: 4px;
  background: var(--el-fill-color);
  animation: rec-skeleton-pulse 1.4s ease-in-out infinite;
}

.rec-skeleton-tag {
  width: 48px;
  height: 20px;
  border-radius: 10px;
  flex: none;
  background: var(--el-fill-color);
  animation: rec-skeleton-pulse 1.4s ease-in-out infinite;
}

.rec-skeleton-chip {
  width: 46%;
  height: 20px;
  border-radius: 999px;
  background: var(--el-fill-color);
  animation: rec-skeleton-pulse 1.4s ease-in-out infinite;
}

@keyframes rec-skeleton-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.45; }
}

.rec {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr) auto;
  grid-template-areas: 'icon main status';
  align-items: center;
  gap: 12px;
  min-height: 76px;
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  background: var(--el-bg-color);
  cursor: pointer;
  transition: border-color 0.16s ease, background 0.16s ease;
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

/* 第二行：每个测试任务一枚胶囊（版本 / 状态 / 剩余时间） */
.rec-task-chips {
  margin-top: 8px;
  display: flex;
  flex-wrap: nowrap;
  gap: 8px;
  overflow: hidden;
}

.task-chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 4px 10px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 999px;
  background: var(--el-fill-color-lighter);
  font-family: inherit;
  font-size: 11.5px;
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  cursor: pointer;
  transition: border-color 0.16s ease, background 0.16s ease;
}

.task-chip:hover {
  border-color: var(--el-color-primary);
  background: color-mix(in srgb, var(--el-color-primary) 6%, transparent);
}

.task-chip-ver {
  color: var(--el-text-color-primary);
  font-weight: 600;
}

.rec-status {
  grid-area: status;
  display: flex;
  align-items: center;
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

@media (max-width: 640px) {
  .invite-view {
    padding: 16px 14px 28px;
  }
  .parse-row {
    flex-direction: column;
  }
  /* 窄屏不展示剩余时间，胶囊只留版本号 + 构建号，避免换行 */
  .task-chip-end {
    display: none;
  }
}
</style>
