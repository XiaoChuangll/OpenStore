<template>
  <div class="btwaf-view">
    <AdminPageHeader :embedded="embedded" title="防护日志" />

    <section class="btwaf-shell">
      <div class="btwaf-shell-head">
        <div class="btwaf-view-tabs" role="tablist" aria-label="BTWAF 视图">
          <button
            type="button"
            role="tab"
            class="btwaf-title-tab"
            :class="{ 'is-active': activeView === 'report' }"
            :aria-selected="activeView === 'report'"
            @click="activeView = 'report'"
          >
            安全态势
          </button>
          <button
            type="button"
            role="tab"
            class="btwaf-title-tab"
            :class="{ 'is-active': activeView === 'logs' }"
            :aria-selected="activeView === 'logs'"
            @click="activeView = 'logs'"
          >
            拦截日志
          </button>
        </div>

        <div class="btwaf-head-actions">
          <template v-if="activeView === 'report'">
            <el-radio-group
              v-model="reportRange"
              size="small"
              :disabled="reportLoading"
            >
              <el-radio-button
                v-for="option in REPORT_RANGES"
                :key="option.value"
                :value="option.value"
              >
                {{ option.label }}
              </el-radio-button>
            </el-radio-group>
            <el-button
              size="small"
              :icon="Refresh"
              :loading="reportLoading"
              @click="refreshReport"
            >
              刷新
            </el-button>
          </template>
          <el-button
            v-else
            size="small"
            :icon="Refresh"
            :loading="listLoading"
            @click="refreshFiles"
          >
            刷新文件
          </el-button>
        </div>
      </div>

      <div class="btwaf-shell-body">
        <BtwafReport
          v-show="activeView === 'report'"
          ref="reportRef"
          :range="reportRange"
          @loading-change="reportLoading = $event"
        />

        <div v-show="activeView === 'logs'" class="logs-panel">
          <div class="logs-toolbar">
            <div class="logs-meta">
              <span class="directory-chip" :title="directory">{{ directory }}</span>
              <span class="section-count">{{ files.length }} 个文件</span>
            </div>
          </div>

          <div v-if="!listLoading && !listAvailable" class="unavailable">
            <el-empty :description="listError || '无法读取日志目录'">
              <p class="unavailable-hint">请确认服务器上存在 {{ directory }} 且运行账号有读取权限</p>
            </el-empty>
          </div>

          <div v-else class="workspace">
        <aside class="file-pane">
          <el-input
            v-model="fileKeyword"
            size="small"
            clearable
            :prefix-icon="Search"
            placeholder="筛选文件名"
            class="file-search"
          />

          <div v-if="listLoading && !files.length" class="file-list">
            <div v-for="i in 8" :key="`file-sk-${i}`" class="file-skeleton"></div>
          </div>
          <div v-else-if="filteredFiles.length" class="file-list">
            <button
              v-for="file in filteredFiles"
              :key="file.name"
              type="button"
              class="file-item"
              :class="{ 'is-active': selectedFile === file.name }"
              @click="selectFile(file.name)"
            >
              <span class="file-name" :title="file.name">{{ file.name }}</span>
              <span class="file-meta">{{ formatFileTime(file.mtime) }} · {{ formatSize(file.size) }}</span>
            </button>
          </div>
          <p v-else class="pane-empty">
            {{ files.length ? '没有匹配的日志文件' : '目录下没有 .log 文件' }}
          </p>
        </aside>

        <main class="log-pane">
          <div v-if="!selectedFile" class="viewer-empty">
            <el-empty description="请选择左侧日志文件" :image-size="72" />
          </div>

          <template v-else>
            <header class="viewer-head">
              <div class="viewer-title-block">
                <h3 :title="selectedFile">{{ selectedFile }}</h3>
                <span v-if="logData" class="viewer-meta">
                  {{ formatFileTime(logData.mtime) }} · {{ formatSize(logData.size) }}
                  <template v-if="logData.truncated"> · 仅加载末尾内容</template>
                </span>
              </div>
              <div class="viewer-actions">
                <el-select
                  v-model="tailLines"
                  size="small"
                  class="tail-select"
                  @change="loadSelected"
                >
                  <el-option
                    v-for="count in TAIL_OPTIONS"
                    :key="count"
                    :label="`末尾 ${count} 条`"
                    :value="count"
                  />
                </el-select>
                <el-button size="small" :icon="Refresh" :loading="logLoading" @click="loadSelected">
                  刷新
                </el-button>
              </div>
            </header>

            <div class="filter-row">
              <el-input
                v-model="keyword"
                size="small"
                clearable
                :prefix-icon="Search"
                placeholder="搜索 IP / 请求路径 / 攻击类型 / 规则 / UA"
                class="log-search"
              />
              <el-select
                v-model="typeFilter"
                size="small"
                clearable
                placeholder="全部类型"
                class="type-select"
              >
                <el-option v-for="type in typeOptions" :key="type" :label="type" :value="type" />
              </el-select>
            </div>

            <div v-if="logData" class="summary-bar">
              <span>读取 {{ loadedEntries.length }} 条</span>
              <span>匹配 {{ filteredEntries.length }} 条</span>
              <span>独立 IP {{ uniqueIpCount }}</span>
              <span>类型 {{ typeOptions.length }}</span>
              <span v-if="logData.truncated" class="truncated-note">文件较大，仅展示末尾日志</span>
            </div>

            <div v-if="logLoading && !loadedEntries.length" class="log-skeleton-list" aria-hidden="true">
              <div v-for="i in 6" :key="`log-sk-${i}`" class="log-skeleton">
                <span></span>
                <span></span>
                <span></span>
              </div>
            </div>

            <div v-else-if="pagedEntries.length" class="log-list">
              <article
                v-for="entry in pagedEntries"
                :key="entry.key"
                class="log-card"
                :class="{ 'is-open': expandedKeys.includes(entry.key) }"
              >
                <button type="button" class="log-main" @click="toggleEntry(entry.key)">
                  <div class="log-top">
                    <time class="log-time">{{ entry.time || '未知时间' }}</time>
                    <el-tag v-if="entry.label" size="small" effect="light" type="danger">
                      {{ entry.label }}
                    </el-tag>
                    <span v-if="entry.attackType" class="attack-code">{{ entry.attackType }}</span>
                    <span class="method-pill" :class="methodClass(entry.method)">
                      {{ entry.method || '—' }}
                    </span>
                    <span class="log-ip">{{ entry.ip || '未知 IP' }}</span>
                  </div>
                  <div v-if="entry.path" class="log-path" :title="entry.path">{{ entry.path }}</div>
                  <div v-if="entry.reason" class="log-reason" :title="entry.reason">
                    {{ entry.reason }}
                  </div>
                  <div v-else-if="!entry.parsed && entry.raw" class="log-reason">
                    {{ entry.raw }}
                  </div>
                  <div class="log-foot">
                    <span class="log-ua">{{ entry.userAgent || (entry.parsed ? '无 UA' : '非标准日志格式') }}</span>
                    <span class="log-toggle">
                      {{ expandedKeys.includes(entry.key) ? '收起详情' : '展开详情' }}
                    </span>
                  </div>
                </button>

                <div v-if="expandedKeys.includes(entry.key)" class="log-detail">
                  <dl v-if="entry.parsed" class="detail-grid">
                    <div>
                      <dt>来源 IP</dt>
                      <dd>{{ entry.ip || '—' }}</dd>
                    </div>
                    <div>
                      <dt>请求方法</dt>
                      <dd>{{ entry.method || '—' }}</dd>
                    </div>
                    <div>
                      <dt>攻击标识</dt>
                      <dd>{{ entry.attackType || '—' }}</dd>
                    </div>
                    <div>
                      <dt>规则类型</dt>
                      <dd>{{ entry.label || '—' }}</dd>
                    </div>
                    <div class="is-wide">
                      <dt>请求路径</dt>
                      <dd>{{ entry.path || '—' }}</dd>
                    </div>
                    <div class="is-wide">
                      <dt>命中规则</dt>
                      <dd>{{ entry.reason || '—' }}</dd>
                    </div>
                    <div class="is-wide">
                      <dt>User-Agent</dt>
                      <dd>{{ entry.userAgent || '—' }}</dd>
                    </div>
                  </dl>

                  <template v-if="entry.request || entry.raw">
                    <div class="raw-title">{{ entry.parsed ? '原始请求' : '原始日志' }}</div>
                    <pre class="raw-block">{{ entry.request || entry.raw }}</pre>
                  </template>
                </div>
              </article>
            </div>

            <el-empty
              v-else
              class="log-empty"
              :description="loadedEntries.length ? '没有符合筛选条件的记录' : '该日志文件为空'"
              :image-size="72"
            />

            <div v-if="filteredEntries.length > PAGE_SIZE" class="pager">
              <el-pagination
                v-model:current-page="currentPage"
                :page-size="PAGE_SIZE"
                :total="filteredEntries.length"
                layout="prev, pager, next"
                :pager-count="5"
              />
            </div>
          </template>
        </main>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { Refresh, Search } from '@element-plus/icons-vue';
import AdminPageHeader from '../../components/admin/AdminPageHeader.vue';
import BtwafReport from '../../components/admin/BtwafReport.vue';
import {
  getBtwafLogList,
  getBtwafLogTail,
  type BtwafLogEntry,
  type BtwafLogFile,
  type BtwafLogTail,
  type BtwafReportRange,
} from '../../services/admin';

defineOptions({ name: 'BtwafLogsView' });

const props = defineProps<{ embedded?: boolean }>();
const embedded = props.embedded === true;

const PAGE_SIZE = 50;
const TAIL_OPTIONS = [200, 500, 1000, 2000];
const REPORT_RANGES: Array<{ value: BtwafReportRange; label: string }> = [
  { value: '7d', label: '近 7 天' },
  { value: '30d', label: '近 30 天' },
  { value: 'all', label: '全部' },
];

const activeView = ref<'report' | 'logs'>('report');
const reportRange = ref<BtwafReportRange>('7d');
const reportLoading = ref(false);
const reportRef = ref<InstanceType<typeof BtwafReport> | null>(null);
const files = ref<BtwafLogFile[]>([]);
const directory = ref('正在查找日志目录');
const listAvailable = ref(true);
const listError = ref('');
const listLoading = ref(false);
const fileKeyword = ref('');

const selectedFile = ref('');
const logData = ref<BtwafLogTail | null>(null);
const logLoading = ref(false);
const tailLines = ref(500);
const keyword = ref('');
const typeFilter = ref('');
const currentPage = ref(1);
const expandedKeys = ref<string[]>([]);

const filteredFiles = computed(() => {
  const query = fileKeyword.value.trim().toLowerCase();
  if (!query) return files.value;
  return files.value.filter((file) => file.name.toLowerCase().includes(query));
});

const loadedEntries = computed<Array<BtwafLogEntry & { key: string }>>(() =>
  (logData.value?.entries || []).map((entry, index) => ({
    ...entry,
    key: `line-${index}`,
  }))
);

const typeOptions = computed(() => {
  const set = new Set<string>();
  for (const entry of loadedEntries.value) {
    const type = entry.label || entry.attackType;
    if (type) set.add(type);
  }
  return [...set].sort((a, b) => a.localeCompare(b, 'zh-CN'));
});

const filteredEntries = computed(() => {
  const query = keyword.value.trim().toLowerCase();
  return loadedEntries.value.filter((entry) => {
    if (typeFilter.value && (entry.label || entry.attackType) !== typeFilter.value) {
      return false;
    }
    if (!query) return true;
    return [
      entry.time,
      entry.ip,
      entry.method,
      entry.path,
      entry.userAgent,
      entry.attackType,
      entry.reason,
      entry.label,
      entry.request,
      entry.raw,
    ]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(query));
  });
});

const pagedEntries = computed(() => {
  const start = (currentPage.value - 1) * PAGE_SIZE;
  return filteredEntries.value.slice(start, start + PAGE_SIZE);
});

const uniqueIpCount = computed(
  () => new Set(loadedEntries.value.map((entry) => entry.ip).filter(Boolean)).size
);

const methodClass = (method: string) => {
  const upper = String(method || '').toUpperCase();
  if (upper === 'POST') return 'is-post';
  if (upper === 'PUT' || upper === 'PATCH') return 'is-put';
  if (upper === 'DELETE') return 'is-delete';
  return 'is-get';
};

const formatSize = (bytes: number) => {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / 1024 / 1024).toFixed(2)} MB`;
};

const formatFileTime = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString('zh-CN', { hour12: false });
};

let logRequestId = 0;
const loadSelected = async () => {
  const name = selectedFile.value;
  if (!name) {
    logData.value = null;
    return;
  }
  const request = ++logRequestId;
  logLoading.value = true;
  try {
    const data = await getBtwafLogTail(name, tailLines.value);
    if (request !== logRequestId) return;
    logData.value = data;
    currentPage.value = 1;
    expandedKeys.value = [];
  } catch (error) {
    if (request !== logRequestId) return;
    console.error('Failed to load BTWAF log:', error);
    logData.value = null;
  } finally {
    if (request === logRequestId) logLoading.value = false;
  }
};

const selectFile = (name: string) => {
  if (selectedFile.value === name) return;
  selectedFile.value = name;
  keyword.value = '';
  typeFilter.value = '';
  currentPage.value = 1;
  void loadSelected();
};

const loadFiles = async (preferName?: string) => {
  listLoading.value = true;
  try {
    const result = await getBtwafLogList();
    directory.value = result.directory || directory.value;
    listAvailable.value = result.available;
    listError.value = result.error || '';
    files.value = Array.isArray(result.files) ? result.files : [];

    const nextName =
      (preferName && files.value.some((file) => file.name === preferName) && preferName) ||
      (selectedFile.value &&
        files.value.some((file) => file.name === selectedFile.value) &&
        selectedFile.value) ||
      files.value[0]?.name ||
      '';

    if (nextName) {
      const changed = selectedFile.value !== nextName;
      selectedFile.value = nextName;
      if (changed || !logData.value) await loadSelected();
    } else {
      selectedFile.value = '';
      logData.value = null;
    }
  } catch (error) {
    console.error('Failed to list BTWAF logs:', error);
    listAvailable.value = false;
    listError.value = '读取日志目录失败';
    files.value = [];
    selectedFile.value = '';
    logData.value = null;
  } finally {
    listLoading.value = false;
  }
};

const refreshFiles = () => {
  void loadFiles(selectedFile.value);
};

const refreshReport = async () => {
  await reportRef.value?.reload();
};

const toggleEntry = (key: string) => {
  const index = expandedKeys.value.indexOf(key);
  if (index >= 0) expandedKeys.value.splice(index, 1);
  else expandedKeys.value.push(key);
};

watch([keyword, typeFilter], () => {
  currentPage.value = 1;
});

onMounted(() => {
  void loadFiles();
});
</script>

<style scoped>
.btwaf-view {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.btwaf-shell {
  overflow: hidden;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  background: var(--el-bg-color-overlay);
}

.btwaf-shell-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px 20px;
  flex-wrap: wrap;
  padding: 0 18px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-extra-light);
}

.btwaf-view-tabs {
  display: flex;
  align-items: center;
  gap: 26px;
  min-width: 0;
}

.btwaf-head-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex: 1 1 auto;
  flex-wrap: wrap;
  padding: 8px 0;
}

.btwaf-title-tab {
  position: relative;
  padding: 14px 2px 12px;
  border: 0;
  background: transparent;
  color: var(--el-text-color-secondary);
  font: inherit;
  font-size: 15px;
  font-weight: 600;
  line-height: 1.4;
  cursor: pointer;
  transition: color 0.16s ease;
}

.btwaf-title-tab:hover {
  color: var(--el-text-color-primary);
}

.btwaf-title-tab.is-active {
  color: var(--el-color-primary);
}

.btwaf-title-tab::after {
  position: absolute;
  right: 0;
  bottom: -1px;
  left: 0;
  height: 2px;
  border-radius: 2px 2px 0 0;
  background: var(--el-color-primary);
  content: '';
  transform: scaleX(0);
  transition: transform 0.16s ease;
}

.btwaf-title-tab.is-active::after {
  transform: scaleX(1);
}

.btwaf-title-tab:focus-visible {
  outline: 2px solid var(--el-color-primary-light-5);
  outline-offset: 3px;
  border-radius: 4px;
}

.btwaf-shell-body {
  padding: 16px 18px;
}

.logs-panel {
  min-width: 0;
}

.logs-toolbar {
  display: flex;
  align-items: center;
  gap: 10px 16px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}

.logs-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex-wrap: wrap;
}

.directory-chip {
  max-width: 420px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--el-fill-color-light);
  color: var(--el-text-color-secondary);
  font-size: 11.5px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

.section-count {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}

.unavailable {
  padding: 24px 0;
}

.unavailable-hint {
  margin: 0;
  color: var(--el-text-color-placeholder);
  font-size: 12px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

.workspace {
  display: grid;
  grid-template-columns: 250px minmax(0, 1fr);
  gap: 16px;
  align-items: stretch;
  height: calc(100vh - 250px);
  height: max(420px, calc(100dvh - 250px));
}

.file-pane {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  padding: 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  background: var(--el-fill-color-extra-light);
}

.file-search {
  width: 100%;
}

.file-list {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 6px;
  min-height: 0;
  margin-top: 10px;
  padding-right: 3px;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
}

.file-item {
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
  gap: 3px;
  width: 100%;
  min-width: 0;
  padding: 9px 10px;
  border: 1px solid transparent;
  border-radius: 9px;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.16s ease, background-color 0.16s ease;
}

.file-item:hover {
  background: var(--el-fill-color-light);
}

.file-item.is-active {
  border-color: color-mix(in srgb, var(--el-color-primary) 28%, var(--el-border-color));
  background: color-mix(in srgb, var(--el-color-primary) 9%, var(--el-bg-color));
}

.file-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-primary);
  font-size: 12.5px;
  font-weight: 600;
}

.file-meta {
  color: var(--el-text-color-placeholder);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
}

.file-skeleton {
  flex: 0 0 auto;
  height: 48px;
  border-radius: 9px;
  background: var(--el-fill-color);
  animation: btwaf-pulse 1.4s ease-in-out infinite;
}

.pane-empty {
  margin: 18px 6px;
  color: var(--el-text-color-placeholder);
  font-size: 12px;
  text-align: center;
}

.log-pane {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  height: 100%;
}

.viewer-empty {
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  justify-content: center;
  min-height: 0;
}

.viewer-head {
  display: flex;
  flex: 0 0 auto;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.viewer-title-block {
  min-width: 0;
}

.viewer-title-block h3 {
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-primary);
  font-size: 15px;
  font-weight: 650;
}

.viewer-meta {
  display: block;
  margin-top: 4px;
  color: var(--el-text-color-secondary);
  font-size: 11.5px;
}

.viewer-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
}

.tail-select {
  width: 128px;
}

.filter-row {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 14px;
}

.log-search {
  flex: 1 1 260px;
  min-width: 180px;
}

.type-select {
  width: 180px;
}

.summary-bar {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 14px;
  margin-top: 10px;
  color: var(--el-text-color-secondary);
  font-size: 11.5px;
}

.summary-bar span {
  white-space: nowrap;
}

.truncated-note {
  color: var(--el-color-warning);
}

.log-list,
.log-skeleton-list {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 9px;
  min-height: 0;
  margin-top: 12px;
  padding-right: 3px;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
}

.log-empty {
  flex: 1 1 auto;
  min-height: 0;
  padding: 0;
}

.file-list,
.log-list,
.log-skeleton-list {
  scrollbar-width: thin;
  scrollbar-color: var(--el-border-color) transparent;
}

.file-list::-webkit-scrollbar,
.log-list::-webkit-scrollbar,
.log-skeleton-list::-webkit-scrollbar {
  width: 6px;
}

.file-list::-webkit-scrollbar-thumb,
.log-list::-webkit-scrollbar-thumb,
.log-skeleton-list::-webkit-scrollbar-thumb {
  border-radius: 3px;
  background: var(--el-border-color);
}

.file-list::-webkit-scrollbar-track,
.log-list::-webkit-scrollbar-track,
.log-skeleton-list::-webkit-scrollbar-track {
  background: transparent;
}

.log-skeleton {
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
  gap: 8px;
  padding: 13px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 11px;
}

.log-skeleton span {
  display: block;
  height: 12px;
  border-radius: 6px;
  background: var(--el-fill-color);
  animation: btwaf-pulse 1.4s ease-in-out infinite;
}

.log-skeleton span:first-child { width: 36%; }
.log-skeleton span:nth-child(2) { width: 76%; }
.log-skeleton span:last-child { width: 56%; }

.log-card {
  flex: 0 0 auto;
  overflow: hidden;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 11px;
  background: var(--el-bg-color);
  transition: border-color 0.16s ease, background-color 0.16s ease;
}

.log-card:hover {
  border-color: var(--el-border-color);
}

.log-card.is-open {
  border-color: color-mix(in srgb, var(--el-color-primary) 28%, var(--el-border-color));
}

.log-main {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
  padding: 12px 13px;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.log-main:focus-visible {
  outline: 2px solid var(--el-color-primary-light-5);
  outline-offset: -2px;
}

.log-top {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
  min-width: 0;
}

.log-time {
  color: var(--el-text-color-primary);
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.attack-code {
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--el-fill-color);
  color: var(--el-text-color-placeholder);
  font-size: 10px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

.method-pill {
  padding: 1px 6px;
  border-radius: 6px;
  font-size: 10px;
  font-weight: 700;
  line-height: 1.5;
}

.method-pill.is-get { color: var(--el-color-success); background: var(--el-color-success-light-9); }
.method-pill.is-post { color: var(--el-color-warning); background: var(--el-color-warning-light-9); }
.method-pill.is-put { color: var(--el-color-primary); background: var(--el-color-primary-light-9); }
.method-pill.is-delete { color: var(--el-color-danger); background: var(--el-color-danger-light-9); }

.log-ip {
  margin-left: auto;
  color: var(--el-text-color-secondary);
  font-size: 11.5px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

.log-path {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-regular);
  font-size: 12px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

.log-reason {
  display: -webkit-box;
  overflow: hidden;
  color: var(--el-text-color-secondary);
  font-size: 11.5px;
  line-height: 1.55;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow-wrap: anywhere;
}

.log-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 2px;
}

.log-ua {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-placeholder);
  font-size: 10.5px;
}

.log-toggle {
  flex: 0 0 auto;
  color: var(--el-color-primary);
  font-size: 11.5px;
}

.log-detail {
  padding: 12px 13px 14px;
  border-top: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-extra-light);
}

.detail-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 14px;
  margin: 0;
}

.detail-grid > div {
  min-width: 0;
}

.detail-grid .is-wide {
  grid-column: 1 / -1;
}

.detail-grid dt {
  margin-bottom: 3px;
  color: var(--el-text-color-secondary);
  font-size: 10.5px;
}

.detail-grid dd {
  margin: 0;
  color: var(--el-text-color-primary);
  font-size: 12px;
  line-height: 1.55;
  overflow-wrap: anywhere;
}

.raw-title {
  margin-top: 14px;
  color: var(--el-text-color-secondary);
  font-size: 11px;
  font-weight: 600;
}

.raw-block {
  max-height: 320px;
  margin: 6px 0 0;
  padding: 11px;
  overflow: auto;
  border-radius: 8px;
  background: var(--el-fill-color-lighter);
  color: var(--el-text-color-regular);
  font-size: 11px;
  line-height: 1.55;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.pager {
  display: flex;
  flex: 0 0 auto;
  justify-content: center;
  margin-top: 16px;
}

@keyframes btwaf-pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.45;
  }
}

@media (max-width: 900px) {
  .btwaf-shell-head {
    padding: 0 12px;
    border-bottom: 0;
  }

  .btwaf-view-tabs {
    flex: 1 1 100%;
    gap: 20px;
    border-bottom: 1px solid var(--el-border-color-lighter);
  }

  .btwaf-head-actions {
    width: 100%;
    flex: 1 1 100%;
    justify-content: flex-start;
    padding: 8px 0;
    border-bottom: 1px solid var(--el-border-color-lighter);
  }

  .btwaf-shell-body {
    padding: 13px 12px;
  }

  .workspace {
    grid-template-columns: minmax(0, 1fr);
    height: auto;
  }

  .file-pane,
  .log-pane {
    height: auto;
  }

  .file-list {
    flex: 0 1 auto;
    max-height: clamp(180px, 32dvh, 300px);
  }

  .log-list,
  .log-skeleton-list {
    flex: 0 1 auto;
    max-height: clamp(320px, 62dvh, 720px);
  }

  .viewer-empty,
  .log-empty {
    min-height: 240px;
  }

  .detail-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (hover: none) {
  .file-item:hover {
    background: transparent;
  }

  .file-item:active {
    background: var(--el-fill-color-light);
  }
}
</style>
